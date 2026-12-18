// The rounding boundary, as a gate.
//
// The defect this exists for: the engine rounded its total with
//   Math.round((x + Number.EPSILON) * 100) / 100
// which is not half-up at the midpoint. EPSILON is 2.2e-16 and it is added BEFORE scaling, so after
// scaling it is about 2e-14, while the accumulated float can sit further below the midpoint than
// that. Some half-paisa totals therefore rounded down and some up, by luck of the float.
//
// Random cases cannot catch that: almost none of them land on a half paisa. This test uses cases
// SOLVED to land there - for a single purchase of B paise held d days at APR a, the exact interest
// is B*a*d/divisor paise, and a half paisa means 2*B*a*d = (2k+1)*divisor. Solving that for B gives a
// case on the boundary by construction, however the random seed moves.
//
// Run:  node tests/cc-midpoint.mjs [cases.json]
import { readFileSync } from 'node:fs';
import { computeInterest } from '../cc-interest.mjs';

const path = process.argv[2] || '/tmp/cc-cases.json';
const cases = JSON.parse(readFileSync(path, 'utf8')).filter((c) => c.family === 'midpoint');
let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

check('the constructed midpoint family is present', cases.length >= 3, { found: cases.length });

// The old implementation, kept here as the control: the gate must be able to fail, and this is the
// code that failed. It is a faithful copy of the removed path - a float accumulator per purchase,
// summed and rounded with the EPSILON nudge - not a rounded copy of the oracle's exact value.
const DAY = 86400000;
const ms = (s) => Date.parse(s + 'T00:00:00Z');
const oldRound2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
const OLD_RATE = { daily365: (apr) => apr / 100 / 365, daily360: (apr) => apr / 100 / 360, monthly30: (apr) => apr / 1200 / 30 };
function oldTotalPaise(c, convention) {
  const purchases = c.rows.filter((r) => r.kind === 'purchase').sort((a, b) => ms(a.date) - ms(b.date));
  const credits = c.rows.filter((r) => r.kind === 'payment' || r.kind === 'refund').sort((a, b) => ms(a.date) - ms(b.date));
  const start = purchases[0].date;
  const span = Math.round((ms(c.statement) - ms(start)) / DAY);
  const rate = OLD_RATE[convention](c.apr);
  const remaining = purchases.map(() => 0);
  const interest = purchases.map(() => 0);
  const seen = purchases.map(() => false);
  let ci = 0, creditPool = 0;
  for (let d = 0; d < span; d += 1) {
    const today = new Date(ms(start) + d * DAY).toISOString().slice(0, 10);
    while (ci < credits.length && ms(credits[ci].date) <= ms(today)) {
      let left = credits[ci].amount;
      for (let k = 0; k < purchases.length && left > 0; k += 1) {
        const take = Math.min(remaining[k], left);
        remaining[k] -= take; left -= take;
      }
      if (left > 0.005) creditPool += left;
      ci += 1;
    }
    purchases.forEach((p, k) => {
      if (seen[k] || ms(p.date) > ms(today)) return;
      const offset = Math.min(p.amount, creditPool);
      creditPool -= offset;
      remaining[k] += p.amount - offset;
      seen[k] = true;
    });
    for (let k = 0; k < purchases.length; k += 1) if (remaining[k] > 0) interest[k] += remaining[k] * rate;
  }
  return Math.round(oldRound2(interest.reduce((s, x) => s + x, 0)) * 100);
}

let seenMidpoint = { daily365: 0, daily360: 0, monthly30: 0 };
let caught = 0;
for (const c of cases) {
  for (const convention of ['daily365', 'daily360', 'monthly30']) {
    const exp = c.expect[convention];
    const exactPaise = exp.totalPaise;
    // the case is on the boundary only if the exact value really is x.5 paise
    const [num, den] = exp.total.split('/').map(Number);
    const isMidpoint = (den === 1 ? 0 : (num * 100 * 2) % (den * 2) === den) || (den === 1 && false);
    const exactTimes200 = den === 1 ? num * 200 : (num * 200) / den;
    const boundary = Number.isInteger(exactTimes200) && exactTimes200 % 2 === 1;
    if (boundary) seenMidpoint[convention] += 1;
    const got = computeInterest({ apr: c.apr, statementDate: c.statement, rows: c.rows, convention });
    check(`case ${c.id} ${convention}: total is the half-up paise`, got.totalPaise === exactPaise,
      { gotPaise: got.totalPaise, wantPaise: exactPaise, exact: exp.total });
    if (boundary) {
      const old = oldTotalPaise(c, convention);
      if (old !== exactPaise) caught += 1;
      const tagged = (c.oldPathWrong || []).includes(convention);
      if (tagged) check(`case ${c.id} ${convention}: tagged as one the old path rounds wrong, and it does`,
        old !== exactPaise, { old, exactPaise });
    }
  }
}

// The two-way control: the family must actually sit on boundaries, and the old method must fail on
// at least one of them. A family that drifted off the boundary would pass this test while testing
// nothing, which is the failure mode this whole exercise is about.
const boundaryCount = Object.values(seenMidpoint).reduce((a, b) => a + b, 0);
check('at least one case per divisor family sits exactly on a half paisa', boundaryCount >= 3, seenMidpoint);
check('the old float rounding fails on this family, so the gate can fail', caught >= 1, { caught });

// THE SCALE CASE, because the first version of the half-up fix used toPrecision(12) and would have silently destroyed
// paise at a crore. A significant-digit budget shrinks with magnitude, so the helper is tested at the top of the range a
// home loan reaches: ten crore and a half paisa must round UP to ten crore and one paisa.
{
  const { halfUpPaise } = await import('../cc-interest.mjs');
  check('half up at 69.325 is 6933 paise (the binary-noise case)', halfUpPaise(69.325) === 6933, String(halfUpPaise(69.325)));
  check('half up at ten crore and a half paisa is 10000000001 paise, not truncated', halfUpPaise(100000000.005) === 10000000001, String(halfUpPaise(100000000.005)));
  // Where twelve significant digits actually break: at 1,000 crore the paise are gone, because a 12-digit budget has no
  // room for them above about 10^10 rupees. Measured rather than assumed - the first version of this check asserted the
  // failure at 10 crore and the twelve-digit budget passed there, so the threshold is named by the number that shows it.
  const twelveDigitBudget = (x) => Math.round(Number((x * 100).toPrecision(12)));
  check('the twelve-digit budget this replaced fails at 1,000 crore, so the check can fail',
    twelveDigitBudget(10000000000.005) !== 1000000000001, String(twelveDigitBudget(10000000000.005)));
  check('fifteen significant digits keeps the paisa at 1,000 crore too', halfUpPaise(10000000000.005) === 1000000000001, String(halfUpPaise(10000000000.005)));
}

console.log(`cc-midpoint: ${cases.length} constructed cases, ${boundaryCount} exact half-paisa totals, ` +
  `${caught} of them rounded wrong by the old float method, ${fails} failures`);
process.exit(fails ? 1 : 0);
