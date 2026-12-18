// The arithmetic behind the loan repayment schedule check.
//
// Nothing here reads the DOM and nothing here formats money: the page and the tests both call these
// functions, and the page carries its own copy of them (the build lifts this file in verbatim), so a
// figure cannot differ between what the reader sees and what the tests prove.
//
// The schedule is rebuilt from the reader's OWN EMI, not from one computed here. A bank's schedule is
// generated once from the EMI it charges, and the question a reader has is whether the interest on it
// follows from that EMI at the rate they were told. Recomputing the EMI would answer a different
// question and would hide an error in the EMI itself.

/** The interest for one month on an opening balance, at an annual rate per cent. */
export function monthInterest(balance, annualRate) {
  return balance * annualRate / 1200;
}

/**
 * The schedule a stated EMI produces.
 * Returns the rows, the interest summed by year, and what is left at the end of the term.
 * The last month's principal is the remaining balance, so a schedule that closes closes exactly.
 */
export function scheduleFromEmi(principal, annualRate, months, emi) {
  const rows = [];
  const yearInterest = new Map();
  let balance = principal;
  for (let month = 1; month <= months; month += 1) {
    const interest = monthInterest(balance, annualRate);
    // The EMI is applied every month, including the last. The last month is NOT given whatever balance is
    // left: that would make every schedule close by construction and hide an EMI that is too small, which is
    // the exact defect this page exists to find. A bank's schedule may well clear the loan with a smaller
    // final payment, and the page reports that final payment rather than assuming it.
    const principalPart = Math.min(balance, emi - interest);
    balance = balance - principalPart;
    rows.push({ month, opening: balance + principalPart, interest, principal: principalPart, closing: balance });
    const year = Math.ceil(month / 12);
    yearInterest.set(year, (yearInterest.get(year) || 0) + interest);
  }
  const last = rows[rows.length - 1];
  return { rows, yearInterest, closing: balance, finalPayment: last ? last.interest + last.principal : 0 };
}

/** The interest a year of the schedule sums to, and how many months of the term that year covers. */
export function yearOf(schedule, year, months) {
  const from = (year - 1) * 12 + 1;
  const to = Math.min(year * 12, months);
  if (from > months) return { interest: 0, months: 0, from: 0, to: 0 };
  return { interest: schedule.yearInterest.get(year) || 0, months: to - from + 1, from, to };
}

/**
 * The verdict for one year's stated interest.
 *
 * The tolerance is the house rule: one rupee is the rounding of a schedule, and the page states that in
 * words rather than comparing silently. A schedule that does not close is reported as its own failure
 * before any interest comparison, because the interest of a schedule that never clears the loan is not
 * a figure worth agreeing with.
 */
export function checkYear({ principal, annualRate, months, emi, year, statedInterest }) {
  const schedule = scheduleFromEmi(principal, annualRate, months, emi);
  const span = yearOf(schedule, year, months);
  const computed = span.interest;
  const stated = Number(statedInterest);
  const difference = stated - computed;
  const closes = Math.abs(schedule.closing) < 0.005;
  const verdict = !closes ? 'does-not-close'
    : !Number.isFinite(stated) ? 'no-figure'
      : Math.abs(difference) <= 1 ? 'match' : 'differs';
  return {
    verdict,
    finalPayment: schedule.finalPayment,
    emi,
    computed,
    stated,
    difference,
    months: span.months,
    from: span.from,
    to: span.to,
    closing: schedule.closing,
    totalInterest: schedule.rows.reduce((sum, row) => sum + row.interest, 0),
    schedule,
  };
}
