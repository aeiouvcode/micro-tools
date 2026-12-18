// Reconciling a leave balance: opening + credited − taken = closing.
//
// This module does one equation over four typed figures, in tenths of a day, and nothing else. When the equation does
// not hold it returns the gap and four candidate corrections - what each figure would have to be for the other three to
// hold - and it deliberately does NOT say which figure is wrong. One equation over four numbers cannot identify the
// culprit: any one of them could be the error, and a page that named one would be guessing with the reader's money
// question. The reader has the payslip; the page has the arithmetic.

/** A day count as typed, in tenths: up to one decimal, and negative allowed for a correction. */
export function toDayTenths(value, { allowNegative = false } = {}) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const cleaned = String(value).trim();
  const pattern = allowNegative ? /^-?\d{1,3}(?:\.\d)?$/ : /^\d{1,3}(?:\.\d)?$/;
  if (!pattern.test(cleaned)) return null;
  const tenths = Math.round(Number(cleaned) * 10);
  if (!allowNegative && tenths < 0) return null;
  if (Math.abs(tenths) > 3660) return null;
  return BigInt(tenths);
}

/** Tenths as a readable figure: 9.5, 12, 0, -2. */
export function daysText(tenths) {
  const value = Number(tenths) / 10;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/**
 * The reconciliation.
 *
 * openingTenths, creditedTenths, takenTenths, closingTenths: the four figures, in tenths of a day.
 *
 * Returns the implied closing, whether the set reconciles, the gap, and the four candidate corrections. It returns no
 * accused figure: see the module comment.
 */
export function leaveBalance({ openingTenths, creditedTenths, takenTenths, closingTenths }) {
  if (openingTenths === null || openingTenths === undefined) return null;
  if (creditedTenths === null || creditedTenths === undefined) return null;
  if (takenTenths === null || takenTenths === undefined) return null;
  if (closingTenths === null || closingTenths === undefined) return null;

  const opening = BigInt(openingTenths);
  const credited = BigInt(creditedTenths);
  const taken = BigInt(takenTenths);
  const closing = BigInt(closingTenths);

  const impliedClosing = opening + credited - taken;
  const gap = closing - impliedClosing;
  const reconciles = gap === 0n;

  // What each figure would have to be for the other three to hold. The closing correction is the implied closing; the
  // others invert the same equation.
  const corrections = {
    opening: closing - credited + taken,
    credited: closing - opening + taken,
    taken: opening + credited - closing,
    closing: impliedClosing,
  };

  return {
    openingTenths: opening,
    creditedTenths: credited,
    takenTenths: taken,
    closingTenths: closing,
    impliedClosingTenths: impliedClosing,
    gapTenths: gap,
    reconciles,
    corrections,
    // Stated so a page cannot accidentally present one of them as the answer.
    accusedFigure: null,
  };
}
