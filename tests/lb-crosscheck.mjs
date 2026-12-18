// Leave balance reconciliation, measured against the pre-registration.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { leaveBalance, toDayTenths, daysText } from '../leave-balance.mjs';

const here = dirname(fileURLToPath(import.meta.url));
let checks = 0;
const failures = [];
function ok(c, l) { checks += 1; if (!c) failures.push(l); }
function equal(a, e, l) { ok(String(a) === String(e), `${l}: expected ${e}, got ${a}`); }
const t = (v) => toDayTenths(String(v));
function lb(opening, credited, taken, closing) {
  return leaveBalance({ openingTenths: t(opening), creditedTenths: t(credited), takenTenths: t(taken), closingTenths: t(closing) });
}

// P1
{
  const c = lb(12, 1.5, 4, 9.5);
  ok(c.reconciles, 'P1 reconciles');
  equal(daysText(c.impliedClosingTenths), '9.5', 'P1 implied closing');
  equal(daysText(c.gapTenths), '0', 'P1 no gap');
}
// P2
{
  const c = lb(12, 1.5, 4, 10.5);
  ok(!c.reconciles, 'P2 does not reconcile');
  equal(daysText(c.gapTenths), '1', 'P2 gap is one day');
}
// P3 - and the pre-registration's own figure for this row was wrong. It said the opening correction would be 11.0;
// 10.5 - 1.5 + 4 is 13.0. The miss stays in the table and is measured here as the engine has it.
{
  const c = lb(12, 1.5, 4, 10.5);
  equal(daysText(c.corrections.opening), '13', 'P3 opening correction is 13, not the 11 the prediction named');
  equal(daysText(c.corrections.credited), '2.5', 'P3 credited correction');
  equal(daysText(c.corrections.taken), '3', 'P3 taken correction');
  equal(daysText(c.corrections.closing), '9.5', 'P3 closing correction');
}
// P4
{
  const c = lb(0.5, 0.5, 0, 1);
  ok(c.reconciles, 'P4 half days reconcile exactly');
  equal(daysText(c.impliedClosingTenths), '1', 'P4 implied closing in half days');
}
// P5
{
  const c = lb(0, 0, 2, 1);
  equal(daysText(c.corrections.taken), '-1', 'P5 a negative correction is shown as negative');
  equal(daysText(c.corrections.closing), '-2', 'P5 and so is a negative closing correction');
}
// P6 - the engine never accuses a figure.
{
  const c = lb(12, 1.5, 4, 10.5);
  ok(c.accusedFigure === null, 'P6 the engine returns no accused figure');
  equal(Object.keys(c.corrections).sort().join(','), 'closing,credited,opening,taken', 'P6 it returns exactly four corrections and nothing that ranks them');
}
// Input the page must refuse rather than guess at.
{
  ok(leaveBalance({ openingTenths: null, creditedTenths: 10n, takenTenths: 10n, closingTenths: 10n }) === null, 'a missing figure means no answer');
  ok(toDayTenths('4.25') === null, 'a quarter day is refused, because a payslip does not carry one');
}

const cases = execFileSync('python3', [join(here, 'lb-oracle.py')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  .trim().split('\n').map((line) => JSON.parse(line));
ok(cases.length === 5005, `oracle produced 5,005 cases, got ${cases.length}`);
let differences = 0;
const first = [];
for (const { in: i, out: e } of cases) {
  const got = leaveBalance({
    openingTenths: BigInt(i.openingTenths),
    creditedTenths: BigInt(i.creditedTenths),
    takenTenths: BigInt(i.takenTenths),
    closingTenths: BigInt(i.closingTenths),
  });
  let differed = false;
  for (const [k, w] of [['impliedClosingTenths', e.impliedClosingTenths], ['gapTenths', e.gapTenths], ['reconciles', e.reconciles]]) {
    if (String(got[k]) !== String(w)) { differed = true; if (first.length < 6) first.push(`${k}: engine ${got[k]} oracle ${w}`); }
  }
  for (const key of ['opening', 'credited', 'taken', 'closing']) {
    if (String(got.corrections[key]) !== String(e.corrections[key])) {
      differed = true;
      if (first.length < 6) first.push(`corrections.${key}: engine ${got.corrections[key]} oracle ${e.corrections[key]}`);
    }
  }
  if (differed) differences += 1;
}
equal(differences, 0, 'P7 differences against the independent implementation');
for (const d of first) console.log('  ' + d);

if (failures.length) {
  console.error(`lb-crosscheck: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`lb-crosscheck: ${checks} checks passed, ${cases.length} oracle cases, 0 differences`);
