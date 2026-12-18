// The arithmetic of a leave-without-pay deduction on a payslip.
//
// A salary, a number of days without pay, and the divisor the payslip uses for a day's pay. This module does that
// arithmetic in integer paise and nothing else, and it stops at pay after the deduction: take-home pay depends on tax
// rates that change by year, and a static page that guessed them would be confidently wrong about the number a reader
// most wants. PF, ESI and professional tax are statutory too, and stay outside the answer.
//
// The divisor is typed and printed rather than assumed, because three days cost different amounts on a 30-day and a
// 31-day divisor and the reader needs to see which one was applied.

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

/** Days as typed: up to one decimal, because half days are real. Returns tenths. */
export function toDayCount(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const cleaned = String(value).trim();
  if (!/^\d{1,2}(?:\.\d)?$/.test(cleaned)) return null;
  const tenths = Math.round(Number(cleaned) * 10);
  if (tenths < 0 || tenths > 310) return null;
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
 * The deduction.
 *
 * salaryMonthlyPaise: the salary the deduction is worked out on.
 * lopTenths: the days without pay, in tenths of a day.
 * divisorDays: the divisor the payslip uses for a day's pay.
 * payslipPaise: the deduction the payslip states, or null.
 */
export function leaveWithoutPay({ salaryMonthlyPaise, lopTenths, divisorDays, payslipPaise = null }) {
  if (salaryMonthlyPaise === null || salaryMonthlyPaise === undefined) return null;
  if (lopTenths === null || lopTenths === undefined) return null;
  if (divisorDays === null || divisorDays === undefined) return null;

  const salary = BigInt(salaryMonthlyPaise);
  const lop = BigInt(lopTenths);
  const divisor = BigInt(divisorDays);
  if (divisor === 0n) return null;
  // Days without pay cannot exceed the divisor's worth of the month in any sane payslip, and a reader typing 40 days
  // on a 30-day divisor has made a mistake the page should show rather than price.
  if (lop > divisor * 10n) return null;

  // salary ÷ divisor × days, one rounding at the end: salary × days ÷ (divisor × 10), days being tenths.
  const numerator = salary * lop;
  const denominator = divisor * 10n;
  const deductionPaise = (2n * numerator + denominator) / (2n * denominator);
  const payAfterPaise = salary - deductionPaise;

  const payslip = payslipPaise === null || payslipPaise === undefined ? null : BigInt(payslipPaise);
  let verdict = 'UNVERIFIED';
  let differencePaise = null;
  if (payslip !== null) {
    differencePaise = deductionPaise - payslip;
    verdict = differencePaise === 0n ? 'MATCH' : 'DIFFERS';
  }

  return {
    salaryMonthlyPaise: salary,
    lopTenths: lop,
    divisorDays: divisor,
    deductionPaise,
    payAfterPaise,
    payslipPaise: payslip,
    differencePaise,
    verdict,
  };
}

/** Days in tenths as a readable figure: 3, 0.5, 12.5. */
export function daysText(tenths) {
  const value = Number(tenths) / 10;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
