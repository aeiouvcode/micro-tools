// Independent arithmetic oracle for india-income-tax-ay2026-27.html
//
// Purpose: check the page's own tax functions against a second implementation
// written from the published rules, in exact integer paise, and against figures
// printed in the Income Tax Department's own documents.
//
// Run:  node tests/tax-oracle.mjs
// Exit: 0 when every case matches, 1 otherwise.

// This file is not part of the site. It is not linked from any page and it is not in
// the sitemap. It sits in the repository so that anyone who opens the artifact can see
// what the page was checked against; GitHub Pages serves the whole repository, so it is
// reachable by URL, and it holds source only: no data, no secrets, nothing personal.
//
// Sources for the rules and for the anchor figures:
//   S1  Budget 2025-26 speech, new-regime slab table and rebate:
//       https://indiabudget.gov.in/budget2025-26/doc/Budget_Speech.pdf
//       ("Upto 4,00,000 Nil / From 4,00,001 to 8,00,000 5 per cent / ... /
//         Above 24,00,000 30 per cent"; rebate so no tax up to 12,00,000;
//         marginal relief applies to income marginally above 12,00,000)
//   S2  Income Tax Department, FAQs on Computation of Tax (tax year 2026-27):
//       https://www.incometaxindia.gov.in/documents/d/guest/faqs-on-computation-of-tax
//       Old-regime rates for an individual below 60: nil to 2,50,000, 5% to
//       5,00,000, 20% to 10,00,000, 30% above. Worked anchors: tax on 50,00,000
//       at normal rates = 13,12,500; tax on 1,00,00,000 = 28,12,500.
//   S3  Same FAQ, Q12: rebate is the lower of the tax and 12,500 under the old
//       regime at total income up to 5,00,000; up to 60,000 under the new
//       regime at income up to 12,00,000; above 12,00,000 the rebate is limited
//       by marginal relief so tax cannot exceed the income above 12,00,000.
//   S4  Health and education cess: 4% of the tax after rebate.
//
// Out of scope, matching the page's stated limits: surcharge (income of
// 50,00,000 and above is rejected), special-rate income, non-residents, the
// 60-plus slabs, and the statutory rounding of total income and tax payable to
// the nearest ten rupees (the page declares rounding conventions excluded).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = join(here, '..', 'india-income-tax-ay2026-27.html');

// ---------- the page under test, driven through its own functions ----------
const html = readFileSync(PAGE, 'utf8');
const inline = html.match(/<script>([\s\S]*?)<\/script>/)[1].split('if(typeof document')[0];
const page = new Function(inline + '; return {regimeTax, slabTax, compareTax, OLD, NEW, inr};')();

// ---------- second implementation, exact, in paise ----------
// Rates are integers over 1000 (50 = 5%), so no floating point enters the tax.
const SLABS = {
  old: [[250000, 0], [500000, 50], [1000000, 200], [Infinity, 300]],
  new: [[400000, 0], [800000, 50], [1200000, 100], [1600000, 150],
        [2000000, 200], [2400000, 250], [Infinity, 300]],
};

// income in whole rupees -> tax in paise, exact.
function oracleSlabTax(income, regime) {
  let tax = 0n, prev = 0n;
  const rupees = BigInt(income);
  for (const [top, rate] of SLABS[regime]) {
    const cap = top === Infinity ? rupees : BigInt(top);
    const band = (rupees < cap ? rupees : cap) - prev;
    if (band > 0n) tax += (band * BigInt(rate) * 100n) / 1000n; // ×100 paise, /1000 for the rate
    if (rupees <= cap) break;
    prev = cap;
  }
  return tax;
}

// Statute shape: the rebate can never make tax negative, and above the new
// regime threshold the tax may not exceed the income above 12,00,000.
function oracleTax(income, regime) {
  const raw = oracleSlabTax(income, regime);
  let tax = raw;
  if (regime === 'old' && income <= 500000) {
    const rebate = raw < 1250000n ? raw : 1250000n;           // 12,500 rupees in paise
    tax = raw - rebate;
  } else if (regime === 'new') {
    if (income <= 1200000) {
      const rebate = raw < 6000000n ? raw : 6000000n;          // 60,000 rupees in paise
      tax = raw - rebate;
    } else {
      const excess = BigInt(income - 1200000) * 100n;
      if (raw > excess) tax = excess;                          // marginal relief binds
    }
  }
  const cess = (tax * 4n) / 100n;
  return { raw, tax, cess, total: tax + cess };
}

// ---------- comparison helpers ----------
let cases = 0, mismatches = 0;
const failures = [];
const TOL_PAISE = 1n; // one paisa of float slack; the page shows whole rupees

function paiseOf(x) { return BigInt(Math.round(x * 100)); }

function check(income, regime) {
  cases++;
  const want = oracleTax(income, regime);
  let got;
  try { got = page.regimeTax(income, regime); }
  catch (e) { mismatches++; failures.push(`${regime} ${income}: page threw ${e.message}`); return; }
  for (const k of ['raw', 'cess', 'total']) {
    const a = paiseOf(got[k]), b = want[k];
    const diff = a > b ? a - b : b - a;
    if (diff > TOL_PAISE) {
      mismatches++;
      failures.push(`${regime} ${income} ${k}: page ${a} paise, oracle ${b} paise`);
      return;
    }
  }
  const pageTax = paiseOf(got.total - got.cess);
  const diffTax = pageTax > want.tax ? pageTax - want.tax : want.tax - pageTax;
  if (diffTax > TOL_PAISE) {
    mismatches++;
    failures.push(`${regime} ${income} tax: page ${pageTax} paise, oracle ${want.tax} paise`);
  }
}

// ---------- 1. figures printed in the official documents ----------
const anchors = [
  // [income, regime, expected rupees before cess, source]
  [5000000, 'old', 1312500, 'S2 worked example: tax on 50,00,000 at normal rates'],
  [10000000, 'old', 2812500, 'S2 worked example: tax on 1,00,00,000 at normal rates'],
  [1600000, 'new', 120000, 'S1 worked table: 16 lakh, tax after rebate'],
  [800000, 'new', 0, 'S1 worked table: 8 lakh, tax after rebate nil'],
  [1200000, 'new', 0, 'S1 worked table: 12 lakh, tax after rebate nil'],
];
let anchorFails = 0;
for (const [income, regime, expected, source] of anchors) {
  const gotRupees = Number(oracleTax(income, regime).tax) / 100; // after rebate
  const ok = gotRupees === expected;
  if (!ok) anchorFails++;
  console.log(`${ok ? 'anchor ok  ' : 'ANCHOR FAIL'} ${regime} ${income} -> ${gotRupees} (document says ${expected}) [${source}]`);
}

// ---------- 2. slab edges, plus and minus one rupee ----------
const edges = [0, 1, 250000, 250001, 400000, 400001, 500000, 500001, 800000, 800001,
  1000000, 1000001, 1200000, 1200001, 1600000, 1600001, 2000000, 2000001,
  2400000, 2400001, 4999999];
for (const i of edges) { check(i, 'old'); check(i, 'new'); }

// ---------- 3. rupee-by-rupee walk across both rebate thresholds ----------
// A step function hides inside a coarse sample; this walks the bands where the
// page's marginal-relief branch switches on and off.
for (let i = 1200000 - 1200; i <= 1200000 + 1200; i++) check(i, 'new');
for (let i = 500000 - 600; i <= 500000 + 600; i++) check(i, 'old');
for (let i = 1270500; i <= 1270700; i++) check(i, 'new'); // where the cap stops binding
for (let i = 0; i <= 40000; i += 1) check(i, 'new');       // bottom of the nil band

// ---------- 4. full sweep, every rupee in both regimes ----------
for (let i = 0; i <= 2500000; i++) { check(i, 'old'); check(i, 'new'); }

// ---------- 5. rejection cases the page must refuse ----------
const rejections = [
  ['income just above 50 lakh', () => page.regimeTax(5000001, 'new')],
  ['income above 50 lakh', () => page.regimeTax(6000000, 'old')],
  ['negative income', () => page.regimeTax(-1, 'new')],
  ['not a number', () => page.regimeTax(NaN, 'new')],
  ['bad regime', () => page.regimeTax(1000000, 'ludicrous')],
  ['deductions above income', () => page.compareTax(100000, 200000, 0)],
  ['negative deductions', () => page.compareTax(1000000, -1, 0)],
];
let rejectFails = 0;
for (const [label, fn] of rejections) {
  let threw = false;
  try { fn(); } catch { threw = true; }
  if (!threw) rejectFails++;
  console.log(`${threw ? 'reject ok  ' : 'REJECT FAIL'} ${label}`);
}

// ---------- 5b. the boundary itself ----------
// Surcharge applies where total income EXCEEDS Rs 50,00,000 (Finance Act 2026, First Schedule
// Part I-B, Paragraph F), so exactly Rs 50,00,000 is computable. This page refused it until
// 12 December 2026, when the salary slip page - built the same night with the statute open - got
// the boundary right and the two pages disagreed by one character.
{
  const at = page.regimeTax(5000000, 'new');
  const boundaryFails = [];
  if (at.total !== 1123200) boundaryFails.push(`exactly 50,00,000 computed ${at.total}, expected 1123200`);
  const old = page.regimeTax(5000000, 'old');
  if (old.total !== 1365000) boundaryFails.push(`exactly 50,00,000 old regime computed ${old.total}, expected 1365000 (13,12,500 slab tax plus 4 per cent cess)`);
  let aboveRefused = false;
  try { page.regimeTax(5000001, 'new'); } catch { aboveRefused = true; }
  if (!aboveRefused) boundaryFails.push('one rupee above 50,00,000 was not refused');
  let grossAboveRefused = false;
  try { page.compareTax(5000001, 0, 0); } catch { grossAboveRefused = true; }
  if (!grossAboveRefused) boundaryFails.push('compareTax did not refuse gross above 50,00,000');
  for (const line of boundaryFails) { rejectFails++; console.log(`BOUNDARY FAIL ${line}`); }
  if (boundaryFails.length === 0) console.log('boundary ok   exactly Rs 50,00,000 computed in both regimes, one rupee above refused');
}

// ---------- 6. compareTax plumbing: taxable income subtraction ----------
let compareFails = 0;
for (const [gross, oldDed, newDed] of [[1500000, 200000, 0], [1300000, 250000, 75000],
  [2400000, 150000, 50000], [4999999, 0, 0], [900000, 900000, 900000]]) {
  const got = page.compareTax(gross, oldDed, newDed);
  if (got.oldIncome !== gross - oldDed || got.newIncome !== gross - newDed) {
    compareFails++;
    console.log(`COMPARE FAIL ${gross}/${oldDed}/${newDed}`);
  }
  check(gross - oldDed, 'old');
  check(gross - newDed, 'new');
}

// ---------- 7. statutory rounding, reported not failed ----------
// The page states rounding conventions are excluded, so this is a count of how
// often the nearest-ten convention would move the displayed figure, not a defect.
let roundingMoves = 0, roundingCases = 0;
for (let i = 0; i <= 2000000; i += 997) {
  const t = oracleTax(i, 'new');
  const nearestTen = ((t.total + 50n) / 100n) * 100n; // paise -> nearest 10 rupees
  roundingCases++;
  if (nearestTen !== t.total) roundingMoves++;
}

// ---------- report ----------
console.log('');
console.log(`page: ${PAGE}`);
console.log(`comparisons: ${cases}`);
console.log(`mismatches: ${mismatches}`);
if (mismatches) console.log(failures.slice(0, 20).join('\n'));
console.log(`document anchors: ${anchors.length - anchorFails}/${anchors.length}`);
console.log(`rejection cases: ${rejections.length - rejectFails}/${rejections.length}`);
console.log(`compareTax cases: ${compareFails === 0 ? 'all ok' : compareFails + ' failed'}`);
console.log(`nearest-ten rounding (declared excluded by the page) would move the displayed total in ${roundingMoves} of ${roundingCases} sampled incomes`);
const ok = mismatches === 0 && anchorFails === 0 && rejectFails === 0 && compareFails === 0;
console.log(ok ? 'RESULT: pass' : 'RESULT: FAIL');
process.exit(ok ? 0 : 1);
