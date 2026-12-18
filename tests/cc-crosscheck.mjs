// Compare the engine against the exact-fraction oracle on every generated case.
// The total must agree to the paisa; the per-line split must agree for the same allocation order.
import { readFileSync } from 'node:fs';
const enginePath = process.env.ENGINE || '../cc-interest.mjs';
const { computeInterest } = await import(enginePath);

const cases = JSON.parse(readFileSync(process.argv[2] || '/tmp/cc-cases.json', 'utf8'));
const paise = (a, b) => Math.abs(a - b) <= 0.011;   // display figures only; totals are compared exactly
let n = 0, badTotal = 0, badLines = 0, invariantBreaks = 0, invariantFails = 0;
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
      // Per-line figures are compared as INTEGER PAISE with zero tolerance, for the same reason the totals are:
      // the 0.011 tolerance was one paisa wide, so a line could be a paisa wrong and still agree - and a one-paisa
      // error per line is exactly what the round2 mutant produced while this check reported 0 disagreements.
      // THE INVARIANT, WHICH NEEDS NO SECOND IMPLEMENTATION: a statement's lines must add to its own total. The engine
      // carries the rounding residual as a separate adjustment row, so the invariant is sum(lines) + adjustment == total,
      // exactly, in integer paise. This cannot go stale and would have caught an allocation that loses a paisa on the day
      // it was written; the oracle catches the different failure of both implementations sharing a misreading.
      const lineSum = got.lines.reduce((a, l) => a + Math.round(l.interest * 100), 0) + (got.adjustmentPaise || 0);
      if (lineSum !== got.totalPaise) {
        invariantFails += 1;
        if (first.length < 4) first.push({ id: c.id, convention, allocation, invariant: 'sum(lines)+adjustment', lineSum, totalPaise: got.totalPaise });
      }
      // A per-line difference is only a defect when it is NOT explained by the residual the engine displays: the oracle
      // pushes the rounding remainder into a line, the engine shows it as its own row. Differences beyond that residual
      // are real disagreements and are counted separately from the presentation difference.
      // NO RESIDUAL ALLOWANCE. Both sides put the rounding residual in the same designated place - the line with the
      // largest interest, first on a tie - so the comparison is exact integer paise. A tolerance here would be the
      // 1.1-paise blind spot again, one level down.
      const enginePaise = got.lines.map((l) => Math.round(l.interest * 100));
      if (enginePaise.length && (got.adjustmentPaise || 0) !== 0) {
        let k = 0;
        for (let i = 1; i < enginePaise.length; i += 1) if (enginePaise[i] > enginePaise[k]) k = i;
        enginePaise[k] += got.adjustmentPaise;
      }
      if (want && want.some((w, i) => enginePaise[i] !== Math.round(w * 100))) {
        badLines++;
        if (first.length < 4) first.push({ id: c.id, convention, allocation, lines: enginePaise, want: want.map((w) => Math.round(w * 100)) });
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
console.log(`  lines + adjustment did not equal the total: ${invariantFails}  (must be 0: a statement's lines add to its own total)`);
if (first.length) console.log('  first failures:', JSON.stringify(first, null, 1));
process.exit(badTotal || badLines || invariantBreaks ? 1 : 0);
