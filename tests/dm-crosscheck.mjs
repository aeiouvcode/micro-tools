// The deposit engine against an independent oracle, the refusal guard in both directions, and the
// two controls that must be able to fire.
//
// Run:  node tests/dm-crosscheck.mjs
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDeposit, valuePerQuarter, valueAtMaturityOnly, tdsPaise, verdictFor } from '../deposit.mjs';

const here = dirname(fileURLToPath(import.meta.url));
let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};
const report = (label, value) => console.log(`     ${label}: ${value}`);

const oracle = JSON.parse(String(execFileSync('python3', [join(here, 'dm-oracle.py')], { maxBuffer: 256 * 1024 * 1024 })));
console.log(`oracle: seed ${oracle.seed}, ${oracle.count} cases`);

let misses = 0;
let worst = 0n;
let withinFifty = 0;
let worstSensitivity = 0n;
for (const c of oracle.cases) {
  const principal = BigInt(c.principalPaise);
  const rate = BigInt(c.rateMicro);
  const expected = c.expected;

  const perQuarter = valuePerQuarter(principal, rate, c.quarters);
  const atMaturity = valueAtMaturityOnly(principal, rate, c.quarters);
  const interest = perQuarter - principal;
  const tax = tdsPaise(interest, c.tdsPct);

  const diffs = [
    perQuarter - BigInt(expected.perQuarterPaise),
    atMaturity - BigInt(expected.atMaturityPaise),
    interest - BigInt(expected.interestPaise),
    tax - BigInt(expected.tdsPaise),
    perQuarter - tax - BigInt(expected.maturityPaise),
  ].map((d) => (d < 0n ? -d : d));
  const worstHere = diffs.reduce((a, b) => (a > b ? a : b), 0n);
  if (worstHere > worst) worst = worstHere;
  if (worstHere > 100n) misses += 1;

  const sensitivity = atMaturity - perQuarter;
  const magnitude = sensitivity < 0n ? -sensitivity : sensitivity;
  if (magnitude <= 5000n) withinFifty += 1;
  if (magnitude > worstSensitivity) worstSensitivity = magnitude;
}
report('P1 largest difference from the oracle', `${worst} paise`);
check('P1 value, interest, tax and maturity match the oracle in every case (none above one rupee)', misses === 0, { misses });

const share = (100 * withinFifty) / oracle.cases.length;
report('P2 largest change from rounding only at maturity', `${worstSensitivity} paise`);
report('P2 share within Rs50', `${share.toFixed(2)}%`);
check('P2 rounding only at maturity moves the value by Rs50 or less in at least 95% of cases', share >= 95, { share });

// P3: the identity guard holds on every case, and fires on a Rs1.01 perturbation of the credit.
let identity = 0;
for (const c of oracle.cases) {
  const result = checkDeposit({
    principalPaise: BigInt(c.principalPaise), rateMicro: BigInt(c.rateMicro), quarters: c.quarters,
    tdsPct: c.tdsPct, creditedPaise: BigInt(c.creditedPaise),
  });
  const expectedSum = BigInt(c.expected.perQuarterPaise) - BigInt(c.expected.tdsPaise);
  if (result.sumCheck.componentSumPaise === expectedSum) identity += 1;
}
check('P3 principal + interest - tax equals the recomputed maturity in every case', identity === oracle.cases.length, { identity, of: oracle.cases.length });

const base = oracle.cases[0];
const fireOn = (creditedDelta) => checkDeposit({
  principalPaise: BigInt(base.principalPaise), rateMicro: BigInt(base.rateMicro), quarters: base.quarters,
  tdsPct: base.tdsPct, creditedPaise: BigInt(base.expected.maturityPaise) + creditedDelta,
}).total.verdict;
check('P3 the guard fires at Rs1.01 and does not fire at Rs1.00', fireOn(101n) === 'differs' && fireOn(100n) === 'match', { at101: fireOn(101n), at100: fireOn(100n) });

// P4b: the refusal guard fires on a flag and must NOT fire without one.
const refused = checkDeposit({
  principalPaise: BigInt(base.principalPaise), rateMicro: BigInt(base.rateMicro), quarters: base.quarters,
  tdsPct: base.tdsPct, creditedPaise: BigInt(base.creditedPaise), refuse: ['The deposit was closed before maturity.'],
});
check('P4b a flagged deposit refuses with no number on any line',
  refused.refused === true && refused.lines.every((line) => line.recomputedPaise === null && line.verdict === 'cannot-check'), refused.lines);
const notRefused = checkDeposit({
  principalPaise: BigInt(base.principalPaise), rateMicro: BigInt(base.rateMicro), quarters: base.quarters,
  tdsPct: base.tdsPct, creditedPaise: BigInt(base.creditedPaise), refuse: [],
});
check('P4b an unflagged deposit computes every line', notRefused.refused === false && notRefused.lines.every((line) => line.recomputedPaise !== null), notRefused.lines);

check('the tolerance boundary is one rupee', verdictFor(100n) === 'match' && verdictFor(101n) === 'differs', {});

console.log(fails === 0 ? 'dm-crosscheck: all checks passed' : `dm-crosscheck: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
