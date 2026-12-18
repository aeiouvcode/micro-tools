// The suite's one navigation component, applied to every page from this single definition.
//
// Run:  node tests/nav.mjs          write the footer and related links into every page
//       node tests/nav.mjs --check  assert every page carries exactly the current block
//
// Nothing is pasted by hand: each run strips the block it wrote last time and writes the current
// one, so a page cannot drift. The block is inline markup rather than a shared script or stylesheet
// because a second request per page is the one budget this lane protects; the pages stay
// self-contained and the component still lives in one place.
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyRates, stampLine } from './rates.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const SUITE = 'Free calculators and tools';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// The footer says when the page last changed, and that date is NOT derived from the page's own commit
// history any more. Deriving it there was a fixed point that could not settle: the footer is part of the
// page, so committing a re-stamped page moved the input to its own content, and the page was stale again
// the moment it was committed. It only looked stable because the date is day-granular and the re-stamp
// landed the same day; a page committed at 23:59 carried yesterday's date until the next morning, with
// nothing on the page to explain it. A build-time clock is the other obvious answer and it is worse:
// every rebuild would move every page's bytes and --check would go red each morning until someone
// rebuilt, which teaches people to ignore a red check.
//
// So the date lives in one committed file, tests/updated.json, keyed to the page's CONTENT with this
// footer removed. nav bumps it only when that content moves. Writing the footer does not change the
// input, so a re-stamp is a fixed point rather than a loop: write it, commit it, and the next run has
// nothing to do. tests/generators-idempotent.mjs asserts exactly that, twice over.
//
// A page with no entry is seeded from the last commit that touched it, which is the honest date for a
// page that has never been stamped, and it is read once rather than on every run.
const MANIFEST_PATH = join(here, 'updated.json');
const MANIFEST = existsSync(MANIFEST_PATH) ? JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) : {};
let manifestDirty = false;

const isoToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatIso = (iso) => {
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day || !MONTHS[month - 1]) throw new Error(`nav: the recorded date "${iso}" is not yyyy-mm-dd`);
  return `${day} ${MONTHS[month - 1]} ${year}`;
};

/** The page without its footer block or its style element: what nav writes, and so not the input. */
const contentOf = (html) => html
  .replace(new RegExp(`${START}[\\s\\S]*?${END}\\n?`, 'g'), '')
  .replace(/<style id="suite-nav-style">[\s\S]*?<\/style>\n?/g, '');

const contentHash = (html) => createHash('sha256').update(html).digest('hex');

/**
 * The date this page last changed: the manifest's, bumped to today when its content has moved. A page
 * with no entry is seeded from the last commit that touched it, read once.
 */
function updatedDate(page, content) {
  const hash = contentHash(content);
  const entry = MANIFEST[page];
  if (entry && entry.content === hash) return formatIso(entry.date);
  let iso = isoToday();
  if (!entry) {
    try {
      const committed = execFileSync('git', ['log', '-1', '--date=short', '--format=%ad', '--', page], { cwd: root, encoding: 'utf8' }).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(committed)) iso = committed;
    } catch (error) {
      // A tree with no git history still gets a date: today's, the day it was first stamped.
    }
  }
  MANIFEST[page] = { date: iso, content: hash };
  manifestDirty = true;
  return formatIso(iso);
}

const START = '<!-- suite-nav -->';
const END = '<!-- /suite-nav -->';

/** Adjacency, chosen: what a reader plausibly wants next from this page. */
const RELATED = {
  'age-calculator.html': ['working-days-custom.html', 'bmi-calculator.html', 'percentage-calculator.html'],
  'base64-tool.html': ['json-formatter.html', 'word-counter.html', 'myers-diff.html'],
  'bmi-calculator.html': ['age-calculator.html', 'percentage-calculator.html', 'working-days-custom.html'],
  'check-digit.html': ['unit-converter.html', 'json-schema-validator.html', 'password-generator.html'],
  'compound-interest.html': ['sip-calculator.html', 'xirr-cagr.html', 'swp-planner.html'],
  'cron-next-runs.html': ['working-days-custom.html', 'age-calculator.html', 'unit-converter.html'],
  'deposit-maturity-check.html': ['loan-payoff-quote-check.html', 'compound-interest.html', 'emi-calculator.html'],
  'csv-money-reconciliation.html': ['in-hand-salary-manual.html', 'gst-calculator.html', 'full-and-final-settlement.html'],
  'emi-calculator.html': ['emi-prepayment.html', 'loan-effective-rate.html', 'loan-payoff-quote-check.html'],
  'electricity-bill-check.html': ['deposit-maturity-check.html', 'household-split.html', 'unit-converter.html'],
  'emi-prepayment.html': ['emi-calculator.html', 'loan-effective-rate.html', 'loan-payoff-quote-check.html'],
  'full-and-final-settlement.html': ['move-out-settlement.html', 'in-hand-salary-manual.html', 'rent-proration.html'],
  'gst-calculator.html': ['india-income-tax-ay2026-27.html', 'csv-money-reconciliation.html', 'percentage-calculator.html'],
  'rent-receipt-hra-check.html': ['in-hand-salary-manual.html', 'india-income-tax-ay2026-27.html', 'rent-proration.html'],
  'in-hand-salary-manual.html': ['rent-receipt-hra-check.html', 'full-and-final-settlement.html', 'india-income-tax-ay2026-27.html'],
  'india-income-tax-ay2026-27.html': ['rent-receipt-hra-check.html', 'in-hand-salary-manual.html', 'gst-calculator.html'],
  'json-formatter.html': ['json-pointer.html', 'json-schema-validator.html', 'base64-tool.html'],
  'json-pointer.html': ['json-formatter.html', 'json-schema-validator.html', 'myers-diff.html'],
  'json-schema-validator.html': ['json-formatter.html', 'json-pointer.html', 'check-digit.html'],
  'loan-effective-rate.html': ['emi-calculator.html', 'emi-prepayment.html', 'loan-payoff-quote-check.html'],
  'loan-payoff-quote-check.html': ['emi-prepayment.html', 'loan-effective-rate.html', 'emi-calculator.html'],
  'household-split.html': ['move-out-settlement.html', 'rent-proration.html', 'csv-money-reconciliation.html'],
  'payslip-deduction-check.html': ['in-hand-salary-manual.html', 'full-and-final-settlement.html', 'rent-receipt-hra-check.html'],
  'move-out-settlement.html': ['household-split.html', 'full-and-final-settlement.html', 'rent-proration.html'],
  'myers-diff.html': ['json-formatter.html', 'word-counter.html', 'base64-tool.html'],
  'password-generator.html': ['check-digit.html', 'base64-tool.html', 'unit-converter.html'],
  'percentage-calculator.html': ['compound-interest.html', 'unit-converter.html', 'age-calculator.html'],
  'recurring-deposit-maturity-check.html': ['deposit-maturity-check.html', 'compound-interest.html', 'sip-calculator.html'],
  'rent-proration.html': ['move-out-settlement.html', 'rent-receipt-hra-check.html', 'full-and-final-settlement.html'],
  'sip-calculator.html': ['compound-interest.html', 'swp-planner.html', 'xirr-cagr.html'],
  'swp-planner.html': ['sip-calculator.html', 'compound-interest.html', 'xirr-cagr.html'],
  'unit-converter.html': ['percentage-calculator.html', 'check-digit.html', 'age-calculator.html'],
  'word-counter.html': ['myers-diff.html', 'base64-tool.html', 'json-formatter.html'],
  'working-days-custom.html': ['age-calculator.html', 'cron-next-runs.html', 'percentage-calculator.html'],
  'xirr-cagr.html': ['sip-calculator.html', 'compound-interest.html', 'swp-planner.html'],
};

/**
 * Category grouping for the front door, DERIVED FROM THE PAGES THEMSELVES.
 *
 * Each page carries its own <meta name="nav" content="..."> and its own <title>. The table below is
 * only the order the categories are printed in; the membership is read off the pages. That is the fix
 * for a real defect: the membership used to be a hand-kept list here, so a new page could be built,
 * pass every builder, and still be invisible to the navigation because nobody remembered to add it.
 * A page with no category is now fatal, the same way a page with no </head> is.
 */
const CATEGORY_ORDER = ['Money and loans', 'Pay, tax and settlements', 'Text and code', 'Dates and time', 'Everyday'];

const PAGE_CATEGORY = new Map();
const CATEGORY_MEMBERS = new Map();
const UNCATEGORISED = [];

function deriveCategories(pages, read) {
  for (const page of pages) {
    const html = read(page);
    const m = html.match(/<meta name="nav" content="([^"]+)"/);
    if (!m) { UNCATEGORISED.push(page); continue; }
    const cat = m[1];
    PAGE_CATEGORY.set(page, cat);
    if (!CATEGORY_MEMBERS.has(cat)) CATEGORY_MEMBERS.set(cat, []);
    CATEGORY_MEMBERS.get(cat).push(page);
  }
  for (const cat of CATEGORY_MEMBERS.keys()) {
    if (!CATEGORY_ORDER.includes(cat)) CATEGORY_ORDER.push(cat);
  }
}

const LEGACY_CATEGORIES = [
  ['Money and loans', ['compound-interest.html', 'emi-calculator.html', 'emi-prepayment.html', 'loan-effective-rate.html', 'loan-payoff-quote-check.html', 'deposit-maturity-check.html', 'recurring-deposit-maturity-check.html', 'sip-calculator.html', 'swp-planner.html', 'xirr-cagr.html']],
  ['Pay, tax and settlements', ['in-hand-salary-manual.html', 'rent-receipt-hra-check.html', 'india-income-tax-ay2026-27.html', 'gst-calculator.html', 'full-and-final-settlement.html', 'move-out-settlement.html', 'household-split.html', 'rent-proration.html', 'payslip-deduction-check.html', 'csv-money-reconciliation.html']],
  ['Text and code', ['json-formatter.html', 'json-pointer.html', 'json-schema-validator.html', 'base64-tool.html', 'myers-diff.html', 'word-counter.html']],
  ['Dates and time', ['age-calculator.html', 'working-days-custom.html', 'cron-next-runs.html']],
  ['Everyday', ['bmi-calculator.html', 'percentage-calculator.html', 'unit-converter.html', 'check-digit.html', 'password-generator.html', 'electricity-bill-check.html']],
];

const TITLES = {
  'age-calculator.html': 'Age Calculator',
  'base64-tool.html': 'Base64 Encode & Decode',
  'bmi-calculator.html': 'BMI Calculator',
  'check-digit.html': 'Check digit calculator',
  'compound-interest.html': 'Compound Interest Calculator',
  'cron-next-runs.html': 'Cron next-run parser',
  'deposit-maturity-check.html': 'Deposit maturity check',
  'csv-money-reconciliation.html': 'CSV money reconciliation',
  'electricity-bill-check.html': 'Electricity bill check',
  'emi-calculator.html': 'EMI Calculator',
  'emi-prepayment.html': 'EMI prepayment calculator',
  'full-and-final-settlement.html': 'Full and final settlement statement',
  'gst-calculator.html': 'GST Calculator',
  'hra-exemption.html': 'HRA calculator (moved)',
  'in-hand-salary-manual.html': 'In-hand salary calculator',
  'india-income-tax-ay2026-27.html': 'Income tax: AY 2026-27',
  'json-formatter.html': 'JSON Formatter & Validator',
  'json-pointer.html': 'JSON Pointer resolver',
  'json-schema-validator.html': 'JSON Schema validator',
  'loan-effective-rate.html': 'Loan effective-rate calculator',
  'loan-payoff-quote-check.html': 'Loan payoff quote check',
  'household-split.html': 'Household split statement',
  'move-out-settlement.html': 'Move-out settlement statement',
  'myers-diff.html': 'Myers text diff',
  'password-generator.html': 'Password Generator',
  'payslip-deduction-check.html': 'Payslip deduction check',
  'percentage-calculator.html': 'Percentage Calculator',
  'recurring-deposit-maturity-check.html': 'Recurring deposit maturity check',
  'rent-proration.html': 'Rent proration calculator',
  'sip-calculator.html': 'SIP Calculator',
  'swp-planner.html': 'SWP withdrawal planner',
  'unit-converter.html': 'Unit Converter',
  'word-counter.html': 'Word Counter',
  'working-days-custom.html': 'Working days calculator',
  'xirr-cagr.html': 'XIRR & CAGR calculator',
};

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function block(page, updated) {
  const related = (RELATED[page] || []).filter((href) => LABELS[href]);
  const links = related.map((href) => `<a href="${href}">${escape(LABELS[href])}</a>`).join(' · ');
  // The rate line is generated from rates.json, never typed onto a page. The date a rate was last
  // checked against its source is the one thing a reader cannot verify for themselves and the one
  // thing a person forgets to update, so it is a build output like the footer date. A page that
  // carries no registered rate gets no line.
  const rates = stampLine(page);
  const rateLine = rates ? `\n<p class="suite-rates">${escape(rates)}</p>` : '';
  // A page with no related link prints no "Next:" line at all. It used to print the label with nothing after it,
  // which is a promise of a link that is not there: nine pages carried it, every one of them the last in its
  // category, and it was invisible to the block comparison because the block was exactly what was written.
  const nextLine = links ? `<p class="suite-next">Next: ${links}</p>\n` : '';
  return `${START}
<footer class="suite">
${nextLine}<p class="suite-line"><a href="./">${escape(SUITE)}</a> · ${listed.length} tools · Updated ${updated}</p>${rateLine}
</footer>
${END}`;
}

const STYLE = `<style id="suite-nav-style">.suite{margin:30px 0 0;padding-top:14px;border-top:1px solid currentColor;border-color:#d8d8d8;font-size:.875rem;line-height:1.6;color:#5c646e}.suite p{margin:0 0 6px}.suite a{color:inherit;text-decoration:underline}.suite-next a{font-weight:600}.suite-line a{display:inline-flex;align-items:center;min-height:44px}</style>`;

function apply(html, page) {
  // A page with no closing head tag silently loses the style element: the footer still lands, so the
  // page looks done and renders unstyled. That is how the recurring-deposit page shipped at 269c3376.
  if (!html.includes('</head>')) throw new Error(`nav: ${page} has no </head>, so the style element cannot be injected and the footer would render unstyled`);
  let out = contentOf(html);
  const styleTag = STYLE;
  // Rates are substituted before the date is computed, so a rate change moves the date; the footer is
  // written after it, so a footer re-stamp cannot.
  out = applyRates(out);
  const nav = block(page, updatedDate(page, out));
  // Prefer </main>; twelve live pages have no main element and take the </body> anchor instead. What is
  // not allowed is an anchor that is absent: the injection then does nothing, and a page with a footer
  // but no style (or no footer at all) reads as done. Both are asserted below rather than assumed.
  if (out.includes('</main>')) {
    out = out.replace('</main>', `${nav}\n</main>`);
  } else if (out.includes('</body>')) {
    out = out.replace('</body>', `${nav}\n</body>`);
  } else {
    throw new Error(`nav: ${page} has neither </main> nor </body>, so the footer cannot be placed`);
  }
  out = out.replace('</head>', `${styleTag}\n</head>`);
  // {{rate:id}} is the only way a rate reaches a page. Substituting here means the value and the
  // footer's checked date come from the same file, and a token with no entry throws instead of
  // shipping a placeholder.
  out = applyRates(out);
  if (!out.includes(START)) throw new Error(`nav: ${page} did not receive the footer block`);
  if (!out.includes('<style id="suite-nav-style">')) throw new Error(`nav: ${page} did not receive the style element`);
  return out;
}

// The pages that get a nav block are the pages that declare a category, not a list kept here.
const rootAll = readdirSync(root).filter((name) => name.endsWith('.html')).sort();
deriveCategories(rootAll, (name) => readFileSync(join(root, name), 'utf8'));
const uncategorised = UNCATEGORISED.filter((name) => !['index.html', 'fleet.html'].includes(name));
if (uncategorised.length) {
  console.error(`nav: ${uncategorised.length} page(s) declare no <meta name="nav"> category: ${uncategorised.join(', ')}`);
  console.error('nav: a page with no category would ship with no footer and no related links, so this is fatal');
  process.exit(1);
}
const pages = rootAll.filter((name) => PAGE_CATEGORY.has(name)).sort();
// The footer's number is the number of tools the front door lists, not the number of pages that
// happen to exist: a page held back from the hub would otherwise make every footer overstate the
// fleet by one, which is a claim a reader can falsify by counting the front door.
// The front door's cards, which is what a reader can count. It used to be every href="*.html" on the page,
// which swept in the page's own canonical and its footer links and made the footer claim 41 tools beside a
// list of 31 cards. A number in copy that nothing verifies is the defect; this one is now the list itself.
// Every entry a reader can see on the front door: the cards and the plain-list entries. It used to be every
// href on the hub page, which swept in the canonical and the footer's own links and made the footer claim 41
// tools beside 42 entries; then it was the plain entries alone, which was 32 beside 42. The count is the page.
const hubHtml = readFileSync(join(here, '..', 'index.html'), 'utf8');
const hub = new Set([...hubHtml.matchAll(/<a class="card" href="([^"#?]+\.html)"|<li><a href="([^"#?]+\.html)"/g)].map((m) => m[1] || m[2]));
const listed = pages.filter((name) => hub.has(name));

// The label comes from the page's own <title>; TITLES only overrides where the title is not the
// label we want. The tool count in the footer is the number of pages found, so a new page cannot
// leave it stale, and a page with no <title> is fatal rather than shipping a blank link.
const LABELS = {};
for (const page of pages) {
  const html = readFileSync(join(root, page), 'utf8');
  const t = html.match(/<title>([^<]+)<\/title>/);
  if (!t && !TITLES[page]) { console.error(`nav: ${page} has no <title>, so it has no label`); process.exit(1); }
  LABELS[page] = TITLES[page] || t[1].trim();
}
const check = process.argv.includes('--check');
let written = 0;
const problems = [];
const unstyled = [];

for (const page of pages) {
  const path = join(root, page);
  const before = readFileSync(path, 'utf8');
  const after = apply(before, page);
  // The detector has to be shown firing on the shape it exists for, or it is a regular expression nobody has run
// against a failing input. This is the proof, on fixtures rather than on the fleet, because the fleet is now clean.
if (process.argv.includes('--selftest')) {
  const DANGLING = /class="suite-next">Next:\s*<\/p>/;
  const bad = '<p class="suite-next">Next: </p>';
  const alsoBad = '<p class="suite-next">Next:\n</p>';
  const good = '<p class="suite-next">Next: <a href="x.html">Something</a></p>';
  const absent = '<p class="suite-line">Free calculators and tools</p>';
  const results = [
    [DANGLING.test(bad), true, 'a dangling Next: is caught'],
    [DANGLING.test(alsoBad), true, 'a dangling Next: with whitespace is caught'],
    [DANGLING.test(good), false, 'a real Next: link is not caught'],
    [DANGLING.test(absent), false, 'a footer with no Next: line is not caught'],
  ];
  let bad_count = 0;
  for (const [got, want, label] of results) {
    if (got !== want) { bad_count += 1; console.log(`nav selftest FAILED: ${label} (got ${got}, wanted ${want})`); }
  }
  if (bad_count) process.exit(1);
  console.log(`nav selftest: ${results.length} fixtures, the detector fires on both dangling shapes and on neither real link`);
  process.exit(0);
}

if (check) {
    if (before !== after) problems.push(page);
    else if (!before.includes('<style id="suite-nav-style">')) unstyled.push(page);
  } else if (before !== after) {
    writeFileSync(path, after);
    written += 1;
  }
}

const rootFiles = readdirSync(root).filter((name) => name.endsWith('.html')).sort();
const rootWithout = rootFiles.filter((name) => !readFileSync(join(root, name), 'utf8').includes(START));
// index.html is the front door, whose navigation is the card list itself. fleet.html is generated by
// another lane's generator, which owns its markup and its footer; hand-editing the block into it would
// make the next regeneration disagree with the tree, so it is excluded here rather than patched there.
const expectedWithout = ['index.html', 'fleet.html'];
const withoutMatches = rootWithout.length === expectedWithout.length && rootWithout.every((name) => expectedWithout.includes(name));

// The detector has to be shown firing on the shape it exists for, or it is a regular expression nobody has run
// against a failing input. This is the proof, on fixtures rather than on the fleet, because the fleet is now clean.
if (process.argv.includes('--selftest')) {
  const DANGLING = /class="suite-next">Next:\s*<\/p>/;
  const bad = '<p class="suite-next">Next: </p>';
  const alsoBad = '<p class="suite-next">Next:\n</p>';
  const good = '<p class="suite-next">Next: <a href="x.html">Something</a></p>';
  const absent = '<p class="suite-line">Free calculators and tools</p>';
  const results = [
    [DANGLING.test(bad), true, 'a dangling Next: is caught'],
    [DANGLING.test(alsoBad), true, 'a dangling Next: with whitespace is caught'],
    [DANGLING.test(good), false, 'a real Next: link is not caught'],
    [DANGLING.test(absent), false, 'a footer with no Next: line is not caught'],
  ];
  let bad_count = 0;
  for (const [got, want, label] of results) {
    if (got !== want) { bad_count += 1; console.log(`nav selftest FAILED: ${label} (got ${got}, wanted ${want})`); }
  }
  if (bad_count) process.exit(1);
  console.log(`nav selftest: ${results.length} fixtures, the detector fires on both dangling shapes and on neither real link`);
  process.exit(0);
}

if (check) {
  if (problems.length) {
    console.log(`nav: ${problems.length} page(s) do not carry the current block: ${problems.join(', ')}`);
    console.log('nav: likely cause if this follows a build: a page regenerated from tests/template*.html drops the');
    console.log('nav: block, because the block is applied after the build. Run `node tests/nav.mjs` again after any');
    console.log('nav: page build (build.mjs, build-ff.mjs, build-lq.mjs), then re-run this check.');
    process.exit(1);
  }
  if (unstyled.length) {
    console.log(`nav: ${unstyled.length} page(s) carry the footer without the style element: ${unstyled.join(', ')}`);
    process.exit(1);
  }
  // A "Next:" label with nothing after it is a link the reader is promised and cannot take. It survived a block
  // comparison because the block written and the block compared were the same string: the defect was inside the
  // definition, so nothing that compares output with the definition could see it.
  const DANGLING = /class="suite-next">Next:\s*<\/p>/;
  const dangling = rootFiles.filter((name) => DANGLING.test(readFileSync(join(root, name), 'utf8')));
  if (dangling.length) {
    console.log(`nav: ${dangling.length} page(s) print "Next:" with no link after it: ${dangling.join(', ')}`);
    process.exit(1);
  }
  if (!withoutMatches) {
    console.log(`nav: the root html files without the footer are ${rootWithout.join(', ') || 'none'}, expected ${expectedWithout.join(', ')}`);
    process.exit(1);
  }
  console.log(`nav: ${pages.length} of ${rootFiles.length} root html files carry the current footer and related links; ${expectedWithout.join(', ')} carries none, by design`);
} else {
  console.log(`nav: wrote the block into ${written} of ${pages.length} pages (${pages.length - written} already current)`);
}
if (!check && manifestDirty) {
  const ordered = {};
  for (const key of Object.keys(MANIFEST).sort()) ordered[key] = MANIFEST[key];
  writeFileSync(MANIFEST_PATH, JSON.stringify(ordered, null, 1) + '\n');
}

console.log(`nav: ${pages.length} of ${rootFiles.length} root html files carry the footer, ${[...CATEGORY_MEMBERS.values()].reduce((n, m) => n + m.length, 0)} categorised across ${CATEGORY_MEMBERS.size} categories`);
