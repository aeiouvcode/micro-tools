// The arithmetic of part-month pay on a payslip.
//
// A salary, the days paid, the days the calendar month has, and the divisor the payslip uses. This module does that
// arithmetic in integer paise and nothing else, and it computes the same month pro-rated on its own calendar days
// beside it: a payslip that pays a part month on a 30-day divisor in a 31-day month disagrees with the calendar, and
// the reader should see both rather than one of them presented as the truth.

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

/** A whole number of days as typed: 0 to 366 for days paid, 1 to 31 for a month and a divisor. */
export function toDays(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const cleaned = String(value).trim();
  if (!/^\d{1,3}$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (n < 0 || n > 366) return null;
  return BigInt(n);
}

/** paise × days ÷ divisor, one rounding at the end, half away from zero. */
function proRata(paise, days, divisor) {
  const numerator = paise * days;
  const rounded = (2n * numerator + divisor) / (2n * divisor);
  return rounded;
}

/**
 * The part-month pay.
 *
 * salaryMonthlyPaise: the monthly salary.
 * daysPaid: the days the payslip pays.
 * monthDays: the days the calendar month has.
 * divisorDays: the divisor the payslip uses for a day's pay.
 * payslipPaise: the part-month pay the payslip states, or null.
 */
export function partMonthPay({ salaryMonthlyPaise, daysPaid, monthDays, divisorDays, payslipPaise = null }) {
  if (salaryMonthlyPaise === null || salaryMonthlyPaise === undefined) return null;
  if (daysPaid === null || daysPaid === undefined) return null;
  if (monthDays === null || monthDays === undefined) return null;
  if (divisorDays === null || divisorDays === undefined) return null;

  const salary = BigInt(salaryMonthlyPaise);
  const paid = BigInt(daysPaid);
  const month = BigInt(monthDays);
  const divisor = BigInt(divisorDays);
  if (divisor === 0n || month === 0n) return null;
  // A month cannot hold more days than it has, and a payslip cannot pay more days than the month holds.
  if (paid > month) return null;

  const payPaise = proRata(salary, paid, divisor);
  const calendarPaise = proRata(salary, paid, month);
  const readingsAgree = payPaise === calendarPaise;

  const payslip = payslipPaise === null || payslipPaise === undefined ? null : BigInt(payslipPaise);
  let verdict = 'UNVERIFIED';
  let differencePaise = null;
  let calendarMatchesPayslip = null;
  if (payslip !== null) {
    differencePaise = payPaise - payslip;
    verdict = differencePaise === 0n ? 'MATCH' : 'DIFFERS';
    calendarMatchesPayslip = calendarPaise === payslip;
  }

  return {
    salaryMonthlyPaise: salary,
    daysPaid: paid,
    monthDays: month,
    divisorDays: divisor,
    payPaise,
    calendarPaise,
    readingsAgree,
    payslipPaise: payslip,
    differencePaise,
    calendarDifferencePaise: payslip === null ? null : calendarPaise - payslip,
    calendarMatchesPayslip,
    verdict,
  };
}
