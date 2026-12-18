// What was due by each advance-tax instalment, and how far short each one was.
//
// Deliberately NOT the interest. Section 234C charges 1% a month for underpayment at a specific instalment, and the
// number of months charged per instalment is a mechanic this lane has not yet read from an official source. A page
// that guessed it would state a rupee figure the reader might pay against, so the page states the shortfall, which
// the official schedule does give, and says plainly that the interest is not computed here.
import { formatMoney } from './money.mjs';

// The four cumulative percentages and their dates, from the Income Tax Department's "Advance Tax" PDF read on
// 17 December 2026: 15% by 15 June, 45% by 15 September, 75% by 15 December, 100% by 15 March.
export const INSTALMENTS = [
  { label: '15 June', percent: 15, month: 6, day: 15 },
  { label: '15 September', percent: 45, month: 9, day: 15 },
  { label: '15 December', percent: 75, month: 12, day: 15 },
  { label: '15 March', percent: 100, month: 3, day: 15 },
];

const toPaise = (rupees) => {
  const s = String(rupees).trim().replace(/[,₹\s]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  return BigInt(whole) * 100n + BigInt((frac + '00').slice(0, 2));
};

// The instalment dates fall in one financial year: 15 June, 15 September and 15 December in the first year and
// 15 March in the second, so the year the reader names is the year the financial year STARTS.
const dateOf = (instalment, startYear) => new Date(Date.UTC(instalment.month >= 4 ? startYear : startYear + 1, instalment.month - 1, instalment.day));

export function compute(input) {
  const tax = toPaise(input.tax);
  if (tax === null) return { fault: 'Give the year’s estimated tax as an amount, with up to two decimal places.' };
  if (tax <= 0n) return { fault: 'A tax figure of zero has no instalments to plan.' };
  const startYear = Number(String(input.year || '').slice(0, 4));
  if (!Number.isInteger(startYear) || startYear < 2000 || startYear > 2100) return { fault: 'Name the financial year by the calendar year it starts in, for example 2026 for April 2026 to March 2027.' };
  const paid = [];
  for (const instalment of INSTALMENTS) {
    const value = toPaise(input['paid' + instalment.percent] || '0');
    if (value === null) return { fault: 'Each amount paid has to be an amount, with up to two decimal places.' };
    paid.push(value);
  }

  const rows = INSTALMENTS.map((instalment, index) => {
    const required = (tax * BigInt(instalment.percent) + 50n) / 100n;   // cumulative, rounded once
    const cumulativePaid = paid.slice(0, index + 1).reduce((a, b) => a + b, 0n);
    const shortfall = required > cumulativePaid ? required - cumulativePaid : 0n;
    return {
      label: instalment.label, percent: instalment.percent, date: dateOf(instalment, startYear).toISOString().slice(0, 10),
      required, cumulativePaid, shortfall,
    };
  });

  const totalShort = rows.reduce((a, r) => a + r.shortfall, 0n);
  const worst = rows.reduce((a, r) => (r.shortfall > a.shortfall ? r : a), rows[0]);
  return { fault: null, tax, rows, totalShort, worst, startYear };
}

export { toPaise, formatMoney };
