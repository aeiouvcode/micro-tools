// Notice pay owed, measured against the pre-registration.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { noticePayout, toPaise, toDays, toDayCount, daysText, directionSentence } from '../notice-payout.mjs';
import { formatMoney } from '../money.mjs';

const here = dirname(fileURLToPath(import.meta.url));
let checks = 0;
const failures = [];
function ok(c, l) { checks += 1; if (!c) failures.push(l); }
function equal(a, e, l) { ok(String(a) === String(e), `${l}: expected ${e}, got ${a}`); }
const r = (p) => formatMoney(p);
function npo(notice, served, salary, divisor, letter = null) {
  return noticePayout({
    salaryMonthlyPaise: toPaise(String(salary)),
    noticeDays: toDays(String(notice)),
    servedTenths: toDayCount(String(served)),
    divisorDays: toDays(String(divisor)),
    letterPaise: letter === null ? null : toPaise(String(letter)),
  });
}

{
  const c = npo(60, 30, 60000, 30);
  equal(r(c.payoutPaise), '₹60,000.00', 'P1 payout');
  equal(c.direction, 'OWED', 'P1 direction');
  ok(directionSentence(c).includes('owed to you'), 'P1 the direction is a word');
  equal(r(npo(60, 30, 60000, 26).payoutPaise), '₹69,230.77', 'P2 the 26-day divisor');
}
{
  const z = npo(60, 60, 60000, 30);
  equal(r(z.payoutPaise), '₹0.00', 'P3 nothing due when served in full');
  equal(z.direction, 'NOTHING', 'P3 direction');
  const x = npo(60, 75, 60000, 30);
  equal(r(x.payoutPaise), '₹0.00', 'P4 no pay when more was served');
  equal(daysText(x.excessTenths), '15', 'P4 excess stated');
  ok(directionSentence(x).includes('does not price them'), 'P4 refuses to price the excess');
}
{
  equal(npo(60, 30, 60000, 30, 60000).verdict, 'MATCH', 'P5 match');
  const d = npo(60, 30, 60000, 30, 55000);
  equal(d.verdict, 'DIFFERS', 'P6 differs');
  equal(r(d.differencePaise), '₹5,000.00', 'P6 difference');
  equal(npo(60, 30, 60000, 30).verdict, 'UNVERIFIED', 'P7 unverified');
  equal(r(npo(60, 30.5, 60000, 30).payoutPaise), '₹59,000.00', 'P8 a half day served reduces the days owed');
}
{
  ok(noticePayout({ salaryMonthlyPaise: null, noticeDays: 60n, servedTenths: 300n, divisorDays: 30n }) === null, 'no salary means no answer');
  ok(npo(60, 30, 60000, 0) === null, 'a zero divisor is refused');
  const c = npo(60, 30, 60000, 30);
  ok(c.payoutPaise >= 0n, 'the payout is never negative');
}

const cases = execFileSync('python3', [join(here, 'npo-oracle.py')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  .trim().split('\n').map((line) => JSON.parse(line));
ok(cases.length === 5007, `oracle produced 5,007 cases, got ${cases.length}`);
let differences = 0;
const first = [];
for (const { in: i, out: e } of cases) {
  const got = noticePayout({
    salaryMonthlyPaise: i.salaryMonthlyPaise,
    noticeDays: BigInt(i.noticeDays),
    servedTenths: BigInt(i.servedTenths),
    divisorDays: BigInt(i.divisorDays),
    letterPaise: i.letterPaise === null ? null : i.letterPaise,
  });
  let differed = false;
  for (const [k, w] of [['owedTenths', e.owedTenths], ['excessTenths', e.excessTenths], ['payoutPaise', e.payoutPaise], ['direction', e.direction], ['verdict', e.verdict], ['differencePaise', e.differencePaise]]) {
    if (String(got[k]) !== String(w)) { differed = true; if (first.length < 6) first.push(`${i.noticeDays}/${i.servedTenths}/${i.divisorDays} ${k}: engine ${got[k]} oracle ${w}`); }
  }
  if (differed) differences += 1;
}
equal(differences, 0, 'P9 differences against the independent implementation');
for (const d of first) console.log('  ' + d);

if (failures.length) {
  console.error(`npo-crosscheck: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`npo-crosscheck: ${checks} checks passed, ${cases.length} oracle cases, 0 differences`);
