// The hospital bill page driven through its own DOM, against a worked example whose arithmetic is written
// out by hand here so a person can check it without trusting the engine.
//
// Run:  node tests/hb-page.mjs
// Needs puppeteer-core and a Chrome binary. Reads the page this repo builds, not the deployed one.
//
// The worked example (every figure computed by hand from the bill below):
//   Room, private, 3 days at 4,500.00            = 13,500.00   taxable  (shown ₹13,500.00)
//   ICU, 2 days at 9,750.50                      = 19,501.00   taxable
//   Dressing, 4 at 250.00                        =  1,000.00   not taxable
//   charges                                      = 34,001.00
//   tax 5% on the taxable charges only (33,001.00)=  1,650.05
//   less discount 500.00                         = 35,151.05
//   less deposit already paid 20,000.00          = 15,151.05  <-- amount due, shown ₹15,151.05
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

/** Open the page with an empty tab: the store is a feature with its own suite, not state these checks inherit. */
const fresh = async () => {
  await page.goto(origin + '/hospital-bill-check.html', { waitUntil: 'load', timeout: 60000 });
  await page.evaluate(() => { try { sessionStorage.clear(); } catch (e) {} });
  await page.reload({ waitUntil: 'load', timeout: 60000 });
};

/** Fill the bill and read back what the page shows. */
const drive = async (printed) => {
  await page.setViewport({ width: 390, height: 900, deviceScaleFactor: 2, isMobile: true });
  await page.goto(origin + '/hospital-bill-check.html', { waitUntil: 'load', timeout: 60000 });
  // The page keeps the reader's figures in the tab now, so a fixture that navigates twice inherits the last case's
  // rows. This suite tests the check, not the store, so it starts from a clean tab; the store has its own suite.
  await page.evaluate(() => { try { sessionStorage.clear(); } catch (e) {} });
  await page.reload({ waitUntil: 'load', timeout: 60000 });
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
check('MATCH names the figure and the bill', /15,151\.05/.test(match.line) && /the amount the bill states/.test(match.line), match.line);
check('every charge line is shown with its own derivation', match.rows.length === 8, { rows: match.rows });
check('the room line reads 4,500.00 x 3 = 13,500.00', match.rows.some((row) => /Room, private, 3 days/.test(row) && /4,500\.00 × 3/.test(row) && /13,500\.00/.test(row)), match.rows[0]);
check('the ICU line reads 9,750.50 x 2 = 19,501.00', match.rows.some((row) => /9,750\.50 × 2/.test(row) && /19,501\.00/.test(row)), match.rows[1]);
check('the charges line is 34,001.00', match.rows.some((row) => /^Charges₹34,001\.00$/.test(row)), match.rows);
check('the tax line is 1,650.05 on the taxable charges only', match.rows.some((row) => /Tax at 5% on the taxable charges₹1,650\.05$/.test(row)), match.rows);
check('the discount and the deposit are both subtracted', match.rows.some((row) => /Less discount−₹500\.00$/.test(row)) && match.rows.some((row) => /Less already paid−₹20,000\.00$/.test(row)), match.rows);
check('the amount due is 15,151.05', match.rows.some((row) => /^Amount due₹15,151\.05$/.test(row)), match.rows);
check('the page states that its own lines add to the amount due', /The lines above add to the amount due, ₹15,151\.05\./.test(match.sumcheck), match.sumcheck);
check('the statement carries every line and the tool URL', /Room, private, 3 days/.test(match.statement) && /ICU, 2 days/.test(match.statement) && /hospital-bill-check\.html/.test(match.statement), match.statement.slice(0, 200));
check('the statement states the verdict', /Verdict: MATCH/.test(match.statement), match.statement.split('\n').slice(-4).join(' | '));
check('no field is in an error state on a valid bill', match.errors.length === 0, match.errors);

// 2. A printed total 48.95 above the arithmetic is DIFFERS, and names both figures.
const differs = await drive('15200.00');
check('the verdict is DIFFERS when the printed total is 48.95 out', differs.word === 'DIFFERS', { word: differs.word, line: differs.line });
// The head is three parts: badge verdict, headline delta, meta diagnosis. The headline carries the gap and the
// bill's figure with its direction and is one sentence; the computed total is in the breakdown, where the rows have
// to show it; the diagnosis is the sentence that used to trail the headline.
check('DIFFERS headline names the gap, its direction and the bill\'s figure', /48\.95 below/.test(differs.line) && /15,200\.00/.test(differs.line), differs.line);
check('DIFFERS headline is one sentence', !/\.\s+[A-Z]/.test(differs.line) && /\.$/.test(differs.line), differs.line);
check('DIFFERS leaves the computed total to the breakdown', !/15,151\.05/.test(differs.line) && differs.rows.some((row) => /15,151\.05/.test(row)), { line: differs.line, rows: differs.rows.length });
// The phrase that distinguishes the right wording from the wrong one. "on the bill and not in the charges" matched
// both "the charges above" - which the reorder made false - and "the charges you typed", so it could not hold the fix.
check('DIFFERS meta carries the diagnosis the headline no longer does', /larger than the bill's rounding/.test(differs.meta) && /in the charges you typed/.test(differs.meta) && !/charges above/.test(differs.meta), differs.meta);

// 3. One rupee out is MATCH, with the tolerance stated in words.
const rounding = await drive('15152.05');
check('one rupee out reads MATCH', rounding.word === 'MATCH', { word: rounding.word, line: rounding.line });
check('the one-rupee tolerance is stated in words, in the meta slot', /inside one rupee is the bill's rounding/.test(rounding.meta), { line: rounding.line, meta: rounding.meta });
check('a rounding MATCH states the direction of the difference', /1\.00 below/.test(rounding.line), rounding.line);

// 4. No printed total is absent, never a contradiction.
const absent = await drive('');
check('an absent printed total reads NO TOTAL STATED', absent.word === 'NO TOTAL STATED', { word: absent.word, line: absent.line });
// The rule, not the old copy: the meta line carries only what the headline does not, so an absent total must not
// appear as a difference anywhere in the card's head, and the head must state the computed total exactly once.
const occurrences = (text, needle) => text.split(needle).length - 1;
check('an absent total is not reported as a difference', !/difference/i.test(absent.line + ' ' + absent.meta) && !/away from/.test(absent.line), { line: absent.line, meta: absent.meta });
check('the head states the computed total once', occurrences(match.line + ' ' + match.meta, '15,151.05') === 1, { line: match.line, meta: match.meta });
check('the MATCH card carries no difference line', !/difference/i.test(match.meta), match.meta);
check('the DIFFERS meta does not repeat the computed total', !/15,151\.05/.test(differs.meta) && differs.meta.length > 0, differs.meta);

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
  await fresh();
  const scroll = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
  check(`no sideways scroll at ${width}px`, scroll.doc <= scroll.inner + 1, scroll);
}

// 7. The worked example is never counted with a real entry. This is the case that caught the defect: the page seeded
// a room charge of 13,500, a reader added a second line of 800, and the page reported 14,300 as the charges on their
// bill. The quiet version is worse than the loud one - a real total near 13,500 would MATCH on a total carrying a
// phantom charge the person never incurred - so the example has to clear itself, not rely on a note.
{
  await page.setViewport({ width: 390, height: 900, deviceScaleFactor: 2, isMobile: true });
  await fresh();
  const seeded = await page.evaluate(() => {
    const row = document.querySelector('#lines .line');
    const inputs = row.querySelectorAll('input[type=text]');
    return { description: inputs[0].value, quantity: inputs[1].value, rate: inputs[2].value, printed: document.getElementById('printed').value };
  });
  check('the page opens with the worked example in the first line', seeded.description === 'Room, private' && seeded.quantity === '3' && seeded.rate === '4500', seeded);

  // A reader adds a line and types into it, which is exactly what the defect needed.
  const after = await page.evaluate(() => {
    document.getElementById('addLine').click();
    const rows = [...document.querySelectorAll('#lines .line')];
    const second = rows[1];
    const inputs = second.querySelectorAll('input[type=text]');
    inputs[0].focus();
    inputs[0].value = 'Dressing';
    inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
    inputs[1].focus();
    inputs[1].value = '4';
    inputs[1].dispatchEvent(new Event('input', { bubbles: true }));
    inputs[2].focus();
    inputs[2].value = '200';
    inputs[2].dispatchEvent(new Event('input', { bubbles: true }));
    const first = rows[0].querySelectorAll('input[type=text]');
    const breakdown = [...document.querySelectorAll('#breakdown li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
    return {
      firstLineAfterTyping: [first[0].value, first[1].value, first[2].value],
      printed: document.getElementById('printed').value,
      charges: (breakdown.find((row) => row.startsWith('Charges')) || ''),
      verdict: document.getElementById('verdictLine').textContent.trim(),
    };
  });
  check('typing in a line clears the worked example out of the first line', after.firstLineAfterTyping.every((v) => v === ''), after.firstLineAfterTyping);
  check('and clears the worked example total, so no example figure can be compared with a real one', after.printed === '', after.printed);
  check("the charges are the reader's line alone, 800.00, and not 14,300.00 with the example in it", /₹800\.00/.test(after.charges) && !/14,300/.test(after.charges), after.charges);
  check('with no total stated the page asks for one rather than reporting a difference against the example', /NO TOTAL|states no total/i.test(after.verdict) || after.verdict === '', after.verdict);
}

// 8. Touching a seeded field recomputes. The clearing code set the values without dispatching an input event, so the
// verdict panel kept saying MATCH with the example's 13,500 on a form it had just emptied - the first thing a reader
// does left a confident sentence about figures that were no longer there. The assertion that was missing is the
// second half: not only are the values gone, the verdict is the empty state rather than any MATCH or DIFFERS.
{
  await page.setViewport({ width: 390, height: 900, deviceScaleFactor: 2, isMobile: true });
  await fresh();
  const before = await page.evaluate(() => document.getElementById('verdictWord').textContent.trim());
  const after = await page.evaluate(() => {
    const row = document.querySelector('#lines .line');
    const inputs = row.querySelectorAll('input[type=text]');
    inputs[2].focus(); // a real touch lands here first, on the rate field
    return {
      values: [...inputs].map((i) => i.value),
      printed: document.getElementById('printed').value,
      word: document.getElementById('verdictWord').textContent.trim(),
      line: document.getElementById('verdictLine').textContent.trim(),
      breakdown: [...document.querySelectorAll('#breakdown li')].length,
    };
  });
  check('the page starts on a verdict for the worked example', /MATCH/.test(before), before);
  check('touching the rate field empties all four seeded values', after.values.every((v) => v === '') && after.printed === '', after);
  check('and the verdict is no longer MATCH or DIFFERS on figures that are gone', !/MATCH|DIFFERS/.test(after.word), after.word);
  check('the page says what to do instead of restating the example', /add at least one charge/i.test(after.line), after.line);
}

await browser.close();
server.close();
console.log(fails === 0 ? '\nhb-page: every check passed' : `\nhb-page: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
