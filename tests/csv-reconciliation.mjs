// The one page on this site that nobody has ever checked: csv-money-reconciliation.html.
//
// Run:  node tests/csv-reconciliation.mjs
// Needs puppeteer-core and a Chrome binary.
//
// Five inputs whose arithmetic is written out beside each expectation, so a reader can check
// the numbers by hand rather than taking the harness's word for them. Then the widths, then the
// download control: the CSV it promises has to actually come out, with one line per ID and the
// signed difference the page displays.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = 'file://' + join(here, '..', 'csv-money-reconciliation.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

const CASES = [
  {
    name: 'one changed amount, one match',
    left: 'id,amt\na,100.00\nb,200.50',
    right: 'id,amt\na,100.00\nb,200.00',
    // A = 100.00 + 200.50 = 300.50; B = 100.00 + 200.00 = 300.00; B - A = -0.50
    verdict: '1 changed amount, 0 A-only and 0 B-only IDs. 1 equal-amount ID.',
    totals: ['300.50', '300.00', '-0.50'],
    differences: ['b · Different', 'A: 200.50; B: 200.00; B minus A: -0.50'],
  },
  {
    name: 'an ID only on each side',
    left: 'id,amt\nx,10.00\ny,20.00',
    right: 'id,amt\ny,20.00\nz,30.00',
    // A = 30.00, B = 50.00, B - A = 20.00; x is A-only at -10.00, z is B-only at +30.00
    verdict: '0 changed amounts, 1 A-only and 1 B-only IDs. 1 equal-amount ID.',
    totals: ['30.00', '50.00', '20.00'],
    differences: ['x · A only', 'A: 10.00; B: missing; B minus A: -10.00', 'z · B only', 'A: missing; B: 30.00; B minus A: 30.00'],
  },
  {
    name: 'a quoted ID containing a comma',
    left: 'id,amt\n"inv,1",5.00',
    right: 'id,amt\n"inv,1",5.00',
    verdict: '0 changed amounts, 0 A-only and 0 B-only IDs. 1 equal-amount ID.',
    totals: ['5.00', '5.00', '0.00'],
    differences: ['No differences under these assumptions.'],
  },
  {
    name: 'a negative amount on both sides',
    left: 'id,amt\nn,-50.00',
    right: 'id,amt\nn,-50.00',
    // -50.00 on each side; totals are negative and the difference is zero
    verdict: '0 changed amounts, 0 A-only and 0 B-only IDs. 1 equal-amount ID.',
    totals: ['-50.00', '-50.00', '0.00'],
    differences: ['No differences under these assumptions.'],
  },
  {
    name: 'thousands formatting on a real total',
    left: 'id,amt\np,1234567.89\nq,0.11',
    right: 'id,amt\np,1234567.89\nq,0.11',
    // 1,234,567.89 + 0.11 = 1,234,568.00 exactly, which is the case a float would get wrong.
    // Grouping: the label is INR, so the total groups the Indian way like every other money page
    // on this site. The case below proves the other branch: a non-rupee label groups in threes.
    verdict: '0 changed amounts, 0 A-only and 0 B-only IDs. 2 equal-amount IDs.',
    totals: ['12,34,568.00', '12,34,568.00', '0.00'],
    differences: ['No differences under these assumptions.'],
  },
  {
    name: 'the same total under a non-rupee label',
    currency: 'USD',
    left: 'id,amt\np,1234567.89\nq,0.11',
    right: 'id,amt\np,1234567.89\nq,0.11',
    // Same arithmetic, but the label is not INR, so the digits group in threes.
    verdict: '0 changed amounts, 0 A-only and 0 B-only IDs. 2 equal-amount IDs.',
    totals: ['1,234,568.00', '1,234,568.00', '0.00'],
    differences: ['No differences under these assumptions.'],
  },
];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
const pageErrors = [];
const requests = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
page.on('request', (request) => requests.push(request.url()));

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

await page.setViewport({ width: 393, height: 900 });
await page.goto(PAGE, { waitUntil: 'load' });

const setAll = (fields) => page.evaluate((values) => {
  for (const [id, value] of Object.entries(values)) {
    const el = document.getElementById(id);
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
}, fields);

const readState = () => page.evaluate(() => ({
  verdict: document.getElementById('verdict').textContent.trim(),
  error: document.getElementById('error').textContent.trim(),
  stats: Array.from(document.querySelectorAll('#stats .card')).map((box) => [box.querySelector('span').textContent.trim(), box.querySelector('strong').textContent.trim()]),
  differences: document.getElementById('differences').textContent.replace(/\s+/g, ' ').trim(),
  downloadDisabled: document.getElementById('download').disabled,
  downloadStatus: document.getElementById('download-status').textContent.trim(),
  fieldErrors: ['currency', 'basis', 'key', 'amount', 'left', 'right'].map((id) => (document.getElementById(id + '-e') || {}).textContent || '').filter((text) => text.trim()).join(' | '),
  invalid: Array.from(document.querySelectorAll('[aria-invalid=true]')).map((el) => el.id),
}));

for (const testCase of CASES) {
  await page.goto(PAGE, { waitUntil: 'load' });
  await setAll({ currency: testCase.currency || 'INR', basis: 'Cash basis', key: 'id', amount: 'amt', left: testCase.left, right: testCase.right });
  const state = await readState();
  check(`${testCase.name}: verdict`, state.verdict === testCase.verdict, { got: state.verdict, want: testCase.verdict });
  const totals = state.stats.slice(0, 3).map(([, value]) => value);
  check(`${testCase.name}: totals and difference`, totals.join('|') === testCase.totals.join('|'), { got: totals, want: testCase.totals });
  const wantedDiffs = testCase.differences;
  check(`${testCase.name}: difference rows`, wantedDiffs.every((text) => state.differences.includes(text)), { got: state.differences, want: wantedDiffs });
  check(`${testCase.name}: download enabled`, state.downloadDisabled === false, state.downloadDisabled);
}

// The error path: a duplicate ID has to be named, the verdict cleared, the download taken away.
await page.goto(PAGE, { waitUntil: 'load' });
await setAll({ currency: 'INR', basis: 'Cash basis', key: 'id', amount: 'amt', left: 'id,amt\na,1.00\na,2.00', right: 'id,amt\na,1.00' });
const duplicate = await readState();
check('a duplicate ID is named by record number', /Record 3: duplicate ID a\./.test(duplicate.fieldErrors), { fieldErrors: duplicate.fieldErrors, error: duplicate.error });
check('an error clears the comparison and disables the download', duplicate.downloadDisabled === true && duplicate.invalid.includes('left') && duplicate.verdict.length > 0, duplicate);

// The download control: the CSV it promises has to come out, with every ID including matches.
await page.goto(PAGE, { waitUntil: 'load' });
await setAll({ currency: 'INR', basis: 'Cash basis', key: 'id', amount: 'amt', left: 'id,amt\na,100.00\nb,200.50', right: 'id,amt\na,100.00\nb,200.00' });
const captured = await page.evaluate(async () => {
  let text = null;
  const realCreate = URL.createObjectURL;
  URL.createObjectURL = (blob) => { text = blob; return 'blob:stub'; };
  const realClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { this.dataset.clicked = 'yes'; };
  document.getElementById('download').click();
  URL.createObjectURL = realCreate;
  const clicked = document.querySelector('a[download]') ? 'anchor created' : 'no anchor';
  HTMLAnchorElement.prototype.click = realClick;
  const body = text ? await text.text() : null;
  return { clicked, status: document.getElementById('download-status').textContent.trim(), body };
});
check('the download prepares a CSV rather than nothing', typeof captured.body === 'string' && captured.body.length > 0, captured);
check('the CSV header is the one the page documents', (captured.body || '').startsWith('raw_id_json,display_id,currency_json,basis_json,status,a_amount,b_amount,b_minus_a'), (captured.body || '').slice(0, 120));
const lines = (captured.body || '').trim().split('\n');
check('the CSV carries every ID, matches included', lines.length === 3, lines);
check('the CSV carries the signed difference the page displays', /"Different",200.50,200.00,-0.50$/.test(lines[2] || ''), lines[2]);
check('the CSV keeps the raw ID as JSON in its own column', (lines[2] || '').indexOf('"""b""",') === 0, lines[2]);
check('the download is announced to the reader', /prepared/i.test(captured.status), captured.status);

// The widths, and whether the page asks for anything it does not carry.
for (const width of [320, 393, 900]) {
  await page.setViewport({ width, height: 900 });
  await page.goto(PAGE, { waitUntil: 'load' });
  await setAll({ currency: 'INR', basis: 'Cash basis', key: 'id', amount: 'amt', left: 'id,amt\na,100.00\nb,200.50', right: 'id,amt\na,100.00\nb,200.00' });
  const layout = await page.evaluate(() => {
    const box = (id) => {
      const el = document.getElementById(id);
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return { display: style.display, width: Math.round(rect.width), height: Math.round(rect.height), text: el.textContent.replace(/\s+/g, ' ').trim().length };
    };
    return { doc: document.documentElement.scrollWidth, inner: window.innerWidth, verdict: box('verdict'), stats: box('stats'), differences: box('differences'), download: box('download') };
  });
  const rendered = (b) => b.display !== 'none' && b.width > 0 && b.height > 0 && b.text > 0;
  check(`at ${width}px the verdict, totals, differences and download are rendered`, rendered(layout.verdict) && rendered(layout.stats) && rendered(layout.differences) && rendered(layout.download), layout);
  check(`at ${width}px the page does not scroll sideways`, layout.doc <= layout.inner + 1, { doc: layout.doc, inner: layout.inner });
}
// A seven-figure total is the widest thing the cards ever have to hold, so the narrowest width
// gets it: a card that clips its own number is the failure the settlement page taught us to look
// for, and small fixtures never show it.
await page.setViewport({ width: 320, height: 900 });
await page.goto(PAGE, { waitUntil: 'load' });
await setAll({ currency: 'INR', basis: 'Cash basis', key: 'id', amount: 'amt', left: 'id,amt\np,1234567.89\nq,0.11', right: 'id,amt\np,1234567.89\nq,0.11' });
const wide = await page.evaluate(() => {
  const cards = Array.from(document.querySelectorAll('#stats .card'));
  return {
    values: cards.slice(0, 3).map((card) => card.querySelector('strong').textContent.trim()),
    overflowing: cards.filter((card) => { const value = card.querySelector('strong'); return value.scrollWidth > value.clientWidth + 1; }).map((card) => card.textContent.trim()),
    doc: document.documentElement.scrollWidth,
    inner: window.innerWidth,
  };
});
check('a seven-figure rupee total groups the Indian way at 320px', wide.values[0] === '12,34,568.00', wide.values);
check('no stat card clips its own number at 320px', wide.overflowing.length === 0, wide.overflowing);
check('the seven-figure case does not scroll sideways at 320px', wide.doc <= wide.inner + 1, { doc: wide.doc, inner: wide.inner });

check('no page errors', pageErrors.length === 0, pageErrors);
const foreign = requests.filter((url) => !url.startsWith('file://') && !url.startsWith('data:'));
check('the page requests nothing from the network', foreign.length === 0, foreign);

await browser.close();
console.log(fails === 0 ? '\nall CSV reconciliation checks passed' : `\n${fails} CSV reconciliation checks failed`);
process.exit(fails === 0 ? 0 : 1);
