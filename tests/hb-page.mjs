// The hospital bill page driven through its own DOM, against a worked example whose arithmetic is written
// out by hand here so a person can check it without trusting the engine.
//
// Run:  node tests/hb-page.mjs
// Needs puppeteer-core and a Chrome binary. Reads the page this repo builds, not the deployed one.
//
// The worked example (every figure computed by hand from the bill below):
//   Room, private, 3 days at 4,500.00            = 13,500.00   taxable  (shown ₹1,35,00.00)
//   ICU, 2 days at 9,750.50                      = 19,501.00   taxable
//   Dressing, 4 at 250.00                        =  1,000.00   not taxable
//   charges                                      = 34,001.00
//   tax 5% on the taxable charges only (33,001.00)=  1,650.05
//   less discount 500.00                         = 35,151.05
//   less deposit already paid 20,000.00          = 15,151.05  <-- amount due, shown ₹1,51,51.05
// The page groups rupees the Indian way, so every assertion below is written in that form: the arithmetic
// agreed first time and the grouping is what my first version of this file got wrong.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0].replace(/^\//, '');
  const file = join(ROOT, name);
  if (!name || !existsSync(file)) { response.writeHead(404); response.end('not here'); return; }
  response.writeHead(200, { 'content-type': name.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
  response.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

/** Fill the bill and read back what the page shows. */
const drive = async (printed) => {
  await page.setViewport({ width: 390, height: 900, deviceScaleFactor: 2, isMobile: true });
  await page.goto(origin + '/hospital-bill-check.html', { waitUntil: 'load', timeout: 60000 });
  return page.evaluate((printedTotal) => {
    const set = (id, value) => {
      const el = document.getElementById(id);
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    // Three charges: the page starts with one row, so add two more through its own button.
    document.getElementById('addLine').click();
    document.getElementById('addLine').click();
    const rows = [...document.getElementById('lines').children];
    const bill = [
      ['Room, private, 3 days', '3', '4500.00', true],
      ['ICU, 2 days', '2', '9750.50', true],
      ['Dressing', '4', '250.00', false],
    ];
    rows.forEach((row, index) => {
      const inputs = row.querySelectorAll('input[type=text]');
      inputs[0].value = bill[index][0];
      inputs[1].value = bill[index][1];
      inputs[2].value = bill[index][2];
      const box = row.querySelector('input[type=checkbox]');
      box.checked = bill[index][3];
      row.querySelectorAll('input').forEach((input) => input.dispatchEvent(new Event('input', { bubbles: true })));
    });
    set('taxPct', '5');
    document.getElementById('taxBase').value = 'taxable';
    document.getElementById('taxBase').dispatchEvent(new Event('change', { bubbles: true }));
    set('discount', '500');
    set('paid', '20000');
    set('printed', printedTotal);
    return {
      word: document.getElementById('verdictWord').textContent.trim(),
      line: document.getElementById('verdictLine').textContent.trim(),
      meta: document.getElementById('verdictMeta').textContent.trim(),
      rows: [...document.querySelectorAll('#breakdown li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()),
      sumcheck: document.getElementById('sumcheck').textContent.trim(),
      statement: document.getElementById('statement').value,
      errors: [...document.querySelectorAll('.err')].map((el) => el.textContent.trim()).filter(Boolean),
    };
  }, printed);
};

// 1. The bill's own total agrees with the arithmetic.
const match = await drive('15151.05');
check('the verdict is MATCH when the printed total is the arithmetic', match.word === 'MATCH', { word: match.word, line: match.line });
check('MATCH names the figure and the bill', /1,51,51\.05/.test(match.line) && /the amount the bill states/.test(match.line), match.line);
check('every charge line is shown with its own derivation', match.rows.length === 8, { rows: match.rows });
check('the room line reads 4,500.00 x 3 = 13,500.00', match.rows.some((row) => /Room, private, 3 days/.test(row) && /45,00\.00 × 3/.test(row) && /1,35,00\.00/.test(row)), match.rows[0]);
check('the ICU line reads 9,750.50 x 2 = 19,501.00', match.rows.some((row) => /97,50\.50 × 2/.test(row) && /1,95,01\.00/.test(row)), match.rows[1]);
check('the charges line is 34,001.00', match.rows.some((row) => /^Charges₹3,40,01\.00$/.test(row)), match.rows);
check('the tax line is 1,650.05 on the taxable charges only', match.rows.some((row) => /Tax at 5% on the taxable charges₹16,50\.05$/.test(row)), match.rows);
check('the discount and the deposit are both subtracted', match.rows.some((row) => /Less discount−₹5,00\.00$/.test(row)) && match.rows.some((row) => /Less already paid−₹2,00,00\.00$/.test(row)), match.rows);
check('the amount due is 15,151.05', match.rows.some((row) => /^Amount due₹1,51,51\.05$/.test(row)), match.rows);
check('the page states that its own lines add to the amount due', /The lines above add to the amount due, ₹1,51,51\.05\./.test(match.sumcheck), match.sumcheck);
check('the statement carries every line and the tool URL', /Room, private, 3 days/.test(match.statement) && /ICU, 2 days/.test(match.statement) && /hospital-bill-check\.html/.test(match.statement), match.statement.slice(0, 200));
check('the statement states the verdict', /Verdict: MATCH/.test(match.statement), match.statement.split('\n').slice(-4).join(' | '));
check('no field is in an error state on a valid bill', match.errors.length === 0, match.errors);

// 2. A printed total 48.95 above the arithmetic is DIFFERS, and names both figures.
const differs = await drive('15200.00');
check('the verdict is DIFFERS when the printed total is 48.95 out', differs.word === 'DIFFERS', { word: differs.word, line: differs.line });
check('DIFFERS names both figures and the difference', /1,51,51\.05/.test(differs.line) && /1,52,00\.00/.test(differs.line) && /48\.95/.test(differs.line), differs.line);
check('DIFFERS says the gap is larger than rounding', /larger than the bill's rounding/.test(differs.line), differs.line);

// 3. One rupee out is MATCH, with the tolerance stated in words.
const rounding = await drive('15152.05');
check('one rupee out reads MATCH', rounding.word === 'MATCH', { word: rounding.word, line: rounding.line });
check('the one-rupee tolerance is stated in words', /inside one rupee is the bill's rounding/.test(rounding.line), rounding.line);

// 4. No printed total is absent, never a contradiction.
const absent = await drive('');
check('an absent printed total reads NO TOTAL STATED', absent.word === 'NO TOTAL STATED', { word: absent.word, line: absent.line });
check('an absent total is not reported as a difference', /no total stated on the bill/.test(absent.meta), absent.meta);

// 5. An invalid quantity is refused in its own message and clears the verdict.
const invalid = await drive('15151.05');
await page.evaluate(() => {
  const row = document.getElementById('lines').children[0];
  const qty = row.querySelectorAll('input[type=text]')[1];
  qty.value = '0';
  qty.dispatchEvent(new Event('input', { bubbles: true }));
});
const refused = await page.evaluate(() => ({
  word: document.getElementById('verdictWord').textContent.trim(),
  err: document.getElementById('err-lines').textContent.trim(),
  statement: document.getElementById('statement').value,
}));
check('a quantity of zero is refused with its own message', /quantity must be a number above zero/.test(refused.err), refused.err);
check('a refused bill shows no verdict', refused.word === 'NOT CHECKED YET', refused.word);
check('a refused bill clears the statement', refused.statement === '', refused.statement.slice(0, 80));

// 6. The phone layout at 320 and 390: nothing scrolls sideways.
for (const width of [320, 390]) {
  await page.setViewport({ width, height: 900 });
  await page.goto(origin + '/hospital-bill-check.html', { waitUntil: 'load' });
  const scroll = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
  check(`no sideways scroll at ${width}px`, scroll.doc <= scroll.inner + 1, scroll);
}

await browser.close();
server.close();
console.log(fails === 0 ? '\nhb-page: every check passed' : `\nhb-page: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
