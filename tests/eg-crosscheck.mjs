// Earnings against the printed gross, measured against the pre-registration.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { earningsReconciliation, toPaise } from '../earnings.mjs';
import { formatMoney } from '../money.mjs';

const here = dirname(fileURLToPath(import.meta.url));
let checks = 0;
const failures = [];
function ok(c, l) { checks += 1; if (!c) failures.push(l); }
function equal(a, e, l) { ok(String(a) === String(e), `${l}: expected ${e}, got ${a}`); }
const r = (p) => formatMoney(p);
function eg(gross, pairs) {
  return earningsReconciliation({
    grossPaise: toPaise(String(gross)),
    earnings: pairs.map(([label, amount]) => ({ label, paise: toPaise(String(amount)) })),
  });
}

// P1
{
  const c = eg(100000, [['Basic', 60000], ['HRA', 25000], ['Allowance', 15000]]);
  ok(c.reconciles, 'P1 reconciles');
  equal(r(c.totalEarningsPaise), '₹1,00,000.00', 'P1 total earnings');
  equal(r(c.gapPaise), '₹0.00', 'P1 no gap');
}
// P2, P3, P4
{
  const c = eg(102000, [['Basic', 60000], ['HRA', 25000], ['Allowance', 15000]]);
  equal(r(c.gapPaise), '₹2,000.00', 'P2 the gap');
  equal(r(c.grossCorrectionPaise), '₹1,00,000.00', 'P3 the gross correction');
  equal(r(c.scenarios[0].wouldHaveToBePaise), '₹62,000.00', 'P4 first scenario is its amount plus the gap');
  equal(r(c.scenarios[2].wouldHaveToBePaise), '₹17,000.00', 'P4 third scenario');
}
// P5: a small line cannot carry a gap larger than itself once the gap runs against it.
{
  const c = eg(84000, [['Basic', 60000], ['HRA', 25000], ['Small', 1500]]);
  equal(r(c.gapPaise), '−₹2,500.00', 'P5 the gap is negative');
  ok(!c.scenarios[2].couldCarry, 'P5 the 1,500 line cannot carry a 2,500 gap');
  equal(c.couldNotCarryCount, 1, 'P5 one line is filtered out');
  ok(c.scenarios[0].couldCarry && c.scenarios[1].couldCarry, 'P5 the larger lines still could');
}
// P6: every line can carry a positive gap, because carrying it means growing.
{
  const c = eg(102000, [['Basic', 60000], ['HRA', 25000], ['Allowance', 15000]]);
  ok(c.scenarios.every((s) => s.couldCarry), 'P6 every line could carry a positive gap');
  equal(c.couldNotCarryCount, 0, 'P6 none filtered out');
}
// P7: no accused line.
{
  const c = eg(102000, [['Basic', 60000], ['HRA', 25000]]);
  ok(c.accusedLine === null, 'P7 the engine accuses no line');
  ok(c.scenarios.every((s) => !('isWrong' in s) && !('correction' in s)), 'P7 the scenarios carry no verdict field');
}
{
  ok(earningsReconciliation({ grossPaise: 10000000n, earnings: [], }) === null, 'an empty earnings list is refused');
  ok(earningsReconciliation({ grossPaise: null, earnings: [{ label: 'B', paise: 100n }] }) === null, 'no gross means no answer');
}

const cases = execFileSync('python3', [join(here, 'eg-oracle.py')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  .trim().split('\n').map((line) => JSON.parse(line));
ok(cases.length === 5004, `oracle produced 5,004 cases, got ${cases.length}`);
let differences = 0;
const first = [];
for (const { in: i, out: e } of cases) {
  const got = earningsReconciliation({ grossPaise: i.grossPaise, earnings: i.earnings.map((x) => ({ label: x.label, paise: x.paise })) });
  let differed = false;
  for (const [k, w] of [['totalEarningsPaise', e.totalEarningsPaise], ['gapPaise', e.gapPaise], ['reconciles', e.reconciles], ['grossCorrectionPaise', e.grossCorrectionPaise], ['couldCarryCount', e.couldCarryCount], ['couldNotCarryCount', e.couldNotCarryCount]]) {
    if (String(got[k]) !== String(w)) { differed = true; if (first.length < 6) first.push(`${k}: engine ${got[k]} oracle ${w}`); }
  }
  for (let n = 0; n < e.scenarios.length; n += 1) {
    if (String(got.scenarios[n].wouldHaveToBePaise) !== String(e.scenarios[n].wouldHaveToBePaise)) {
      differed = true;
      if (first.length < 6) first.push(`scenario ${n}: engine ${got.scenarios[n].wouldHaveToBePaise} oracle ${e.scenarios[n].wouldHaveToBePaise}`);
    }
  }
  if (differed) differences += 1;
}
equal(differences, 0, 'P8 differences against the independent implementation');
for (const d of first) console.log('  ' + d);

if (failures.length) {
  console.error(`eg-crosscheck: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`eg-crosscheck: ${checks} checks passed, ${cases.length} oracle cases, 0 differences`);
