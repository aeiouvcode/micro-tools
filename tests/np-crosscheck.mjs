// The notice period recovery, measured against the pre-registration.
//
// Run:  node tests/np-crosscheck.mjs
//
// The named cases by value; then the three things this tool turns on - the direction, the cap, and the divisor - each
// asserted on both sides of its boundary; then 5,000 random cases against an implementation written a different way.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { noticeRecovery, toPaise, toDays, directionSentence } from '../notice-period.mjs';
import { formatMoney } from '../money.mjs';

const here = dirname(fileURLToPath(import.meta.url));

let checks = 0;
const failures = [];
function ok(condition, label) { checks += 1; if (!condition) failures.push(label); }
function equal(actual, expected, label) { ok(String(actual) === String(expected), `${label}: expected ${expected}, got ${actual}`); }
const r = (paise) => formatMoney(paise);

function rec(salary, notice, served, divisor, letter = null) {
  return noticeRecovery({
    salaryMonthlyPaise: toPaise(String(salary)),
    noticeDays: toDays(String(notice)),
    servedDays: toDays(String(served)),
    divisorDays: toDays(String(divisor)),
    letterPaise: letter === null ? null : toPaise(String(letter)),
  });
}

// P1
{
  const c = rec(60000, 60, 30, 30);
  equal(r(c.recoveryPaise), '₹60,000.00', 'P1 recovery');
  equal(c.direction, 'RECOVER', 'P1 direction');
  ok(directionSentence(c).includes('recovered from you'), 'P1 says the direction in words');
}
// P2
{
  const c = rec(60000, 60, 60, 30);
  equal(r(c.recoveryPaise), '₹0.00', 'P2 recovery is zero');
  equal(c.direction, 'NOTHING', 'P2 direction is nothing, not a zero recovery');
  ok(directionSentence(c).includes('nothing to recover'), 'P2 says there is nothing to recover');
}
// P3
{
  const c = rec(60000, 60, 75, 30);
  equal(r(c.recoveryPaise), '₹0.00', 'P3 no recovery');
  equal(c.excessDays, 15, 'P3 excess days');
  equal(c.direction, 'EXCESS', 'P3 direction is excess');
  ok(directionSentence(c).includes('does not work out what the employer owes'), 'P3 refuses the excess figure rather than showing a negative');
  ok(c.recoveryPaise >= 0n, 'P3 no negative recovery is ever produced');
}
// P4
{
  const c = rec(60000, 60, 30, 26);
  equal(r(c.recoveryPaise), '₹69,230.77', 'P4 recovery at divisor 26');
  equal(String(c.divisorDays), '26', 'P4 the divisor is carried for the statement');
}
// P5, P6, P7
{
  equal(rec(60000, 60, 30, 30, 60000).verdict, 'MATCH', 'P5 match');
  const d = rec(60000, 60, 30, 30, 50000);
  equal(d.verdict, 'DIFFERS', 'P6 differs');
  equal(r(d.differencePaise), '₹10,000.00', 'P6 difference');
  equal(rec(60000, 60, 30, 30).verdict, 'UNVERIFIED', 'P7 unverified');
}
// P8: the cap
{
  const c = rec(60000, 60, 0, 30);
  equal(r(c.recoveryPaise), '₹1,20,000.00', 'P8 a full notice period is recovered when none was served');
  equal(c.daysRecovered, 60, 'P8 days recovered at most the notice period');
  const short = rec(60000, 60, -0 + 0, 30);
  ok(short.recoveryPaise <= (toPaise('60000') * 60n + 15n) / 30n, 'P8 never more than the notice period value');
}
// Input the page must refuse rather than guess at.
{
  ok(noticeRecovery({ salaryMonthlyPaise: null, noticeDays: 60, servedDays: 30, divisorDays: 30 }) === null, 'no salary means no answer');
  ok(noticeRecovery({ salaryMonthlyPaise: 6000000n, noticeDays: 60, servedDays: 30, divisorDays: 0n }) === null, 'a zero divisor is refused');
  ok(rec(60000, 0, 0, 30).direction === 'NOTHING', 'a contract with no notice period recovers nothing');
}

// The independent implementation.
const cases = execFileSync('python3', [join(here, 'np-oracle.py')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  .trim().split('\n').map((line) => JSON.parse(line));
ok(cases.length === 5007, `oracle produced 5,007 cases, got ${cases.length}`);

let differences = 0;
const firstDifferences = [];
for (const { in: input, out: expected } of cases) {
  const got = noticeRecovery({
    salaryMonthlyPaise: input.salaryMonthlyPaise,
    noticeDays: BigInt(input.noticeDays),
    servedDays: BigInt(input.servedDays),
    divisorDays: BigInt(input.divisorDays),
    letterPaise: input.letterPaise === null ? null : input.letterPaise,
  });
  let differed = false;
  for (const [key, want] of [
    ['shortfallDays', expected.shortfallDays],
    ['excessDays', expected.excessDays],
    ['daysRecovered', expected.daysRecovered],
    ['recoveryPaise', expected.recoveryPaise],
    ['direction', expected.direction],
    ['verdict', expected.verdict],
    ['differencePaise', expected.differencePaise],
  ]) {
    if (String(got[key]) !== String(want)) {
      differed = true;
      if (firstDifferences.length < 6) firstDifferences.push(`${input.noticeDays}/${input.servedDays}/${input.divisorDays} ${key}: engine ${got[key]} oracle ${want}`);
    }
  }
  if (differed) differences += 1;
}
equal(differences, 0, 'P9 differences against the independent implementation');
if (firstDifferences.length) for (const d of firstDifferences) console.log('  ' + d);

if (failures.length) {
  console.error(`np-crosscheck: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`np-crosscheck: ${checks} checks passed, ${cases.length} oracle cases, 0 differences`);
