// The page's engine against an independent exact-Fraction oracle, on 5,000 loans.
//
// Run:  python3 tests/ls-oracle.py && node tests/ls-crosscheck.mjs
//
// The oracle is written from the definitions rather than ported, and this compares every year boundary,
// the closing balance, the final payment and the total interest. A tolerance of one paisa is the
// floating-point rounding of the engine; anything larger is a difference in definition and is reported
// as one.
import { readFileSync } from 'node:fs';
import { scheduleFromEmi, yearOf } from '../loan-schedule.mjs';

const cases = JSON.parse(readFileSync('/tmp/ls-oracle.json', 'utf8'));
const TOL = 0.005;
let checked = 0;
const problems = [];

for (const c of cases) {
  const schedule = scheduleFromEmi(c.principal, c.annual, c.months, c.emi);
  for (const [year, want] of Object.entries(c.years)) {
    const got = yearOf(schedule, Number(year), c.months).interest;
    checked += 1;
    if (Math.abs(got - want) > TOL) {
      problems.push(`loan ${c.principal} @ ${c.annual}% ${c.months}m emi ${c.emi}: year ${year} engine ${got.toFixed(4)} oracle ${want.toFixed(4)}`);
    }
  }
  if (Math.abs(schedule.closing - c.closing) > TOL) problems.push(`closing: engine ${schedule.closing} oracle ${c.closing}`);
  if (Math.abs(schedule.finalPayment - c.finalPayment) > TOL) problems.push(`final payment: engine ${schedule.finalPayment} oracle ${c.finalPayment}`);
  const total = schedule.rows.reduce((sum, row) => sum + row.interest, 0);
  if (Math.abs(total - c.totalInterest) > TOL) problems.push(`total interest: engine ${total} oracle ${c.totalInterest}`);
}

for (const problem of problems.slice(0, 10)) console.log(`DIFFERS ${problem}`);
console.log(problems.length === 0
  ? `ls-crosscheck: ${cases.length} loans, ${checked} year boundaries, every figure equal to the exact-Fraction oracle within a paisa`
  : `ls-crosscheck: ${problems.length} difference(s) over ${cases.length} loans`);
process.exit(problems.length === 0 ? 0 : 1);
