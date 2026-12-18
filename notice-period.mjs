// The arithmetic of a notice period recovery on a full and final settlement.
//
// A contract asks for so many days of notice, the reader served some of them, and the settlement recovers salary for
// the difference. This module does that arithmetic in integer paise and nothing else. The notice period and the
// divisor are typed by the reader and printed back, never derived here: a statutory figure computed from our own
// constant would agree with itself and check nothing.
//
// The direction is a word, not a sign. A recovery of zero and a service in excess both mean the reader owes nothing,
// and they are not the same fact, so the result says which one happened and the page never shows a negative recovery.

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

/** A whole number of days as typed, 0 to 366. */
export function toDays(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const cleaned = String(value).trim();
  if (!/^\d{1,3}$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (n < 0 || n > 366) return null;
  return n;
}

export const DIRECTIONS = {
  RECOVER: 'recovered from you',
  NOTHING: 'nothing to recover',
  EXCESS: 'you served more notice than the contract asks for',
};

/**
 * The recovery.
 *
 * salaryMonthlyPaise: the salary the recovery is worked out on, as typed.
 * noticeDays: the notice period the contract asks for.
 * servedDays: the notice actually served.
 * divisorDays: the days in the month divisor the employer uses.
 * letterPaise: what the letter recovers, or null when the reader did not type one.
 */
export function noticeRecovery({
  salaryMonthlyPaise,
  noticeDays,
  servedDays,
  divisorDays,
  letterPaise = null,
  comparisonDivisorDays = 30,
}) {
  if (salaryMonthlyPaise === null || salaryMonthlyPaise === undefined) return null;
  if (noticeDays === null || noticeDays === undefined) return null;
  if (servedDays === null || servedDays === undefined) return null;
  if (divisorDays === null || divisorDays === undefined) return null;

  const notice = Number(noticeDays);
  const served = Number(servedDays);
  const divisor = BigInt(divisorDays);
  if (divisor === 0n) return null;

  const shortfallDays = notice - served;
  const excessDays = shortfallDays < 0 ? -shortfallDays : 0;

  // The recovery is for the days short, and it can never exceed the value of the whole notice period.
  const daysRecovered = shortfallDays > 0 ? shortfallDays : 0;
  const cappedDays = daysRecovered > notice ? notice : daysRecovered;

  const salary = BigInt(salaryMonthlyPaise);
  // salary ÷ divisor × days, with one rounding at the end: salary × days ÷ divisor, half away from zero.
  const numerator = salary * BigInt(cappedDays);
  const recoveryPaise = (2n * numerator + divisor) / (2n * divisor);

  let direction;
  if (recoveryPaise > 0n) direction = 'RECOVER';
  else if (excessDays > 0) direction = 'EXCESS';
  else direction = 'NOTHING';

  // The same days on the other divisor. 30 is not a rule: it is the divisor payroll most often uses, and the page says
  // so. Printing both is the point - one divisor is an assumption, and the reader should see what the assumption is
  // worth in rupees before deciding which one their employer applied.
  const otherDivisor = BigInt(comparisonDivisorDays);
  const comparisonPaise = otherDivisor === 0n ? null : (2n * (salary * BigInt(cappedDays)) + otherDivisor) / (2n * otherDivisor);
  const spreadPaise = comparisonPaise === null ? null : (recoveryPaise > comparisonPaise ? recoveryPaise - comparisonPaise : comparisonPaise - recoveryPaise);
  const higherAt = comparisonPaise === null ? null : (recoveryPaise === comparisonPaise ? 'EITHER' : (recoveryPaise > comparisonPaise ? 'READER' : 'COMPARISON'));

  const letter = letterPaise === null || letterPaise === undefined ? null : BigInt(letterPaise);
  let verdict = 'UNVERIFIED';
  let differencePaise = null;
  if (letter !== null) {
    differencePaise = recoveryPaise - letter;
    verdict = differencePaise === 0n ? 'MATCH' : 'DIFFERS';
  }

  return {
    noticeDays: notice,
    servedDays: served,
    divisorDays: divisor,
    shortfallDays,
    excessDays,
    daysRecovered: cappedDays,
    capped: daysRecovered > notice,
    salaryMonthlyPaise: salary,
    recoveryPaise,
    direction,
    directionWords: DIRECTIONS[direction],
    letterPaise: letter,
    differencePaise,
    verdict,
    comparisonDivisorDays: otherDivisor,
    comparisonPaise,
    spreadPaise,
    higherAt,
    reverse: letter === null ? null : reverseSolve({ salaryPaise: salary, daysShort: cappedDays, divisorDays: divisor, letterPaise: letter }),
  };
}

/**
 * Which assumption would have produced the letter's figure.
 *
 * One equation with two unknowns has a family of answers, so this does not claim to recover what the employer did. It
 * answers two narrower questions and says which of them lands on a whole number at the reader's own figures: with the
 * day count fixed, what divisor reproduces the letter (salary x days / letter); and with the divisor fixed, what day
 * count reproduces it (letter x divisor / salary). When neither is a whole number, nothing the page can say about the
 * employer's method is supported, and it says that instead.
 */
export function reverseSolve({ salaryPaise, daysShort, divisorDays, letterPaise }) {
  const salary = BigInt(salaryPaise);
  const letter = BigInt(letterPaise);
  const divisor = BigInt(divisorDays);
  const days = BigInt(daysShort);
  if (letter <= 0n || salary <= 0n || days <= 0n) return null;

  // Divisor implied by the letter, with the day count held: salary x days / letter.
  const divisorNumerator = salary * days;
  const impliedDivisorHundredths = (200n * divisorNumerator + letter) / (2n * letter);
  const impliedDivisorExact = impliedDivisorHundredths % 100n === 0n;

  // Days implied by the letter, with the divisor held: letter x divisor / salary.
  const daysNumerator = letter * divisor;
  const impliedDaysHundredths = (200n * daysNumerator + salary) / (2n * salary);
  const impliedDaysExact = impliedDaysHundredths % 100n === 0n;

  // Whole numbers, because a divisor of 26.4 days in a month is not a convention anyone uses: the useful answer is
  // "the letter implies a 26-day month" or "it implies 30 days at a 26-day month, which is not a whole number of days".
  const whole = (hundredths) => hundredths % 100n === 0n;
  return {
    impliedDivisorHundredths,
    impliedDivisorWhole: whole(impliedDivisorHundredths),
    impliedDivisorExact,
    impliedDaysHundredths,
    impliedDaysWhole: whole(impliedDaysHundredths),
    impliedDaysExact,
  };
}

/**
 * The sentence the page prints under the figure, and the statement repeats.
 *
 * voice is whose figures these are. 'reader' when they typed them; 'example' when they are the page's worked
 * example. The example cannot use the second person: "so this much is recovered from you" under a header
 * saying the figures are not the reader's settlement asserts a recovery against someone who has typed
 * nothing, and a disclaimer above a false sentence does not make the sentence true. The pronoun check is
 * the same one the first person failed: an example-state payload carries no you, your, my, I or me.
 */
export function directionSentence(result, voice = 'reader') {
  const example = voice === 'example';
  const plural = (n) => (n === 1 ? '' : 's');
  if (result.direction === 'RECOVER') {
    return example
      ? `${result.daysRecovered} day${plural(result.daysRecovered)} short of the ${result.noticeDays} the contract asks for, so that much would be recovered.`
      : `${result.daysRecovered} day${plural(result.daysRecovered)} short of the ${result.noticeDays} the contract asks for, so this much is recovered from you.`;
  }
  if (result.direction === 'EXCESS') {
    return example
      ? `${result.excessDays} day${plural(result.excessDays)} more than the ${result.noticeDays} the contract asks for ${result.excessDays === 1 ? 'was' : 'were'} served, so there is nothing to recover. This page does not work out what the employer owes for the excess.`
      : `You served ${result.excessDays} day${plural(result.excessDays)} more than the ${result.noticeDays} the contract asks for, so there is nothing to recover. This page does not work out what the employer owes you for the excess.`;
  }
  return example
    ? `The ${result.noticeDays} day${plural(result.noticeDays)} the contract asks for ${result.noticeDays === 1 ? 'was' : 'were'} served, so there is nothing to recover.`
    : `You served the ${result.noticeDays} days the contract asks for, so there is nothing to recover.`;
}
