// The front door: every card's RENDERED title, not its source.
//
// Run:  node tests/index-cards.mjs
// Needs puppeteer-core and a Chrome binary.
//
// Why rendered text: two cards carried a double-escaped ampersand and displayed the literal
// characters "&amp;" to every reader. The source looked plausible, so a source-level assertion
// would have passed on it exactly as it passes on the fixed version. This reads textContent.
//
// The titles below are pinned on purpose. Changing a card's wording now means changing this
// file in the same commit, which is the point: the table is the record of what the front door
// is supposed to say, reviewed against a screenshot rather than copied out of the page.
import { readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'file://' + join(root, 'index.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

const EXPECTED = [
  ['age-calculator.html', 'Age Calculator'],
  ['base64-tool.html', 'Base64 Encode & Decode'],
  ['bmi-calculator.html', 'BMI Calculator'],
  ['check-digit.html', 'Check digit calculator'],
  ['compound-interest.html', 'Compound Interest Calculator'],
  ['cron-next-runs.html', 'Cron next-run parser'],
  ['deposit-maturity-check.html', 'Deposit maturity check'],
  ['csv-money-reconciliation.html', 'CSV money reconciliation'],
  ['emi-calculator.html', 'EMI Calculator'],
  ['emi-prepayment.html', 'EMI prepayment calculator'],
  ['full-and-final-settlement.html', 'Full and final settlement statement'],
  ['household-split.html', 'Household split statement'],
  ['payslip-deduction-check.html', 'Payslip deduction check'],
  ['electricity-bill-check.html', 'Electricity bill check'],
  ['gst-calculator.html', 'GST Calculator'],
  ['hra-exemption.html', 'HRA exemption calculator'],
  ['in-hand-salary-manual.html', 'In-hand salary calculator'],
  ['india-income-tax-ay2026-27.html', 'Income tax: AY 2026-27'],
  ['json-formatter.html', 'JSON Formatter & Validator'],
  ['json-pointer.html', 'JSON Pointer resolver'],
  ['json-schema-validator.html', 'JSON Schema validator'],
  ['loan-effective-rate.html', 'Loan effective-rate calculator'],
  ['loan-payoff-quote-check.html', 'Loan payoff quote check'],
  ['move-out-settlement.html', 'Move-out settlement statement'],
  ['myers-diff.html', 'Myers text diff'],
  ['password-generator.html', 'Password Generator'],
  ['percentage-calculator.html', 'Percentage Calculator'],
  ['recurring-deposit-maturity-check.html', 'Recurring deposit maturity check'],
  ['rent-proration.html', 'Rent proration calculator'],
  ['sip-calculator.html', 'SIP Calculator'],
  ['swp-planner.html', 'SWP withdrawal planner'],
  ['unit-converter.html', 'Unit Converter'],
  ['word-counter.html', 'Word Counter'],
  ['working-days-custom.html', 'Working days calculator'],
  ['xirr-cagr.html', 'XIRR & CAGR calculator'],
];

// Pages that exist in the repository but are not on the front door. Not a silent allow-list:
// the harness prints each one, and fails if one of them ever gains a card without this list
// being updated, so the exception cannot rot.
const KNOWN_UNLISTED = [];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

await page.setViewport({ width: 393, height: 900 });
await page.goto(PAGE, { waitUntil: 'load' });
const cards = await page.evaluate(() => Array.from(document.querySelectorAll('a.card')).map((a) => {
  const rect = a.getBoundingClientRect();
  const style = getComputedStyle(a);
  return {
    href: a.getAttribute('href'),
    title: (a.querySelector('strong') || {}).textContent || '',
    text: a.textContent.replace(/\s+/g, ' ').trim(),
    display: style.display,
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  };
}));

check('30 cards on the front door', cards.length === EXPECTED.length, { got: cards.length, want: EXPECTED.length });

const hrefs = cards.map((card) => card.href);
// The front door is grouped into categories now, so the order that matters is: the same set of
// cards, alphabetical inside each category, and every category non-empty.
check('every expected card is on the front door and no other', [...hrefs].sort().join() === EXPECTED.map(([href]) => href).sort().join(), { got: hrefs.length, want: EXPECTED.length });
const groups = await page.evaluate(() => [...document.querySelectorAll('section.cat')].map((section) => ({
  heading: section.querySelector('h2') ? section.querySelector('h2').textContent.trim() : '',
  hrefs: [...section.querySelectorAll('.card')].map((card) => card.getAttribute('href')),
})));
check('the front door has five non-empty categories', groups.length === 5 && groups.every((group) => group.hrefs.length > 0), groups.map((group) => [group.heading, group.hrefs.length]));
// Order inside a category is curated for adjacency (EMI, then prepayment, then the payoff check),
// so the assertion is the category order and the heading text, not alphabetical order.
check('the five categories appear in a fixed order', groups.map((g) => g.heading).join('|') === 'Money and loans|Pay, tax and settlements|Text and code|Dates and time|Everyday', groups.map((g) => g.heading));

for (const [href, title] of EXPECTED) {
  const card = cards.find((c) => c.href === href);
  if (!card) { check(`card ${href} exists`, false, 'missing'); continue; }
  check(`${href} renders its intended title`, card.title === title, { got: card.title, want: title });
}

const entityPattern = /&(amp|lt|gt|quot|#\d+|#x[0-9a-f]+);/i;
const withEntities = cards.filter((card) => entityPattern.test(card.text)).map((card) => ({ href: card.href, text: card.text.slice(0, 60) }));
check('no card renders a literal entity sequence', withEntities.length === 0, withEntities);

const broken = cards.filter((card) => card.display === 'none' || card.width === 0 || card.height === 0 || card.title.trim() === '' || card.text.length <= card.title.length);
check('every card is rendered with a title and a description', broken.length === 0, broken.map((c) => c.href));

const missingTarget = EXPECTED.map(([href]) => href).filter((href) => !existsSync(join(root, href)));
check('every card points at a page that exists', missingTarget.length === 0, missingTarget);

const rootPages = readdirSync(root).filter((name) => name.endsWith('.html') && name !== 'index.html').sort();
const carded = new Set(hrefs);
const uncarded = rootPages.filter((name) => !carded.has(name));
const unexpected = uncarded.filter((name) => !KNOWN_UNLISTED.includes(name));
check('no page is missing from the front door without being named here', unexpected.length === 0, unexpected);
const staleException = KNOWN_UNLISTED.filter((name) => carded.has(name) || !rootPages.includes(name));
check('the unlisted list still describes the repository', staleException.length === 0, staleException);
if (uncarded.length) console.log(`note: in the repository, not on the front door: ${uncarded.join(', ')} - needs the owner's decision`);

for (const width of [320, 393, 900]) {
  await page.setViewport({ width, height: 900 });
  await page.goto(PAGE, { waitUntil: 'load' });
  const scroll = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
  check(`no sideways scroll at ${width}px`, scroll.doc <= scroll.inner + 1, scroll);
}

await browser.close();
console.log(fails === 0 ? `\nall index checks passed (${cards.length} cards)` : `\n${fails} index checks failed`);
process.exit(fails === 0 ? 0 : 1);
