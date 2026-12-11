// Compare the engine against the exact-fraction oracle on every generated case.
// The total must agree to the paisa; the per-line split must agree for the same allocation order.
import { readFileSync } from 'node:fs';
const enginePath = process.env.ENGINE || '../cc-interest.mjs';
const { computeInterest } = await import(enginePath);

const cases = JSON.parse(readFileSync(process.argv[2] || '/tmp/cc-cases.json', 'utf8'));
const paise = (a, b) => Math.abs(a - b) <= 0.011;   // display figures only; totals are compared exactly
let n = 0, badTotal = 0, badLines = 0, invariantBreaks = 0;
const first = [];

for (const c of cases) {
  for (const convention of ['daily365', 'daily360', 'monthly30']) {
    const exp = c.expect[convention];
    const totals = [];
    for (const allocation of ['oldest', 'largest', 'prorata']) {
      const got = computeInterest({ apr: c.apr, statementDate: c.statement, rows: c.rows, convention, allocation });
      totals.push(got.total);
      n++;
      // Totals are compared as integers with ZERO tolerance. The old tolerance was 1.1 paise, wider
      // than the one-paisa error the boundary defect produced, so 6,000 pairs agreed while both
      // sides rounded the same midpoints down.
      if (got.totalPaise !== exp.totalPaise) {
        badTotal++;
        if (first.length < 4) first.push({ id: c.id, convention, allocation, gotPaise: got.totalPaise, wantPaise: exp.totalPaise });
      }
      const want = exp[allocation];
      if (want && want.some((w, i) => !paise(got.lines[i].interest, w))) {
        badLines++;
        if (first.length < 4) first.push({ id: c.id, convention, allocation, lines: got.lines.map((l) => l.interest), want: want.map((w) => +w.toFixed(2)) });
      }
    }
    if (Math.max(...totals) - Math.min(...totals) > 0.011) {
      invariantBreaks++;
      if (first.length < 4) first.push({ id: c.id, convention, totals, note: 'total moved with allocation order' });
    }
  }
}
console.log(`cc-crosscheck: ${cases.length} cases, ${n} computations`);
console.log(`  total disagreements:   ${badTotal}`);
console.log(`  per-line disagreements: ${badLines}`);
console.log(`  allocation changed the total: ${invariantBreaks}  (must be 0: a flat rate makes the total order-blind)`);
if (first.length) console.log('  first failures:', JSON.stringify(first, null, 1));
process.exit(badTotal || badLines || invariantBreaks ? 1 : 0);
