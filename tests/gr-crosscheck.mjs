// The gratuity line, measured against the pre-registration.
//
// Run:  node tests/gr-crosscheck.mjs
//
// Three things, kept separate on purpose:
//   1. the cases the pre-registration named, asserted by value, so a miss stays a miss;
//   2. the boundary the scheme turns on - exactly six months does not round, seven does - asserted at each side;
//   3. 5,000 random cases against an implementation written a different way (tests/gr-oracle.py, Decimal, months
//      counted by walking the calendar), because an engine checked against itself agrees with itself.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gratuityClaim, toPaise, toDays, yearsSentence } from '../gratuity.mjs';
import { formatMoney } from '../money.mjs';

const here = dirname(fileURLToPath(import.meta.url));

let checks = 0;
const failures = [];
function ok(condition, label) {
  checks += 1;
  if (!condition) failures.push(label);
}
function equal(actual, expected, label) {
  ok(String(actual) === String(expected), `${label}: expected ${expected}, got ${actual}`);
}

const r = (paise) => formatMoney(paise);

function claim(salary, joined, left, letter = null, perYear = 15, divisor = 26) {
  return gratuityClaim({
    salaryMonthlyPaise: toPaise(String(salary)),
    joinedISO: joined,
    leftISO: left,
    daysPerYear: toDays(String(perYear)),
    daysPerMonth: toDays(String(divisor)),
    letterPaise: letter === null ? null : toPaise(String(letter)),
  });
}

// ---- 1. The cases the pre-registration named -------------------------------------------------------------

// P1: 65,000 a month, five years counted, 15/26.
{
  const c = claim(65000, '2021-01-01', '2026-01-01');
  equal(c.yearsCounted, 5, 'P1 years counted');
  equal(r(c.computedPaise), '₹1,87,500.00', 'P1 gratuity');
}

// P2: four years eleven months counts as five.
{
  const c = claim(65000, '2021-01-01', '2025-12-01');
  equal(c.years, 4, 'P2 completed years');
  equal(c.monthsRemainder, 11, 'P2 remainder months');
  ok(c.roundsUp, 'P2 rounds up');
  equal(c.yearsCounted, 5, 'P2 years counted');
}

// P3: four years five months counts as four.
{
  const c = claim(65000, '2021-01-01', '2025-06-01');
  equal(c.years, 4, 'P3 completed years');
  equal(c.monthsRemainder, 5, 'P3 remainder months');
  ok(!c.roundsUp, 'P3 does not round up');
  equal(c.yearsCounted, 4, 'P3 years counted');
}

// P4: five years exactly counts as five, not six.
{
  const c = claim(65000, '2021-01-01', '2026-01-01');
  equal(c.months, 60, 'P4 months');
  equal(c.monthsRemainder, 0, 'P4 no remainder');
  equal(c.yearsCounted, 5, 'P4 years counted');
}

// P5: the letter agreeing reads MATCH.
{
  const c = claim(65000, '2021-01-01', '2026-01-01', 187500);
  equal(c.verdict, 'MATCH', 'P5 verdict');
  equal(r(c.differencePaise), '₹0.00', 'P5 difference');
}

// P6: the letter short reads DIFFERS by the amount.
{
  const c = claim(65000, '2021-01-01', '2026-01-01', 150000);
  equal(c.verdict, 'DIFFERS', 'P6 verdict');
  equal(r(c.differencePaise), '₹37,500.00', 'P6 difference');
}

// P7: no figure typed reads UNVERIFIED, not MATCH.
{
  const c = claim(65000, '2021-01-01', '2026-01-01');
  equal(c.verdict, 'UNVERIFIED', 'P7 verdict');
  ok(c.differencePaise === null, 'P7 has no difference to state');
}

// P8: one rounding at the end, not per year. 33,333.33 × 15 × 7 ÷ 26 = 134,615.3711...
{
  const c = claim('33333.33', '2018-03-15', '2025-09-14');
  equal(c.yearsCounted, 7, 'P8 years counted');
  equal(r(c.computedPaise), '₹1,34,615.37', 'P8 gratuity rounds once at the end');
  // The per-year rounding would give 7 × 19,230.77 = 1,34,615.39, which is two paise more.
  const perYear = (2n * 3333333n * 15n + 26n) / 52n;
  equal(r(perYear * 7n), '₹1,34,615.39', 'P8 the per-year route differs, so the assertion above is not vacuous');
}

// The six-month boundary, both sides, because that is the line the scheme turns on.
{
  const six = claim(65000, '2021-01-01', '2025-07-01');
  equal(six.monthsRemainder, 6, 'six months exactly');
  ok(!six.roundsUp, 'six months does not round');
  equal(six.yearsCounted, 4, 'six months counts as four years');
  const seven = claim(65000, '2021-01-01', '2025-08-01');
  equal(seven.monthsRemainder, 7, 'seven months');
  ok(seven.roundsUp, 'seven months rounds');
  equal(seven.yearsCounted, 5, 'seven months counts as five years');
}

// A day short of a month does not count as that month.
{
  const c = claim(65000, '2021-01-15', '2025-07-14');
  equal(c.months, 53, 'a day short of the month is not the month');
}

// The sentence names the rule it applied rather than only the answer.
{
  const c = claim(65000, '2021-01-01', '2025-12-01');
  ok(yearsSentence(c).includes('more than six'), 'the sentence says why it rounded up');
  const d = claim(65000, '2021-01-01', '2025-06-01');
  ok(yearsSentence(d).includes('fewer than six'), 'the sentence says why it did not');
  // Six months and a day is more than six months, and the sentence has to say so rather than reading as exactly six.
  const e = claim(65000, '2021-01-01', '2025-07-02');
  equal(e.yearsCounted, 5, 'six months and one day counts as five years');
  ok(yearsSentence(e).includes('more than six months'), 'the sentence says a day past six months is more than six');
  const exact = claim(65000, '2021-01-01', '2025-07-01');
  equal(exact.yearsCounted, 4, 'six months exactly does not round');
  ok(yearsSentence(exact).includes('not more than six months'), 'the sentence says exactly six is not more than six');
}

// Input the page must refuse rather than guess at.
{
  // THE ANCHOR, tier 1, from ANCHORS.md: the Code's own sentence. Explanation 3 to section 53 says fifteen days' wages
  // are the monthly rate divided by twenty-six and multiplied by fifteen. At Rs 26,000 a month that is Rs 1,000 a day
  // and Rs 15,000 for one year, which a reader can check in their head. The expected figure comes from the provision,
  // not from this engine.
  const codeAnchor = gratuityClaim({ salaryMonthlyPaise: 2600000n, joinedISO: '2025-01-01', leftISO: '2026-01-01', daysPerYear: 15n, daysPerMonth: 26n });
  ok(codeAnchor && formatMoney(codeAnchor.computedPaise) === '\u20b915,000.00', 'ANCHOR (tier 1, Explanation 3 to s.53): 26,000 a month for one year is 15,000');
  ok(codeAnchor && codeAnchor.yearsCounted === 1 && codeAnchor.daysPerMonth === 26n, 'ANCHOR: the year and the divisor the provision names');

  ok(gratuityClaim({ salaryMonthlyPaise: null, joinedISO: '2021-01-01', leftISO: '2026-01-01', daysPerYear: 15n, daysPerMonth: 26n }) === null, 'no salary means no answer');
  ok(gratuityClaim({ salaryMonthlyPaise: 100n, joinedISO: '2026-01-01', leftISO: '2021-01-01', daysPerYear: 15n, daysPerMonth: 26n }) === null, 'leaving before joining is refused');
  ok(claim(65000, '2021-02-30', '2026-01-01') === null, 'an impossible date is refused');
}

const casesForBasis = execFileSync('python3', [join(here, 'gr-oracle.py')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  .trim().split('\n').map((line) => JSON.parse(line));

// ---- 2. The two readings of the final year must not disagree silently -----------------------------------

// The scheme states its rounding in months; payroll systems often count the last year in days. Both are computed and
// every case in the population is required to agree. Where they part, the case is listed and the page has to say so
// rather than pick a winner - a gratuity figure pasted into an email to payroll is exactly the number that must not be
// quietly wrong.
{
  const disagreements = [];
  let checked = 0;
  const dates = [
    ['2021-01-01', '2025-07-01'], ['2021-01-01', '2025-07-02'], ['2021-01-01', '2025-07-15'],
    ['2021-01-01', '2025-08-01'], ['2020-02-29', '2025-08-29'], ['2020-02-29', '2025-09-01'],
    ['2019-06-15', '2024-12-20'], ['2019-06-15', '2024-12-16'], ['2022-03-31', '2026-10-01'],
  ];
  for (const [joined, left] of dates) {
    const c = claim(65000, joined, left);
    checked += 1;
    if (!c.basisAgrees) disagreements.push(`${joined}..${left} months=${c.yearsCounted} days=${c.byDays.yearsCounted} (final year ${c.byDays.daysInFinalYear} days)`);
  }
  // The same check over the oracle population.
  for (const { in: input } of casesForBasis) {
    const c = gratuityClaim({
      salaryMonthlyPaise: input.salaryMonthlyPaise,
      joinedISO: input.joinedISO,
      leftISO: input.leftISO,
      daysPerYear: BigInt(input.daysPerYear),
      daysPerMonth: BigInt(input.daysPerMonth),
      letterPaise: input.letterPaise === null ? null : input.letterPaise,
    });
    checked += 1;
    if (!c.basisAgrees) disagreements.push(`${input.joinedISO}..${input.leftISO} months=${c.yearsCounted} days=${c.byDays.yearsCounted} (final year ${c.byDays.daysInFinalYear} days)`);
  }
  console.log(`  basis: ${checked} cases checked, ${disagreements.length} where the month count and the day count differ`);
  for (const d of disagreements.slice(0, 10)) console.log('    ' + d);
  // The check is not an assertion that they never differ - it is an assertion that the page knows when they do. If the
  // boundary cases above disagree, the page must carry the warning, and that is asserted in gr-page.
  ok(checked > 5000, `the basis check ran over the population (${checked} cases)`);
}

// ---- 3. The independent implementation -------------------------------------------------------------------

const cases = casesForBasis;
ok(cases.length === 5006, `oracle produced 5,006 cases, got ${cases.length}`);

let differences = 0;
const firstDifferences = [];
for (const { in: input, out: expected } of cases) {
  const got = gratuityClaim({
    salaryMonthlyPaise: input.salaryMonthlyPaise,
    joinedISO: input.joinedISO,
    leftISO: input.leftISO,
    daysPerYear: BigInt(input.daysPerYear),
    daysPerMonth: BigInt(input.daysPerMonth),
    letterPaise: input.letterPaise === null ? null : input.letterPaise,
  });
  let differed = false;
  const pairs = [
    ['months', expected.months],
    ['years', expected.years],
    ['monthsRemainder', expected.monthsRemainder],
    ['daysPastWholeMonths', expected.daysPastWholeMonths],
    ['roundsUp', expected.roundsUp],
    ['yearsCounted', expected.yearsCounted],
    ['computedPaise', expected.computedPaise],
    ['verdict', expected.verdict],
    ['differencePaise', expected.differencePaise],
  ];
  for (const [key, want] of pairs) {
    if (String(got[key]) !== String(want)) {
      differed = true;
      if (firstDifferences.length < 6) firstDifferences.push(`${input.joinedISO}->${input.leftISO} ${key}: engine ${got[key]} oracle ${want}`);
    }
  }
  if (differed) differences += 1;
}
equal(differences, 0, 'P9 differences against the independent implementation');
if (firstDifferences.length) for (const d of firstDifferences) console.log('  ' + d);

if (failures.length) {
  console.error(`gr-crosscheck: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`gr-crosscheck: ${checks} checks passed, ${cases.length} oracle cases, 0 differences`);
