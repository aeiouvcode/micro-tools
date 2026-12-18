// The pro rata classes on the gratuity page: fixed-term and deceased employees, section 53(2) third proviso.
//
// Run:  node tests/gr-prorata.mjs
//
// Assertions are on RENDERED text, and the two figures are the ones written down in GRATUITY-PRORATA-PRE-REGISTRATION.md
// before this code existed. The point of the suite is not that the arithmetic is hard: it is that the page must not print
// the ordinary five-year refusal over a figure it computed for a class the Code exempts from it, and must not show two
// answers of equal standing where the reader asked for one.
import { existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { gratuityClaim, yearsDescription, EMPLOYMENT_CLASSES } from '../gratuity.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const FILE = join(root, 'gratuity-check.html');
const PAGE = 'file://' + FILE;
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const SHOTS = process.env.SHOT_DIR || '/downloads';
if (!existsSync(FILE)) throw new Error(`gr-prorata: missing ${FILE}; run node tests/build-gr.mjs first`);
mkdirSync(SHOTS, { recursive: true });

let checks = 0;
const failures = [];
function ok(condition, label) {
  checks += 1;
  if (!condition) failures.push(label);
}
function equal(actual, expected, label) {
  ok(String(actual) === String(expected), `${label}: expected ${expected}, got ${actual}`);
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 393, height: 900 });
  await page.goto(PAGE, { waitUntil: 'load' });

  async function fill(values) {
    for (const [id, value] of Object.entries(values)) {
      await page.$eval(`#${id}`, (el, v) => {
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, value);
    }
  }
  const text = (sel) => page.$eval(sel, (el) => el.textContent.trim());
  const shown = () => page.evaluate(() => document.body.innerText);

  // The control exists and offers the two statutory classes.
  equal(await page.$$eval('#class option', (els) => els.length), 3, 'the class control offers three options');
  equal(await page.$eval('#class', (el) => el.value), 'ordinary', 'the page opens on the ordinary class');

  // P2: four years and six months, 45,000 a month. Ordinary counts four years; the pro rata class uses four and a half.
  const base = { salary: '45000', joined: '2021-01-01', left: '2025-07-01', perYear: '15', divisor: '26', letter: '' };
  await fill({ ...base, class: 'ordinary' });
  equal(await text('#verdictAmount'), '₹1,03,846.15', 'P2: the ordinary class counts four years at 45,000');
  ok((await text('#verdictLead')).includes('Below five years'), 'P2: the ordinary lead at four and a half years is the five-year one');
  equal(await page.$eval('#proRataLine', (el) => el.hidden), true, 'P2: no pro rata line on the ordinary class');

  await fill({ class: 'fixedTerm' });
  equal(await text('#verdictAmount'), '₹1,16,826.92', 'P2: the fixed-term class is paid over four and a half years');
  ok((await text('#verdictLead')).includes('pro rata'), 'P2: the lead names the basis of the figure');
  const proLine = await text('#proRataLine');
  ok(proLine.includes('does not define pro rata'), 'P2: the line says the section does not define it');
  ok(proLine.includes('proportional to service'), 'P2: the line names the reading taken');
  ok(proLine.includes('₹1,03,846.15'), 'P2: the line names what the rounding rule would have given');
  ok(proLine.includes('₹12,980.77'), 'P2: the line names the difference in rupees');
  ok(proLine.includes('in your favour'), 'P2: the difference is described, not left as a bare number');
  // The sentence under the figure must describe the years the figure used, not the years the rounding rule would count.
  const under = await text('#verdictWhich');
  ok(under.includes('4.5'), 'the sentence under the figure names the years the figure used');
  ok(!under.includes('counts 4 years'), 'the rounding sentence does not sit under a pro rata figure');
  // The reading line sits beneath the figure, not above it: one number first, the reasoning after it.
  const order = await page.evaluate(() => {
    const v = document.getElementById('verdict');
    const l = document.getElementById('proRataLine');
    return (v.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  });
  ok(order, 'the pro rata line follows the figure in the document');

  // The years block must not keep saying the scheme counts whole years when the figure does not use them.
  const yearsText = await text('#years');
  ok(yearsText.includes('Years of service the figure uses'), 'P5: the years line is relabelled for a pro rata figure');
  ok(yearsText.includes('4.5'), 'P5: the years line shows the fractional service');
  ok(!yearsText.includes('Years the scheme counts'), 'P5: the whole-year line is gone for this class');
  // The operative row must come before the comparison, and the comparison must say it is not what was applied.
  const rows = await page.$$eval('#years .line', (els) => els.map((el) => el.innerText.replace(/\s+/g, ' ').trim()));
  const opIndex = rows.findIndex((r) => r.includes('Years of service the figure uses'));
  const cmpIndex = rows.findIndex((r) => r.includes('Six-month rule'));
  ok(opIndex >= 0, 'the operative row exists');
  ok(cmpIndex > opIndex, `no row above the figure concludes the six months do not count (operative ${opIndex}, comparison ${cmpIndex})`);
  ok(rows[cmpIndex].startsWith('Six-month rule'), 'the comparison row has the short label');
  // The label must sit on one line: at 412px the old label wrapped to three and pushed the row's height.
  const labelLines = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#years .line')];
    const row = rows[rows.length - 1];
    const span = row.querySelector('.head span');
    const lh = parseFloat(getComputedStyle(span).lineHeight) || 20;
    return Math.round(span.getBoundingClientRect().height / lh);
  });
  ok(labelLines === 1, `the comparison label fits one line (${labelLines})`);
  ok(rows[cmpIndex].includes('These months count, because this class is paid pro rata'), 'the comparison row opens with what applies to this reader');
  ok(rows[cmpIndex].includes('Counted the other way: 4 years'), 'the comparison row names the other count without repeating the label');
  ok(!rows[cmpIndex].toLowerCase().includes('six-month rule would'), 'the comparison row does not say the label word twice');
  ok(!rows[cmpIndex].includes('4.5 years:'), 'the comparison row does not restate the figure the operative row carries');

  // P3: two years exactly, 30,000. The ordinary class prints the five-year refusal; the fixed-term class must not.
  const short = { salary: '30000', joined: '2021-01-01', left: '2023-01-01', perYear: '15', divisor: '26', letter: '' };
  await fill({ ...short, class: 'ordinary' });
  ok((await text('#verdictLead')).includes('nothing is payable'), 'P3: the ordinary class states the five-year condition');
  await fill({ class: 'fixedTerm' });
  equal(await text('#verdictAmount'), '₹34,615.38', 'P3: two years on a fixed term is paid pro rata');
  ok(!(await text('#verdictLead')).includes('nothing is payable'), 'P3: the five-year refusal does not sit over a pro rata figure');
  ok((await text('#verdictLead')).includes('pro rata'), 'P3: the lead says why it is payable');

  // The deceased class takes the same path and is named as such.
  await fill({ class: 'deceased' });
  equal(await text('#verdictAmount'), '₹34,615.38', 'the deceased class is computed on the same basis');
  const statement = await page.$eval('#statement', (el) => el.value);
  ok(statement.includes('employee died in service'), 'P6: the statement names the class');
  ok(statement.includes('on a pro rata basis over 2 years of service'), 'P6: the statement names the service the figure used');
  ok(statement.includes('does not define') || statement.includes('paid pro rata without defining it'), 'P6: the statement carries the reading, so a pasted figure is not bare');
  // The statement leaves the page, so it gets the same check as the screen: it must not describe the rounded years.
  ok(!/so the scheme counts \d+ years/.test(statement), 'the statement does not describe the rounded years over a pro rata figure');
  ok(statement.includes('used as 2 years because this class is paid in proportion to service'), 'the statement names the years the figure used');

  // No rendered escape sequences, undefined or NaN anywhere on the pro rata path.
  const body = await shown();
  ok(!body.includes('undefined'), 'no undefined reached the page');
  ok(!body.includes('NaN'), 'no NaN reached the page');
  ok(!body.includes('\\u20B9'), 'no literal escape sequence is displayed');

  // P4: the phone layout. The control is reachable, its targets are full size, and nothing scrolls sideways.
  await page.setViewport({ width: 412, height: 900, deviceScaleFactor: 2 });
  await page.reload({ waitUntil: 'load' });
  const box = await page.$eval('#class', (el) => {
    const r = el.getBoundingClientRect();
    return { width: Math.round(r.width), height: Math.round(r.height), font: parseFloat(getComputedStyle(el).fontSize) };
  });
  ok(box.height >= 44, `P4: the class control is at least 44px tall (${box.height})`);
  ok(box.font >= 16, `P4: the class control sets text at 16px or more (${box.font})`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(overflow <= 0, `P4: no horizontal scroll at 412px (${overflow}px)`);
  await page.select('#class', 'fixedTerm');
  await page.evaluate(() => {
    for (const [id, v] of Object.entries({ salary: '45000', joined: '2021-01-01', left: '2025-07-01', perYear: '15', divisor: '26' })) {
      const el = document.getElementById(id);
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await new Promise((r) => setTimeout(r, 250));
  await page.screenshot({ path: join(SHOTS, 'gr-prorata-412.png'), fullPage: false });
  equal(await text('#verdictAmount'), '₹1,16,826.92', 'P4: the pro rata figure survives the phone viewport');

  // THE STRUCTURAL PROPERTY, checked on every run rather than once. Two classes are added to the class table as data
  // only - one proportional, one rounded - and every description of the years must come out right with no sentence
  // edited. This is what makes the composition real: a class that did not exist when the sentences were written
  // produces correct ones. Without it the guarantee is a fact about one afternoon.
  EMPLOYMENT_CLASSES.probeProportional = { yearMode: 'proportional', label: 'probe, proportional' };
  EMPLOYMENT_CLASSES.probeRounded = { yearMode: 'rounded', label: 'probe, rounded' };
  const probe = (cls) => gratuityClaim({
    salaryMonthlyPaise: 4500000n, joinedISO: '2021-01-01', leftISO: '2025-07-01',
    daysPerYear: 15n, daysPerMonth: 26n, employmentClass: cls
  });
  const propDesc = yearsDescription(probe('probeProportional'));
  const roundDesc = yearsDescription(probe('probeRounded'));
  ok(propDesc.sentence.includes('used as 4.5 years because this class is paid in proportion to service'), 'a class defined as data alone gets the proportional sentence');
  ok(propDesc.statement === propDesc.sentence, 'the statement carries the same composed sentence');
  ok(propDesc.rows[2][0] === 'Years of service the figure uses' && propDesc.rows[2][1].startsWith('4.5'), 'the operative row comes from the class mode');
  ok(propDesc.rows[3][1].includes('Counted the other way: 4 years'), 'the comparison row names the other count for a class that did not exist when it was written');
  ok(propDesc.rows[3][0] === 'Six-month rule', 'the comparison label comes from the composition too');
  ok(roundDesc.sentence.includes('so the scheme counts 4 years'), 'a new rounded class gets the rounding sentence');
  ok(roundDesc.rows[2][0] === 'What the last year comes to, and the rule', 'a new rounded class gets the rounding row in the operative position');
  ok(Number(probe('probeProportional').computedPaise) === 11682692 && Number(probe('probeRounded').computedPaise) === 10384615, 'both probe classes compute the pre-registered figures');
  delete EMPLOYMENT_CLASSES.probeProportional;
  delete EMPLOYMENT_CLASSES.probeRounded;
} finally {
  await browser.close();
}

if (failures.length) {
  console.error(`gr-prorata: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`gr-prorata: ${checks} checks passed`);
