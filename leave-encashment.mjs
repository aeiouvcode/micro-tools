// The arithmetic of leave encashment on a full and final settlement.
//
// A balance of days, a policy that may cap how many of them can be paid, a salary, and the divisor the daily rate is
// worked out on. This module does that arithmetic in integer paise and nothing else. The divisor, the salary basis and
// the cap are typed by the reader and printed back, never derived here.
//
// Two things it refuses to do quietly: it never encashes more days than the balance, and it states the days a cap
// leaves behind, because a reader who is told only the amount cannot see that some of their days were not paid.

/** Rupees (a number, or a string as typed) to integer paise, half away from zero. */
export function toPaise(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const cleaned = String(value).replace(/[\s,]/g, '').replace(/^[₹$€£]/, '');
  if (!/^-?\d*(?:\.\d*)?$/.test(cleaned) || cleaned === '' || cleaned === '-' || cleaned === '.') return null;
  const negative = cleaned.startsWith('-');
  const [whole, fraction = ''] = (negative ? cleaned.slice(1) : cleaned).split('.');
  if (fraction.length > 2) return null;
  const minor = BigInt(whole || '0') * 100n + BigInt((fraction + '00').slice(0, 2));
  return negative ? -minor : minor;
}

/** A number of days as typed: up to one decimal, because half days are real leave. */
export function toDayCount(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const cleaned = String(value).trim();
  if (!/^\d{1,3}(?:\.\d)?$/.test(cleaned)) return null;
  const tenths = Math.round(Number(cleaned) * 10);
  if (tenths < 0 || tenths > 3660) return null;
  return BigInt(tenths);
}

/** A whole number of days for the divisor, 1 to 31. */
export function toDays(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const cleaned = String(value).trim();
  if (!/^\d{1,2}$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (n < 1 || n > 31) return null;
  return BigInt(n);
}

/**
 * The encashment.
 *
 * balanceTenths, encashedTenths, capTenths: days in tenths of a day.
 * salaryMonthlyPaise: the salary the encashment is worked out on.
 * divisorDays: the days in the month divisor the letter uses.
 * letterPaise: what the letter credits, or null.
 */
export function leaveEncashment({
  balanceTenths,
  encashedTenths,
  salaryMonthlyPaise,
  divisorDays,
  capTenths = null,
  letterPaise = null,
}) {
  if (balanceTenths === null || balanceTenths === undefined) return null;
  if (encashedTenths === null || encashedTenths === undefined) return null;
  if (salaryMonthlyPaise === null || salaryMonthlyPaise === undefined) return null;
  if (divisorDays === null || divisorDays === undefined) return null;

  const balance = BigInt(balanceTenths);
  const encashed = BigInt(encashedTenths);
  const divisor = BigInt(divisorDays);
  if (divisor === 0n) return null;

  const cap = capTenths === null || capTenths === undefined ? null : BigInt(capTenths);
  // The days the policy allows: the balance, or the cap when the cap is smaller. This is what the figure is computed
  // on - the days that may be encashed, not the days the letter happens to name.
  const encashable = cap !== null && cap < balance ? cap : balance;
  const paid = encashable;
  const beyondCap = cap !== null && balance > cap ? balance - cap : 0n;
  // The letter's own day count against what the policy allows, stated separately from the money.
  const daysOverAllowed = encashed > encashable ? encashed - encashable : 0n;
  const daysUnderAllowed = encashable > encashed ? encashable - encashed : 0n;

  // salary ÷ divisor × days, one rounding at the end: salary × days ÷ (divisor × 10), since days are tenths.
  const salary = BigInt(salaryMonthlyPaise);
  const numerator = salary * paid;
  const denominator = divisor * 10n;
  const encashmentPaise = (2n * numerator + denominator) / (2n * denominator);

  const letter = letterPaise === null || letterPaise === undefined ? null : BigInt(letterPaise);
  let verdict = 'UNVERIFIED';
  let differencePaise = null;
  if (letter !== null) {
    differencePaise = encashmentPaise - letter;
    verdict = differencePaise === 0n ? 'MATCH' : 'DIFFERS';
  }

  return {
    balanceTenths: balance,
    encashedTenths: encashed,
    paidTenths: paid,
    capTenths: cap,
    encashableTenths: encashable,
    beyondCapTenths: beyondCap,
    daysOverAllowedTenths: daysOverAllowed,
    daysUnderAllowedTenths: daysUnderAllowed,
    capped: cap !== null && cap < balance,
    moreEncashedThanHeld: encashed > balance,
    divisorDays: divisor,
    salaryMonthlyPaise: salary,
    encashmentPaise,
    letterPaise: letter,
    differencePaise,
    verdict,
  };
}

/** Days in tenths as a readable figure: 12.5, 20, 0.5. */
export function daysText(tenths) {
  const value = Number(tenths) / 10;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
