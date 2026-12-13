// One money formatter, fourteen copies of it, and a table that says what each copy must print.
//
// Run:  node tests/money-format.mjs
//
// Why this suite exists. Every other money suite in this repo asserts the VALUE of a figure, and a grouping defect
// does not change a value: 1500 and "15,00" are the same number. So the defect that shipped on hospital-bill-check
// - the integer part grouped in pairs from the right with no last-three-digits step, so 100 printed as 1,00 and
// 1500 as 15,00 - passed all 76 suites. A formatter can only be caught by asserting the rendered string.
//
// The table starts at 99 and 100 rather than at 999, because that is where the rule begins: below three digits
// there is nothing to group, and the broken copy printed 9,99 for 999 and 1,00 for 100. A table that starts at 999
// would still catch it, but a table that starts at 99 documents the smallest value at which the rule applies.
//
// The table is frozen with its reason, and the assertion is on the string it names, because the string IS the
// contract here: a statutory-looking grouping rule has exactly one correct rendering per value.
//
// Each page is tested through its own function, called the way that page calls it, rather than through a copy of
// the rule kept in this file. That is what makes the result a statement about the pages.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { formatMoney as engineFormatMoney } from '../hospital.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

// Whole rupees, and what the integer part must read. 99 and 100 are the boundary: no comma, then still no comma.
const TABLE = [
  ['99', '99'],
  ['100', '100'],
  ['101', '101'],
  ['150', '150'],
  ['999', '999'],
  ['1000', '1,000'],
  ['1500', '1,500'],
  ['48250', '48,250'],
  ['99999', '99,999'],
  ['100000', '1,00,000'],
  ['999999', '9,99,999'],
  ['1000000', '10,00,000'],
  ['1500000', '15,00,000'],
];

// The pages, each with the shape of its own formatter. 'money' returns the whole amount with a currency mark and
// two decimals; 'group' returns the integer part alone, which is how the six settlement-shaped pages use it.
const PAGES = [
  { file: 'credit-card-interest-check.html', name: 'rupees', kind: 'money', number: true },
  { file: 'csv-money-reconciliation.html', name: 'indianGroup', kind: 'group' },
  { file: 'deposit-maturity-check.html', name: 'group', kind: 'group', args: ["'inr'"] },
  { file: 'full-and-final-settlement.html', name: 'group', kind: 'group', args: ["'inr'"] },
  { file: 'hospital-bill-check.html', name: 'formatMoney', kind: 'money' },
  { file: 'invoice-cash-now.html', name: 'formatMoney', kind: 'money' },
  { file: 'loan-offer-comparison.html', name: 'formatMoney', kind: 'money' },
  { file: 'loan-payoff-quote-check.html', name: 'group', kind: 'group', args: ["'inr'"] },
  { file: 'loan-refinance-break-even.html', name: 'formatMoney', kind: 'money' },
  { file: 'move-out-settlement.html', name: 'group', kind: 'group', args: ["'inr'"] },
  { file: 'recurring-deposit-maturity-check.html', name: 'group', kind: 'group', args: ["'inr'"] },
  { file: 'refinance-fee-financing.html', name: 'formatMoney', kind: 'money' },
  { file: 'rent-proration.html', name: 'group', kind: 'group', args: ["'inr'"] },
  { file: 'salary-slip-check.html', name: 'formatMoney', kind: 'money' },
];

// Pull one function out of a page by name. The source is taken from the page, never retyped here: a copy of the
// rule in this file would pass while the page stayed broken.
function extract(page, name) {
  const patterns = [
    new RegExp(`function\\s+${name}\\s*\\(`),
    new RegExp(`(?:const|let|var)\\s+${name}\\s*=\\s*(?:function\\s*)?\\(`),
  ];
  let at = -1;
  for (const p of patterns) { const m = page.match(p); if (m) { at = m.index; break; } }
  if (at < 0) return null;
  let i = page.indexOf('{', at);
  if (i < 0) return null;
  let depth = 0;
  for (let j = i; j < page.length; j += 1) {
    if (page[j] === '{') depth += 1;
    else if (page[j] === '}') { depth -= 1; if (depth === 0) return page.slice(at, j + 1); }
  }
  return null;
}

const built = (source) => {
  // eslint-disable-next-line no-new-func
  const made = new Function(`${source}; return ${source.match(/function\s+(\w+)/) ? source.match(/function\s+(\w+)/)[1] : source.match(/(?:const|let|var)\s+(\w+)/)[1]};`)();
  return made;
};

// The engine is the source of truth for the shared form once the consolidation lands, so it is tested directly.
{
  const bad = TABLE.filter(([whole, want]) => engineFormatMoney(BigInt(whole) * 100n) !== `₹${want}.00`);
  check(`hospital.mjs formatMoney groups all ${TABLE.length} values`, bad.length === 0, bad.map(([w, want]) => `${w}: got ${engineFormatMoney(BigInt(w) * 100n)}, want ₹${want}.00`));
  check('hospital.mjs formatMoney keeps the paise', engineFormatMoney(150099n) === '₹1,500.99', engineFormatMoney(150099n));
  check('hospital.mjs formatMoney groups a dollar amount in threes', engineFormatMoney(150000n, '$') === '$1,500.00', engineFormatMoney(150000n, '$'));
}

let pagesOk = 0;
for (const p of PAGES) {
  const page = readFileSync(join(root, p.file), 'utf8');
  const source = extract(page, p.name);
  if (!source) { check(`${p.file}: found ${p.name}`, false, 'function not found in the page'); continue; }
  let fn;
  try { fn = built(source); } catch (e) { check(`${p.file}: ${p.name} parses`, false, String(e).slice(0, 120)); continue; }
  const render = (whole) => {
    if (p.kind === 'group') return fn(whole, ...(p.args || []).map((a) => a.replace(/'/g, '')));
    return p.number ? fn(Number(whole)) : fn(BigInt(whole) * 100n);
  };
  const bad = TABLE.filter(([whole, want]) => {
    const got = String(render(whole));
    return p.kind === 'group' ? got !== want : got !== `₹${want}.00`;
  });
  if (bad.length === 0) pagesOk += 1;
  check(`${p.file}: ${p.name} groups all ${TABLE.length} values`, bad.length === 0,
    bad.slice(0, 4).map(([w, want]) => `${w}: got ${render(w)}, want ${p.kind === 'group' ? want : '₹' + want + '.00'}`));
}

console.log(`\nmoney-format: ${pagesOk} of ${PAGES.length} pages group every value in the table, and the table starts at 99 where the rule starts`);
process.exit(fails === 0 ? 0 : 1);
