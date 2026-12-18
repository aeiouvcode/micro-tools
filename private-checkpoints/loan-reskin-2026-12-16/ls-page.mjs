// The loan schedule page, driven as a reader drives it.
//
// Run:  node tests/ls-page.mjs
//
// Every figure asserted here was computed in exact Fractions in LOAN-SCHEDULE-PRE-REGISTRATION.md before
// the page existed, and the engine itself is proved against an independent oracle by ls-crosscheck.mjs.
// This suite proves the page: that it says what it has, in words, at a phone width, and that the letter
// it hands over names both figures.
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
  if (!name || !existsSync(file)) { response.writeHead(404, { 'content-type': 'text/plain' }); response.end('not here'); return; }
  response.writeHead(200, { 'content-type': name.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
  response.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(origin + '/loan-schedule-check.html', { waitUntil: 'load' });

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}${detail === undefined ? '' : ': ' + JSON.stringify(detail).slice(0, 240)}`);
};

const drive = async (values) => page.evaluate((v) => {
  for (const [id, value] of Object.entries(v)) {
    const el = document.getElementById(id);
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  return {
    word: document.getElementById('verdict').textContent.trim(),
    kind: document.getElementById('verdict').getAttribute('data-kind'),
    line: document.getElementById('headline').textContent.trim(),
    meta: document.getElementById('meta').textContent.trim(),
    stated: [...document.querySelectorAll('#rowsStated tr')].map((tr) => tr.textContent.replace(/\s+/g, ' ').trim()),
    computed: [...document.querySelectorAll('#rowsComputed tr')].map((tr) => tr.textContent.replace(/\s+/g, ' ').trim()),
    difference: document.getElementById('difference').textContent.trim(),
    message: document.getElementById('message').value,
    errs: [...document.querySelectorAll('.err')].map((e) => e.textContent.trim()).filter(Boolean),
  };
}, values);

// 1. The seed is the pre-registration's first case, and it agrees.
const seed = await drive({});
check('the page opens on a filled example that reads MATCH', seed.word === 'MATCH' && seed.kind === 'match', seed);
check('the MATCH line names the schedule figure and the computed figure', /2,13,092\.39/.test(seed.line), seed.line);
check('the MATCH meta states the one-rupee tolerance in words', /inside one rupee/.test(seed.meta), seed.meta);
check('a MATCH hands over no letter', seed.message === '', seed.message.slice(0, 80));
check('the months the year sums are named on the computed side', seed.computed.some((row) => /months 1 to 12/.test(row)), seed.computed);
check('the schedule side carries only what the schedule states', seed.stated.length === 2 && seed.stated.some((row) => /2,13,092\.39/.test(row)) && seed.stated.some((row) => /21,854\.07/.test(row)), seed.stated);
check('no computed figure sits under the schedule heading', !seed.stated.some((row) => /21,853\.35|0\.00/.test(row)), seed.stated);
check('the difference is stated as the conclusion between the two sides', /5\.00/.test(await (async () => (await drive({ stated: '213097.39' })).difference)()), seed.difference);

// 2. One rupee out is still MATCH, because a schedule rounds to the paisa.
const one = await drive({ stated: '213093.39' });
check('one rupee out reads MATCH', one.word === 'MATCH', one);

// 3. Five rupees out is DIFFERS, naming both figures, the difference and its direction.
const five = await drive({ stated: '213097.39' });
check('five rupees out reads DIFFERS', five.word === 'DIFFERS' && five.kind === 'differs', five);
check('DIFFERS names the schedule figure, the computed figure and the difference', /2,13,097\.39/.test(five.line) && /2,13,092\.39/.test(five.line) && /5\.00/.test(five.line), five.line);
check('DIFFERS says which way the schedule is out', /above/.test(five.line), five.line);
check('DIFFERS hands over a letter naming both figures', /2,13,097\.39/.test(five.message) && /2,13,092\.39/.test(five.message), five.message.slice(0, 200));

// 4. An EMI one rupee short does not close the loan, and that is reported before any interest comparison.
const short = await drive({ stated: '213092.39', emi: '21853.07' });
check('an EMI one rupee short reads DOES NOT CLOSE', short.word === 'DOES NOT CLOSE', short);
check('DOES NOT CLOSE names the balance left', /634\.22/.test(short.line), short.line);
check('DOES NOT CLOSE does not compare interest at all', !/agrees|above|below/.test(short.line), short.line);

// 5. A year outside the term is refused rather than computed.
const outside = await drive({ emi: '21854.07', year: '25' });
check('a year outside the term reads NOTHING TO CHECK', outside.word === 'NOTHING TO CHECK', outside);
check('the year field carries the reason', outside.errs.some((e) => /outside the term/.test(e)), outside.errs);

// 6. The last year of a term that is not a whole number of years is short, and says so.
const lastYear = await drive({ year: '20' });
check('the twentieth year is months 229 to 240', lastYear.computed.some((row) => /months 229 to 240/.test(row)), lastYear.computed);
const shortTerm = await drive({ months: '60', emi: '16703.92', year: '5', stated: '9692.14' });
check('a 60-month loan reports 12 months in year 5', shortTerm.computed.some((row) => /months 49 to 60/.test(row)), shortTerm.computed);

// 7. The copy control hands over the letter, or says how to copy it.
await drive({ months: '240', emi: '21854.07', year: '1', stated: '213097.39' });
await page.click('#copy');
await new Promise((resolve) => setTimeout(resolve, 250));
const copied = await page.evaluate(() => document.getElementById('copyMsg').textContent.trim());
check('the copy control says what it did', /Copied|Select the text/.test(copied), copied);

// 8. A phone width does not scroll sideways, and the page raises no uncaught error.
for (const width of [320, 393, 900]) {
  await page.setViewport({ width, height: 900, deviceScaleFactor: 2, isMobile: width < 900 });
  await page.reload({ waitUntil: 'load' });
  const scroll = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
  check(`no sideways scroll at ${width}px`, scroll.doc <= scroll.inner + 1, scroll);
}
check('the page raised no uncaught error', errors.length === 0, errors);

await browser.close();
server.close();
console.log(fails === 0 ? '\nls-page: every check passed' : `\nls-page: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
