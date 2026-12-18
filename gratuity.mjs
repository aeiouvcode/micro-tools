// The arithmetic of a gratuity line on a full and final settlement.
//
// The scheme pays fifteen days' wages for each year of service, with the wage taken over a twenty-six day month, and
// it counts a service in excess of six months in the final year as a whole year. This module does that arithmetic in
// integer paise and nothing else. It does not decide whether the reader is covered by the Act or by an employer's own
// scheme, what "salary" means beyond what the reader types, or what tax is due: the days per year and the divisor are
// typed and printed back, so the arithmetic can be checked against them.
//
// The rounding happens once, at the end. Rounding each year and adding is a different number, and it is the number a
// spreadsheet produces.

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

/** A whole number of days as typed, 1 to 31 for the divisor, 1 to 31 for days per year. */
export function toDays(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const cleaned = String(value).trim();
  if (!/^\d{1,2}$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (n < 1 || n > 31) return null;
  return BigInt(n);
}

/** An ISO date (yyyy-mm-dd) as {year, month, day}, or null. */
export function toDate(value) {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null;
  return { year, month, day };
}

/**
 * Completed months between two dates, counting a month only when its day has been reached.
 * 2021-01-01 to 2025-06-01 is 53 months; 2021-01-15 to 2025-06-14 is 52.
 */
export function completedMonths(from, to) {
  let months = (to.year - from.year) * 12 + (to.month - from.month);
  if (to.day < from.day) months -= 1;
  return months;
}

/** A date shifted by whole months, with the day clamped to the month it lands in (31 January + 1 month is 28 or 29 February). */
export function addMonths({ year, month, day }, count) {
  const total = month - 1 + count;
  const y = year + Math.floor(total / 12);
  const m = ((total % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return { year: y, month: m + 1, day: Math.min(day, lastDay) };
}

/**
 * The classes the page offers, and the one thing each of them changes about how the years are described: whether the
 * six-month rounding rule governs the figure or the service is taken as a fraction of a year. Adding a class here is
 * meant to be the whole change: every sentence about the years is composed from this mode by yearsDescription below.
 */
export const EMPLOYMENT_CLASSES = {
  ordinary: { yearMode: 'rounded', label: 'resignation, retirement or superannuation' },
  fixedTerm: { yearMode: 'proportional', label: 'fixed-term contract expired' },
  deceased: { yearMode: 'proportional', label: 'employee died in service' }
};

/**
 * The claim.
 *
 * salaryMonthlyPaise: the last drawn salary the settlement states, as typed.
 * joinedISO, leftISO: the two dates.
 * daysPerYear, daysPerMonth: the scheme's own numbers, typed by the reader.
 * letterPaise: what the letter credits, or null when the reader did not type one.
 */
export function gratuityClaim({
  salaryMonthlyPaise,
  joinedISO,
  leftISO,
  daysPerYear,
  daysPerMonth,
  letterPaise = null,
  employmentClass = 'ordinary',
}) {
  if (salaryMonthlyPaise === null || salaryMonthlyPaise === undefined) return null;
  if (daysPerYear === null || daysPerMonth === null) return null;
  const from = toDate(joinedISO);
  const to = toDate(leftISO);
  if (!from || !to) return null;

  const months = completedMonths(from, to);
  if (months < 0) return null;

  const years = Math.floor(months / 12);
  const monthsRemainder = months % 12;
  // The days past the last whole month. They are part of the service the rule is applied to: six months and fourteen
  // days is more than six months, and rounding it as if it were exactly six would answer a different question from the
  // one the sentence beside it asks.
  const anchor = addMonths(from, months);
  const daysPastWholeMonths = Math.round((Date.UTC(to.year, to.month - 1, to.day) - Date.UTC(anchor.year, anchor.month - 1, anchor.day)) / 86400000);
  // "In excess of six months": six months exactly does not round; six months and any day does; seven does.
  const roundsUp = monthsRemainder > 6 || (monthsRemainder === 6 && daysPastWholeMonths > 0);
  const yearsCounted = years + (roundsUp ? 1 : 0);

  const byDays = yearsByDays(from, to);
  const basisAgrees = byDays.yearsCounted === yearsCounted;

  const salary = BigInt(salaryMonthlyPaise);
  const perYear = BigInt(daysPerYear);
  const divisor = BigInt(daysPerMonth);

  // One rounding, at the end: salary × days per year × years ÷ divisor, half away from zero.
  const numerator = salary * perYear * BigInt(yearsCounted);
  const roundedPaise = (2n * numerator + divisor) / (2n * divisor);

  // The third proviso to section 53(2): an employee on fixed term employment or a deceased employee is paid on a pro
  // rata basis. The section does not say what pro rata means, so this is a reading, not a quotation: the same fifteen
  // days and the same twenty-six day month, applied to the service as a fraction of a year. A month is one twelfth of a
  // year; the days past the last completed month are a fraction of that calendar month, so no thirty-day convention is
  // introduced. The page states the reading and prints what the rounding rule would have given beside it.
  const classEntry = EMPLOYMENT_CLASSES[employmentClass] || EMPLOYMENT_CLASSES.ordinary;
  const proRata = classEntry.yearMode === 'proportional';
  const anchorDays = new Date(Date.UTC(anchor.year, anchor.month, 0)).getUTCDate();
  const serviceMonthsNumerator = BigInt(months) * BigInt(anchorDays) + BigInt(daysPastWholeMonths);
  const serviceMonthsDenominator = BigInt(anchorDays);
  let proRataPaise = null;
  if (proRata) {
    const proNumerator = salary * perYear * serviceMonthsNumerator;
    const proDenominator = divisor * 12n * serviceMonthsDenominator;
    proRataPaise = (2n * proNumerator + proDenominator) / (2n * proDenominator);
  }
  const computedPaise = proRata ? proRataPaise : roundedPaise;

  const letter = letterPaise === null || letterPaise === undefined ? null : BigInt(letterPaise);
  let verdict = 'UNVERIFIED';
  let differencePaise = null;
  if (letter !== null) {
    differencePaise = computedPaise - letter;
    verdict = differencePaise === 0n ? 'MATCH' : 'DIFFERS';
  }

  return {
    months,
    years,
    monthsRemainder,
    daysPastWholeMonths,
    byDays,
    basisAgrees,
    roundsUp,
    yearsCounted,
    daysPerYear: perYear,
    daysPerMonth: divisor,
    salaryMonthlyPaise: salary,
    employmentClass,
    yearMode: classEntry.yearMode,
    proRata,
    proRataPaise,
    roundedPaise,
    serviceMonths: { numerator: serviceMonthsNumerator, denominator: serviceMonthsDenominator },
    computedPaise,
    letterPaise: letter,
    differencePaise,
    verdict,
  };
}

/**
 * The same years counted by days in the final year instead of by whole months.
 *
 * The scheme's rounding is stated in months ("in excess of six months"), and a reader's payslip and a payroll system
 * often count the last year in days instead. The two agree on most dates and can part on a service a few days past a
 * month boundary, so both are computed and the result says whether they agree. This is not a claim about which rule
 * governs: it is a check that the page's answer does not depend on the choice without saying so.
 */
export function yearsByDays(from, to) {
  const months = completedMonths(from, to);
  const years = Math.floor(months / 12);
  // The final partial year begins on the anniversary of the join date.
  const startYear = from.year + years;
  const anniversary = Date.UTC(startYear, from.month - 1, from.day);
  const end = Date.UTC(to.year, to.month - 1, to.day);
  const days = Math.round((end - anniversary) / 86400000);
  // Half of the year the final period falls in: 183 days in a leap year, 182.5 otherwise, and a day past half counts.
  const leap = (startYear % 4 === 0 && startYear % 100 !== 0) || startYear % 400 === 0;
  const halfDays = leap ? 183 : 182.5;
  const roundsUp = days > halfDays;
  return { years, daysInFinalYear: days, halfDays, roundsUp, yearsCounted: years + (roundsUp ? 1 : 0) };
}

/** The sentence the page prints under the figure, and the statement repeats. */
export function yearsSentence(result) {
  const service = `${result.years} year${result.years === 1 ? '' : 's'} and ${result.monthsRemainder} month${result.monthsRemainder === 1 ? '' : 's'}`;
  const days = result.daysPastWholeMonths;
  const dayPart = days > 0 ? ` and ${days} day${days === 1 ? '' : 's'}` : '';
  if (result.roundsUp) {
    if (result.monthsRemainder === 6) {
      return `Service of ${service}${dayPart}, which is more than six months in the last year, so the scheme counts ${result.yearsCounted} years.`;
    }
    return `Service of ${service}${dayPart}, and the ${result.monthsRemainder} months in the last year are more than six, so the scheme counts ${result.yearsCounted} years.`;
  }
  if (result.monthsRemainder === 0) {
    return `Service of ${service} exactly, so the scheme counts ${result.yearsCounted} year${result.yearsCounted === 1 ? '' : 's'}.`;
  }
  if (result.monthsRemainder === 6) {
    return `Service of ${service} exactly, which is not more than six months in the last year, so the scheme counts ${result.yearsCounted} year${result.yearsCounted === 1 ? '' : 's'}.`;
  }
  return `Service of ${service}${dayPart}, and the ${result.monthsRemainder} months in the last year are fewer than six, so the scheme counts ${result.yearsCounted} year${result.yearsCounted === 1 ? '' : 's'}.`;
}

/** The service as a fraction of a year, to at most two decimals, for a proportional class. */
export function serviceYearsText(result) {
  const value = Number(result.serviceMonths.numerator) / (Number(result.serviceMonths.denominator) * 12);
  return String(Math.round(value * 100) / 100);
}

/**
 * Every description of the years, composed from one place.
 *
 * The page describes the years in three places - the sentence under the figure, the rows of the years table, and the
 * statement that goes to payroll - and on the night the pro rata classes were added, four separate descriptions of the
 * rounding rule were wrong at some point, each found and patched separately. The rule is now stated once: a class says
 * whether the rounding rule governs its figure, and this function writes every sentence from that answer and the
 * numbers already computed. A new class in EMPLOYMENT_CLASSES produces correct descriptions without a sentence being
 * edited, which is the property the acceptance test checks.
 */
export function yearsDescription(result) {
  const days = result.daysPastWholeMonths;
  const dayPart = days > 0 ? ` and ${days} day${days === 1 ? '' : 's'}` : '';
  const service = `${result.years} year${result.years === 1 ? '' : 's'} and ${result.monthsRemainder} month${result.monthsRemainder === 1 ? '' : 's'}`;
  const yearsText = serviceYearsText(result);
  const roundingVerdict = result.roundsUp
    ? 'more than six months, so it counts as a year'
    : (result.monthsRemainder === 0 ? 'nothing past the last whole year, so nothing rounds' : 'not more than six months, so it does not count as a year');
  const roundingRow = ['What the last year comes to, and the rule', `${result.monthsRemainder} months and ${days} days: ${roundingVerdict}`];
  const rows = [
    ['Service in years, months and days', `${result.years} years, ${result.monthsRemainder} months, ${days} day${days === 1 ? '' : 's'}`],
    ['Months counted', String(result.months)]
  ];
  let sentence;
  if (result.yearMode === 'proportional') {
    sentence = `Service of ${service}${dayPart}, used as ${yearsText} years because this class is paid in proportion to service rather than in whole years.`;
    rows.push(['Years of service the figure uses', `${yearsText}, proportional and not rounded`]);
    // The value opens with what applies to this reader. Leading with the rounding rule's answer made a person scanning
    // the right-hand column read the wrong number for their own case before reaching the correction.
    rows.push(['Six-month rule', `These months count, because this class is paid pro rata. Counted the other way: ${result.yearsCounted} year${result.yearsCounted === 1 ? '' : 's'}.`]);
  } else {
    sentence = yearsSentence(result);
    rows.push(roundingRow);
    rows.push(['Years the scheme counts', String(result.yearsCounted)]);
  }
  return { sentence, rows, statement: sentence };
}
