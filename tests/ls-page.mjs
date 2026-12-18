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
check('the MATCH meta states the tolerance in the unit compared, a rupee a row, and that it is a worst case', /inside ₹12\.01 is inside what rounding can account for on year 1, and no more: a rupee on each of its 12 rows/.test(seed.meta) && /worst case/.test(seed.meta) && /rounds to the nearest rupee moves about half/.test(seed.meta), seed.meta);
check('a MATCH hands over no letter', seed.message === '', seed.message.slice(0, 80));
check('the months the year sums are named on the computed side', seed.computed.some((row) => /months 1 to 12/.test(row)), seed.computed);
check('the schedule side carries only what the schedule states', seed.stated.length === 2 && seed.stated.some((row) => /2,13,092\.39/.test(row)) && seed.stated.some((row) => /21,854\.07/.test(row)), seed.stated);
check('no computed figure sits under the schedule heading', !seed.stated.some((row) => /21,853\.35|0\.00/.test(row)), seed.stated);
check('the difference is stated as the conclusion between the two sides', /5\.00/.test(await (async () => (await drive({ stated: '213097.39' })).difference)()), seed.difference);

// 2. The tolerance is in the unit of the quantity compared. The quantity is a YEAR'S interest, so the
// allowance is a rupee on each of the year's twelve rows - twelve rupees - not the one rupee a month may
// round by. Main named the case: a schedule whose year-1 interest is eight rupees off is consistent with a
// rupee-rounded schedule, and telling that reader one of the figures "is not the other's arithmetic" sends
// them to argue with a lender over a rounding. These two checks pin the allowance from both sides.
const one = await drive({ stated: '213093.39' });
check('one rupee out reads MATCH', one.word === 'MATCH', one);
const eight = await drive({ stated: '213100.39' });
check('eight rupees out reads MATCH, inside the twelve a year of rupee rounding allows', eight.word === 'MATCH', eight);
check('the MATCH meta says eight rupees may or may not be rounding', /not worth raising on its own/.test(eight.meta), eight.meta);

// 3. Fifteen rupees out is DIFFERS, naming both figures, the difference and its direction.
const fifteen = await drive({ stated: '213107.39' });
check('fifteen rupees out reads DIFFERS', fifteen.word === 'DIFFERS' && fifteen.kind === 'differs', fifteen);
check('DIFFERS names the schedule figure, the computed figure and the difference', /2,13,107\.39/.test(fifteen.line) && /2,13,092\.39/.test(fifteen.line) && /15\.00/.test(fifteen.line), fifteen.line);
check('DIFFERS says which way the schedule is out', /above/.test(fifteen.line), fifteen.line);
check('DIFFERS says the bound holds whichever way the rows are rounded', /whichever way the rows are rounded/.test(fifteen.meta), fifteen.meta);
check('DIFFERS hands over a letter naming both figures', /2,13,107\.39/.test(fifteen.message) && /2,13,092\.39/.test(fifteen.message), fifteen.message.slice(0, 200));

// 3b. The allowance follows the rows the year actually has. This loan runs 245 months, so its twenty-first
// year holds five rows and the allowance there is five rupees, not twelve: four rupees out is inside it and
// seven is not. The loan is one whose exact EMI lands on a paisa and closes, so the case tests the year's
// length rather than the residual. Driven with the full field set, because the harness carries values between
// cases - a partial drive here left year 21 in the page for every case after it, which the run said loudly.
const partial = { principal: '1250000', rate: '8.6', months: '245', emi: '10843.45', year: '21' };
const partialInside = await drive({ ...partial, stated: '1150.45' });
check('four rupees out in a five-row year reads MATCH', partialInside.word === 'MATCH', partialInside);
const partialOutside = await drive({ ...partial, stated: '1153.45' });
check('seven rupees out in a five-row year reads DIFFERS', partialOutside.word === 'DIFFERS', partialOutside);
// Back to the seed's own loan, so the cases below read the figures they were written against.
await drive({ principal: '2500000', rate: '8.6', months: '240', emi: '21854.07', year: '1', stated: '213092.39' });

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
await drive({ months: '240', emi: '21854.07', year: '1', stated: '213107.39' });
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
