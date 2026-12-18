// Leave without pay on a payslip, measured against the pre-registration.
//
// Run:  node tests/lop-crosscheck.mjs
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { leaveWithoutPay, toPaise, toDays, toDayCount, daysText } from '../lop.mjs';
import { formatMoney } from '../money.mjs';

const here = dirname(fileURLToPath(import.meta.url));
let checks = 0;
const failures = [];
function ok(condition, label) { checks += 1; if (!condition) failures.push(label); }
function equal(actual, expected, label) { ok(String(actual) === String(expected), `${label}: expected ${expected}, got ${actual}`); }
const r = (paise) => formatMoney(paise);

function lop(days, salary, divisor, payslip = null) {
  return leaveWithoutPay({
    salaryMonthlyPaise: toPaise(String(salary)),
    lopTenths: toDayCount(String(days)),
    divisorDays: toDays(String(divisor)),
    payslipPaise: payslip === null ? null : toPaise(String(payslip)),
  });
}

// P1, P2, P3
{
  const c = lop(3, 60000, 30);
  equal(r(c.deductionPaise), '₹6,000.00', 'P1 deduction');
  equal(r(c.payAfterPaise), '₹54,000.00', 'P3 pay after the deduction');
  equal(r(lop(3, 60000, 31).deductionPaise), '₹5,806.45', 'P2 the 31-day divisor');
}
// P4, P5, P6
{
  equal(lop(3, 60000, 30, 6000).verdict, 'MATCH', 'P4 match');
  const d = lop(3, 60000, 30, 5500);
  equal(d.verdict, 'DIFFERS', 'P5 differs');
  equal(r(d.differencePaise), '₹500.00', 'P5 difference');
  equal(lop(3, 60000, 30).verdict, 'UNVERIFIED', 'P6 unverified');
}
// P7, P8, P9
{
  const z = lop(0, 60000, 30);
  equal(r(z.deductionPaise), '₹0.00', 'P7 zero days deducts nothing');
  equal(r(z.payAfterPaise), '₹60,000.00', 'P7 the pay is unchanged');
  const h = lop(0.5, 60000, 30);
  equal(daysText(h.lopTenths), '0.5', 'P8 a half day is carried');
  equal(r(h.deductionPaise), '₹1,000.00', 'P8 a half day is priced');
  equal(r(lop(1, '41666.67', 26).deductionPaise), '₹1,602.56', 'P9 one rounding at the end');
}
// The page must refuse input that cannot be a payslip rather than price it.
{
  ok(lop(40, 60000, 30) === null, 'more days without pay than the month holds is refused');
  ok(lop(3, 60000, 0) === null, 'a zero divisor is refused');
  ok(leaveWithoutPay({ salaryMonthlyPaise: null, lopTenths: 30n, divisorDays: 30n }) === null, 'no salary means no answer');
}
// The deduction can never exceed the salary.
{
  const c = lop(30, 60000, 30);
  ok(c.deductionPaise <= c.salaryMonthlyPaise, 'a full month without pay cannot deduct more than the month');
  ok(c.payAfterPaise >= 0n, 'pay after the deduction never goes negative');
}

// The independent implementation.
const cases = execFileSync('python3', [join(here, 'lop-oracle.py')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  .trim().split('\n').map((line) => JSON.parse(line));
ok(cases.length === 5007, `oracle produced 5,007 cases, got ${cases.length}`);
let differences = 0;
const firstDifferences = [];
for (const { in: input, out: expected } of cases) {
  const got = leaveWithoutPay({
    salaryMonthlyPaise: input.salaryMonthlyPaise,
    lopTenths: BigInt(input.lopTenths),
    divisorDays: BigInt(input.divisorDays),
    payslipPaise: input.payslipPaise === null ? null : input.payslipPaise,
  });
  let differed = false;
  for (const [key, want] of [
    ['deductionPaise', expected.deductionPaise],
    ['payAfterPaise', expected.payAfterPaise],
    ['verdict', expected.verdict],
    ['differencePaise', expected.differencePaise],
  ]) {
    if (String(got[key]) !== String(want)) {
      differed = true;
      if (firstDifferences.length < 6) firstDifferences.push(`${input.lopTenths}/${input.divisorDays} ${key}: engine ${got[key]} oracle ${want}`);
    }
  }
  if (differed) differences += 1;
}
equal(differences, 0, 'P10 differences against the independent implementation');
if (firstDifferences.length) for (const d of firstDifferences) console.log('  ' + d);

if (failures.length) {
  console.error(`lop-crosscheck: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`lop-crosscheck: ${checks} checks passed, ${cases.length} oracle cases, 0 differences`);
