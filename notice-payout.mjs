// The arithmetic of notice pay owed to an employee when the notice period was not served.
//
// The mirror of a notice recovery: here the employer owes the employee for the notice the contract asked for and did
// not get worked. This module does that arithmetic in integer paise and nothing else. The divisor is typed and printed
// back; nothing statutory is derived and no tax is computed.
//
// The direction is a word, not a sign. Nothing due and more served than asked are different facts, and neither is a
// negative payment: the extra days are ordinary salary, which this page does not price.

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
  if (!/^\d{1,3}(?:\.\d)?$/.test(cleaned)) return null;
  const tenths = Math.round(Number(cleaned) * 10);
  if (tenths < 0 || tenths > 3660) return null;
  return BigInt(tenths);
}

/**
 * A whole number of days: the notice period, and the divisor.
 *
 * The upper bound is a notice period's, not a month's: a contract can ask for ninety days, so a validator written for
 * divisors refuses it and the page silently answers nothing. The divisor is bounded separately by the caller's own
 * input, and a divisor above 31 is arithmetic on a number nobody's payslip uses rather than a crash.
 */
export function toDays(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const cleaned = String(value).trim();
  if (!/^\d{1,3}$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (n < 0 || n > 366) return null;
  return BigInt(n);
}

export const DIRECTIONS = {
  OWED: 'owed to you',
  NOTHING: 'nothing is due',
  SERVED_MORE: 'you served more notice than the contract asks for',
};

/**
 * The notice pay.
 *
 * salaryMonthlyPaise: the salary the notice pay is worked out on.
 * noticeDays: the notice period the contract asks for.
 * servedTenths: the days actually served, in tenths of a day.
 * divisorDays: the divisor the letter uses for a day's pay.
 * letterPaise: what the letter credits, or null.
 */
export function noticePayout({ salaryMonthlyPaise, noticeDays, servedTenths, divisorDays, letterPaise = null }) {
  if (salaryMonthlyPaise === null || salaryMonthlyPaise === undefined) return null;
  if (noticeDays === null || noticeDays === undefined) return null;
  if (servedTenths === null || servedTenths === undefined) return null;
  if (divisorDays === null || divisorDays === undefined) return null;

  const salary = BigInt(salaryMonthlyPaise);
  const noticeTenths = BigInt(noticeDays) * 10n;
  const served = BigInt(servedTenths);
  const divisor = BigInt(divisorDays);
  if (divisor === 0n) return null;

  const owedTenthsRaw = noticeTenths - served;
  const owedTenths = owedTenthsRaw > 0n ? owedTenthsRaw : 0n;
  const excessTenths = owedTenthsRaw < 0n ? -owedTenthsRaw : 0n;

  // salary ÷ divisor × days, one rounding at the end: salary × days ÷ (divisor × 10), days being tenths.
  const numerator = salary * owedTenths;
  const denominator = divisor * 10n;
  const payoutPaise = (2n * numerator + denominator) / (2n * denominator);

  let direction;
  if (payoutPaise > 0n) direction = 'OWED';
  else if (excessTenths > 0n) direction = 'SERVED_MORE';
  else direction = 'NOTHING';

  const letter = letterPaise === null || letterPaise === undefined ? null : BigInt(letterPaise);
  let verdict = 'UNVERIFIED';
  let differencePaise = null;
  if (letter !== null) {
    differencePaise = payoutPaise - letter;
    verdict = differencePaise === 0n ? 'MATCH' : 'DIFFERS';
  }

  return {
    noticeDays: BigInt(noticeDays),
    servedTenths: served,
    owedTenths,
    excessTenths,
    divisorDays: divisor,
    salaryMonthlyPaise: salary,
    payoutPaise,
    direction,
    directionWords: DIRECTIONS[direction],
    letterPaise: letter,
    differencePaise,
    verdict,
  };
}

/** Days in tenths as a readable figure: 30, 0.5, 12.5. */
export function daysText(tenths) {
  const value = Number(tenths) / 10;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** The sentence the page prints under the figure, and the statement repeats. */
export function directionSentence(result) {
  if (result.direction === 'OWED') {
    return `${daysText(result.owedTenths)} day${result.owedTenths === 10n ? '' : 's'} of the ${result.noticeDays} the contract asks for were not given, so this much is owed to you.`;
  }
  if (result.direction === 'SERVED_MORE') {
    return `You served ${daysText(result.excessTenths)} day${result.excessTenths === 10n ? '' : 's'} more than the ${result.noticeDays} the contract asks for, so no notice pay is due. The extra days are ordinary salary, and this page does not price them.`;
  }
  return `The full ${result.noticeDays} days were served, so no notice pay is due.`;
}
