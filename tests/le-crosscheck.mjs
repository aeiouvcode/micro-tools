// Leave encashment, measured against the pre-registration.
//
// Run:  node tests/le-crosscheck.mjs
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { leaveEncashment, toPaise, toDays, toDayCount, daysText } from '../leave-encashment.mjs';
import { formatMoney } from '../money.mjs';

const here = dirname(fileURLToPath(import.meta.url));
let checks = 0;
const failures = [];
function ok(condition, label) { checks += 1; if (!condition) failures.push(label); }
function equal(actual, expected, label) { ok(String(actual) === String(expected), `${label}: expected ${expected}, got ${actual}`); }
const r = (paise) => formatMoney(paise);

function le(balance, encashed, salary, divisor, cap = null, letter = null) {
  return leaveEncashment({
    balanceTenths: toDayCount(String(balance)),
    encashedTenths: toDayCount(String(encashed)),
    salaryMonthlyPaise: toPaise(String(salary)),
    divisorDays: toDays(String(divisor)),
    capTenths: cap === null ? null : toDayCount(String(cap)),
    letterPaise: letter === null ? null : toPaise(String(letter)),
  });
}

// P1, P2: the divisor changes the figure.
{
  equal(r(le(20, 20, 50000, 30).encashmentPaise), '₹33,333.33', 'P1 encashment');
  equal(r(le(20, 20, 50000, 26).encashmentPaise), '₹38,461.54', 'P2 encashment at divisor 26');
}
// P3: a cap of 15 on a balance of 30.
{
  const c = le(30, 15, 50000, 30, 15);
  equal(daysText(c.encashableTenths), '15', 'P3 days encashable is the cap');
  equal(daysText(c.beyondCapTenths), '15', 'P3 days beyond the cap are stated');
  equal(r(c.encashmentPaise), '₹25,000.00', 'P3 encashment is on the allowed days');
  ok(c.capped, 'P3 says it was capped');
}
// P4: nothing held, nothing paid.
{
  const c = le(0, 0, 50000, 30);
  equal(r(c.encashmentPaise), '₹0.00', 'P4 zero balance encashes nothing');
}
// P5, P6, P7.
{
  equal(le(20, 20, 50000, 30, null, 33333.33).verdict, 'MATCH', 'P5 match');
  const d = le(20, 20, 50000, 30, null, 30000);
  equal(d.verdict, 'DIFFERS', 'P6 differs');
  equal(r(d.differencePaise), '₹3,333.33', 'P6 difference');
  equal(le(20, 20, 50000, 30).verdict, 'UNVERIFIED', 'P7 unverified');
}
// P8: one rounding at the end. 41,666.67 × 7 ÷ 30 = 9,722.223...
{
  const c = le(7, 7, '41666.67', 30);
  equal(r(c.encashmentPaise), '₹9,722.22', 'P8 rounds once at the end');
}
// Half days are real leave, and are carried as tenths rather than rounded away.
{
  const c = le(12.5, 12.5, 50000, 30);
  equal(daysText(c.encashableTenths), '12.5', 'a half day is encashable');
  equal(r(c.encashmentPaise), '₹20,833.33', 'a half day is priced, not dropped');
}
// A letter naming more days than the policy allows is stated as a difference in days, separately from the money.
{
  const c = le(30, 30, 50000, 30, 15);
  equal(daysText(c.daysOverAllowedTenths), '15', 'the letter names 15 days more than the policy allows');
  equal(r(c.encashmentPaise), '₹25,000.00', 'the figure stays on the allowed days');
}
// Input the page must refuse rather than guess at.
{
  ok(leaveEncashment({ balanceTenths: null, encashedTenths: 200n, salaryMonthlyPaise: 5000000n, divisorDays: 30n }) === null, 'no balance means no answer');
  ok(leaveEncashment({ balanceTenths: 200n, encashedTenths: 200n, salaryMonthlyPaise: 5000000n, divisorDays: 0n }) === null, 'a zero divisor is refused');
}

// The independent implementation.
const cases = execFileSync('python3', [join(here, 'le-oracle.py')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  .trim().split('\n').map((line) => JSON.parse(line));
ok(cases.length === 5007, `oracle produced 5,007 cases, got ${cases.length}`);

let differences = 0;
const firstDifferences = [];
for (const { in: input, out: expected } of cases) {
  const got = leaveEncashment({
    balanceTenths: BigInt(input.balanceTenths),
    encashedTenths: BigInt(input.encashedTenths),
    salaryMonthlyPaise: input.salaryMonthlyPaise,
    divisorDays: BigInt(input.divisorDays),
    capTenths: input.capTenths === null ? null : BigInt(input.capTenths),
    letterPaise: input.letterPaise === null ? null : input.letterPaise,
  });
  let differed = false;
  for (const [key, want] of [
    ['encashableTenths', expected.encashableTenths],
    ['beyondCapTenths', expected.beyondCapTenths],
    ['daysOverAllowedTenths', expected.daysOverAllowedTenths],
    ['daysUnderAllowedTenths', expected.daysUnderAllowedTenths],
    ['encashmentPaise', expected.encashmentPaise],
    ['verdict', expected.verdict],
    ['differencePaise', expected.differencePaise],
  ]) {
    if (String(got[key]) !== String(want)) {
      differed = true;
      if (firstDifferences.length < 6) firstDifferences.push(`${input.balanceTenths}/${input.encashedTenths}/${input.divisorDays} ${key}: engine ${got[key]} oracle ${want}`);
    }
  }
  if (differed) differences += 1;
}
equal(differences, 0, 'P9 differences against the independent implementation');
if (firstDifferences.length) for (const d of firstDifferences) console.log('  ' + d);

if (failures.length) {
  console.error(`le-crosscheck: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`le-crosscheck: ${checks} checks passed, ${cases.length} oracle cases, 0 differences`);
