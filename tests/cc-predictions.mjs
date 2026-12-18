import { computeInterest, survey, excludedCharges } from '../cc-interest.mjs';
const near = (a, b, tol = 0.02) => Math.abs(a - b) <= tol;

// P1: RBI's own Annex - 10,000 outstanding at 2% per month, not cleared by the due date, is 200.
const p1 = computeInterest({ apr: 24, statementDate: '2026-12-31', rows: [{ date: '2026-12-01', amount: 10000, kind: 'purchase' }], convention: 'monthly30' });
console.log('P1 monthly30 total', p1.total, 'expected 200', near(p1.total, 200) ? 'PASS' : 'FAIL');
const p1b = computeInterest({ apr: 24, statementDate: '2026-12-31', rows: [{ date: '2026-12-01', amount: 10000, kind: 'purchase' }], convention: 'daily365' });
console.log('P1 daily365 total', p1b.total, 'hand 10000*0.24/365*30 =', (10000*0.24/365*30).toFixed(2), near(p1b.total, 10000*0.24/365*30) ? 'PASS' : 'FAIL');

// P2: paid in full before the due date - no interest
const p2 = computeInterest({ apr: 24, statementDate: '2026-12-31', priorCleared: true, dueDate: '2026-12-20', rows: [
  { date: '2026-12-01', amount: 10000, kind: 'purchase' },
  { date: '2026-12-02', amount: 10000, kind: 'payment' }] });
console.log('P2 cleared cycle total', p2.total, p2.total === 0 ? 'PASS' : 'FAIL');

// P3: a part payment must produce a non-zero spread across allocation orders
const rows3 = [
  { date: '2026-11-05', amount: 12000, kind: 'purchase' },
  { date: '2026-11-20', amount: 4000, kind: 'purchase' },
  { date: '2026-12-05', amount: 5000, kind: 'payment' }];
// P3 as first registered was WRONG and is kept here as the record of the miss. It predicted that the
// allocation order would move the total. It cannot: interest is the sum over days of the daily balance
// times the rate, and the daily balance does not depend on which purchase a payment is applied to.
// What the order does change is which line carries the interest, so that is what is asserted now.
const s3 = survey({ apr: 42, statementDate: '2026-12-31', rows: rows3 });
const totalsPerOrder = s3.map((c) => c.per.map((p) => p.total));
// INVARIANCE IS AN EQUALITY, NOT A TOLERANCE. "The total does not depend on allocation order" means the same input
// gives the same output; allowing a paisa of drift permits exactly the non-invariance the assertion exists to rule out.
// Compared in integer paise, so float noise cannot decide it either way.
const totalsFlat = totalsPerOrder.every((t) => {
  const paise = t.map((x) => Math.round(x * 100));
  return Math.max(...paise) === Math.min(...paise);
});
const splitsDiffer = s3.every((c) => new Set(c.per.map((p) => p.lines.map((l) => l.interest).join(','))).size > 1);
console.log('P3 totals by allocation order', JSON.stringify(totalsPerOrder[0]),
  totalsFlat ? 'INVARIANT (as corrected)' : 'MOVED (the old prediction)');
console.log('P3 per-line split differs by order', splitsDiffer ? 'PASS' : 'FAIL');

// P4: a charge is excluded; the same amount as a purchase costs strictly more
const asCharge = computeInterest({ apr: 42, statementDate: '2026-12-31', rows: [
  { date: '2026-11-05', amount: 10000, kind: 'purchase' },
  { date: '2026-11-05', amount: 500, kind: 'charge' }] });
const asPurchase = computeInterest({ apr: 42, statementDate: '2026-12-31', rows: [
  { date: '2026-11-05', amount: 10000, kind: 'purchase' },
  { date: '2026-11-05', amount: 500, kind: 'purchase' }] });
console.log('P4 charge excluded', asCharge.total, 'as purchase', asPurchase.total,
  asPurchase.total > asCharge.total ? 'PASS' : 'FAIL', 'excluded sum', excludedCharges(rows3.concat([{ date: '2026-11-05', amount: 500, kind: 'charge' }])));
