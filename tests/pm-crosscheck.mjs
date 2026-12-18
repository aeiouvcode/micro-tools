// Part-month pay, measured against the pre-registration.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { partMonthPay, toPaise, toDays } from '../part-month.mjs';
import { formatMoney } from '../money.mjs';

const here = dirname(fileURLToPath(import.meta.url));
let checks = 0;
const failures = [];
function ok(c, l) { checks += 1; if (!c) failures.push(l); }
function equal(a, e, l) { ok(String(a) === String(e), `${l}: expected ${e}, got ${a}`); }
const r = (p) => formatMoney(p);
function pm(days, salary, month, divisor, payslip = null) {
  return partMonthPay({
    salaryMonthlyPaise: toPaise(String(salary)),
    daysPaid: toDays(String(days)),
    monthDays: toDays(String(month)),
    divisorDays: toDays(String(divisor)),
    payslipPaise: payslip === null ? null : toPaise(String(payslip)),
  });
}

{
  const c = pm(18, 60000, 30, 30);
  equal(r(c.payPaise), '₹36,000.00', 'P1 part-month pay');
  ok(c.readingsAgree, 'P1 the two readings agree on a 30-day month at a 30-day divisor');
}
{
  const c = pm(18, 60000, 31, 30);
  equal(r(c.payPaise), '₹36,000.00', 'P2 the payslip reading on a 31-day month');
  equal(r(c.calendarPaise), '₹34,838.71', 'P2 the calendar reading differs and is shown');
  ok(!c.readingsAgree, 'P2 the two readings do not agree');
  equal(r(pm(18, 60000, 31, 31).payPaise), '₹34,838.71', 'P3 the calendar divisor');
}
{
  equal(pm(18, 60000, 30, 30, 36000).verdict, 'MATCH', 'P4 match');
  const d = pm(18, 60000, 30, 30, 35000);
  equal(d.verdict, 'DIFFERS', 'P5 differs');
  equal(r(d.differencePaise), '₹1,000.00', 'P5 difference');
  equal(pm(18, 60000, 30, 30).verdict, 'UNVERIFIED', 'P6 unverified');
  equal(r(pm(0, 60000, 30, 30).payPaise), '₹0.00', 'P7 no days pays nothing');
  equal(r(pm(7, '41666.67', 30, 26).payPaise), '₹11,217.95', 'P9 one rounding at the end');
}
{
  ok(pm(35, 60000, 30, 30) === null, 'P8 more days paid than the month holds is refused');
  ok(pm(18, 60000, 30, 0) === null, 'a zero divisor is refused');
  ok(partMonthPay({ salaryMonthlyPaise: null, daysPaid: 18n, monthDays: 30n, divisorDays: 30n }) === null, 'no salary means no answer');
  // The distinction the notice-pay defect taught: an absent answer must fail as loudly as a wrong one.
  ok(pm(18, 60000, 30, 30) !== null, 'a valid case returns an answer rather than null');
}
{
  // The payslip matching the calendar reading rather than the payslip reading is a finding, not a match.
  const c = pm(18, 60000, 31, 30, 34838.71);
  equal(c.verdict, 'DIFFERS', 'a payslip matching the calendar reading differs from the payslip reading');
  ok(c.calendarMatchesPayslip === true, 'and the page can say which reading the payslip matched');
}

const cases = execFileSync('python3', [join(here, 'pm-oracle.py')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  .trim().split('\n').map((line) => JSON.parse(line));
ok(cases.length === 5007, `oracle produced 5,007 cases, got ${cases.length}`);
let differences = 0;
const first = [];
for (const { in: i, out: e } of cases) {
  const got = partMonthPay({
    salaryMonthlyPaise: i.salaryMonthlyPaise,
    daysPaid: BigInt(i.daysPaid),
    monthDays: BigInt(i.monthDays),
    divisorDays: BigInt(i.divisorDays),
    payslipPaise: i.payslipPaise === null ? null : i.payslipPaise,
  });
  let differed = false;
  for (const [k, w] of [['payPaise', e.payPaise], ['calendarPaise', e.calendarPaise], ['readingsAgree', e.readingsAgree], ['verdict', e.verdict], ['differencePaise', e.differencePaise], ['calendarMatchesPayslip', e.calendarMatchesPayslip]]) {
    if (String(got[k]) !== String(w)) { differed = true; if (first.length < 6) first.push(`${i.daysPaid}/${i.monthDays}/${i.divisorDays} ${k}: engine ${got[k]} oracle ${w}`); }
  }
  if (differed) differences += 1;
}
equal(differences, 0, 'P10 differences against the independent implementation');
for (const d of first) console.log('  ' + d);

if (failures.length) {
  console.error(`pm-crosscheck: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`pm-crosscheck: ${checks} checks passed, ${cases.length} oracle cases, 0 differences`);
