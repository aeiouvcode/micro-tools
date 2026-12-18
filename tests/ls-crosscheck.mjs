// The page's engine against an independent exact-Fraction oracle, on 5,000 loans.
//
// Run:  python3 tests/ls-oracle.py && node tests/ls-crosscheck.mjs
//
// The oracle is written from the definitions rather than ported, and this compares every year boundary,
// the closing balance, the final payment and the total interest. A tolerance of one paisa is the
// floating-point rounding of the engine; anything larger is a difference in definition and is reported
// as one.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scheduleFromEmi, yearOf } from '../loan-schedule.mjs';

// The oracle is run here rather than expected to be lying in /tmp from an earlier command. The documented
// invocation was "python3 tests/ls-oracle.py && node tests/ls-crosscheck.mjs", and the runner does not do the
// first half: on a fresh sandbox this suite failed with ENOENT on /tmp/ls-oracle.json while a run in a sandbox
// that had once been used passed, which is a green that depends on a leftover file rather than on the tree.
// Every other crosscheck in this directory already runs its own oracle, and this one now does too.
const here = dirname(fileURLToPath(import.meta.url));
execFileSync('python3', [join(here, 'ls-oracle.py')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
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


// THE ANCHOR, tier 3, from ANCHORS.md: ICICI Bank's published worked example on its reducing-balance page, fetched
// 16 December 2026. Loan Rs 50,00,000 at 8 per cent over 20 years, EMI Rs 41,822, first month interest Rs 33,333,
// second month interest Rs 33,276. The expected figures are the bank's, not this engine's. Their stated second-month
// balance of Rs 49,58,178 is wrong - it takes the whole EMI off the balance rather than the principal part - and their
// own second-month interest of Rs 33,276 is the figure that balance cannot produce. That inconsistency is why an anchor
// is checked rather than trusted, and it is recorded here rather than quietly corrected in their favour.
{
  const anchored = scheduleFromEmi(5000000, 8, 240, 41822);
  const first = anchored.rows[0];
  const second = anchored.rows[1];
  const near = (actual, expected, tolerance) => Math.abs(actual - expected) <= tolerance;
  if (!near(first.interest, 33333, 1)) problems.push(`ANCHOR: first month interest ${first.interest.toFixed(2)}, the bank prints 33,333`);
  if (!near(first.principal, 8488, 1)) problems.push(`ANCHOR: first month principal ${first.principal.toFixed(2)}, the bank prints 8,488`);
  if (!near(second.interest, 33276, 1)) problems.push(`ANCHOR: second month interest ${second.interest.toFixed(2)}, the bank prints 33,276`);
  if (!near(second.opening, 4991511, 2)) problems.push(`ANCHOR: the balance their interest implies is ${second.opening.toFixed(2)}, not 49,91,511`);
  if (near(second.opening, 4958178, 2)) problems.push('ANCHOR: the engine reproduced the bank balance that is inconsistent with their own interest');
  if (!near(4958178 * 8 / 1200, 33054, 1)) problems.push('ANCHOR: the arithmetic on their stated balance does not come to about 33,055 as expected');
  console.log(`ls-anchor: ICICI example reproduced - first month ${first.interest.toFixed(2)} interest, ${first.principal.toFixed(2)} principal; second month ${second.interest.toFixed(2)} interest on a balance of ${second.opening.toFixed(2)}. Their stated balance 49,58,178 would give ${(4958178 * 8 / 1200).toFixed(2)}.`);
}

for (const problem of problems.slice(0, 10)) console.log(`DIFFERS ${problem}`);
console.log(problems.length === 0
  ? `ls-crosscheck: ${cases.length} loans, ${checked} year boundaries, every figure equal to the exact-Fraction oracle within a paisa`
  : `ls-crosscheck: ${problems.length} difference(s) over ${cases.length} loans`);
process.exit(problems.length === 0 ? 0 : 1);
