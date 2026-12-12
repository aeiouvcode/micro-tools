// Loan payoff quote check: rebuild a lender's payoff figure from the loan's own terms and mark
// each quoted line against the arithmetic.
//
// Money is integer paise everywhere. Interest is rounded to the paise once a month, on the exact
// balance, so the JavaScript and the Python oracle can agree to the paise rather than to a float.
// The EMI itself comes from emiFor in emi.mjs, which is the same text emi-prepayment.html carries;
// the build lifts that text into the page and the crosscheck harness proves the two still match.
import { emiFor } from './emi.mjs';
import { formatMoney, roundFraction } from './settlement.mjs';

export const TOOL_URL = 'https://aeiouvcode.github.io/micro-tools/loan-payoff-quote-check.html';

/** A difference of one rupee or less is a rounding difference, not a disagreement. */
export const TOLERANCE_PAISE = 100n;

export const GST_RATES = [0, 5, 18];

/** A 'YYYY-MM-DD' input as a whole day number, or null. Pure UTC arithmetic: no timezone, no DST. */
export function dayNumber(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!m) return null;
  const year = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const ms = Date.UTC(year, month - 1, day);
  const back = new Date(ms);
  if (back.getUTCFullYear() !== year || back.getUTCMonth() !== month - 1 || back.getUTCDate() !== day) return null;
  return Math.round(ms / 86400000);
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A 'YYYY-MM-DD' input as '12 December 2026', or an empty string. */
export function monthLabel(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!m) return '';
  return Number(m[3]) + ' ' + MONTH_NAMES[Number(m[2]) - 1] + ' ' + m[1];
}


/** A day number as 'YYYY-MM-DD'. */
export function dateFromDayNumber(n) {
  const d = new Date(Number(n) * 86400000);
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
}

export function addMonths(value, months) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!m) return '';
  const year = Number(m[1]);
  const month = Number(m[2]) - 1 + Number(months);
  const day = Number(m[3]);
  const first = Date.UTC(year, month, 1);
  const probe = new Date(first);
  const daysInTarget = new Date(Date.UTC(probe.getUTCFullYear(), probe.getUTCMonth() + 1, 0)).getUTCDate();
  return dateFromDayNumber(Math.round(Date.UTC(probe.getUTCFullYear(), probe.getUTCMonth(), Math.min(day, daysInTarget)) / 86400000));
}

/** Annual rate percent, at most two decimals, as an integer in hundredths of a percent. */
export function rateMicroOf(text) {
  const cleaned = String(text).trim().replace(/%$/, '');
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, fraction = ''] = cleaned.split('.');
  const micro = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  return micro;
}

export function emiPaise(principalPaise, rateMicro, termMonths) {
  const emi = emiFor(Number(principalPaise) / 100, Number(rateMicro) / 120000, termMonths);
  return BigInt(Math.round(emi * 100));
}

/** One month's interest on the balance, monthly rests, rounded to the paise. */
export function monthlyInterestPaise(balancePaise, rateMicro) {
  return roundFraction(balancePaise * rateMicro, 120000n);
}

/** Interest for a number of days at 365 a year, rounded to the paise. */
export function dailyInterestPaise(balancePaise, rateMicro, days) {
  return roundFraction(balancePaise * rateMicro * BigInt(days), 3650000n);
}

/**
 * Balance after `emisPaid` EMIs, monthly rests, interest rounded to the paise each month.
 * `emiPaiseIn` lets the caller hold the EMI fixed (the lender's quoted EMI, or the oracle's exact
 * figure) so a schedule claim is tested on its own rather than tangled with the EMI formula.
 */
export function schedule(principalPaise, rateMicro, termMonths, emisPaid, emiPaiseIn) {
  const emi = emiPaiseIn === undefined || emiPaiseIn === null ? emiPaise(principalPaise, rateMicro, termMonths) : emiPaiseIn;
  let balance = principalPaise;
  const rows = [];
  for (let month = 1; month <= emisPaid; month += 1) {
    const interest = monthlyInterestPaise(balance, rateMicro);
    const principal = emi - interest;
    balance -= principal;
    rows.push({ month, interestPaise: interest, principalPaise: principal, balancePaise: balance });
  }
  return { emiPaise: emi, balancePaise: balance, rows };
}

export function verdictFor(diffPaise) {
  if (diffPaise === null || diffPaise === undefined) return 'cannot-check';
  return (diffPaise < 0n ? -diffPaise : diffPaise) <= TOLERANCE_PAISE ? 'match' : 'differs';
}

const VERDICT_WORD = { match: 'MATCH', differs: 'DIFFERS', 'cannot-check': 'UNVERIFIED' };

function line(key, label, quotedPaise, recomputedPaise, note) {
  const diffPaise = quotedPaise === null || recomputedPaise === null ? null : quotedPaise - recomputedPaise;
  return { key, label, quotedPaise, recomputedPaise, diffPaise, verdict: verdictFor(diffPaise), note: note || '' };
}

/**
 * The whole check. Input is already parsed: money in paise, rate in hundredths of a percent.
 * Nothing here throws for a well-formed input; a line that cannot be checked says so.
 */
export function checkQuote(input) {
  const {
    principalPaise, rateMicro, termMonths, emisPaid, emiQuotedPaise,
    daysToPayoff, basis, gstPct, hadChange,
    quotedOutstandingPaise, quotedInterestPaise, chargeLines,
    quotedChargesPaise, quotedGstPaise, quotedTotalPaise,
    payoffDateLabel = '', lastEmiDateLabel = '',
  } = input;

  const computedEmi = emiPaise(principalPaise, rateMicro, termMonths);
  const heldEmi = emiQuotedPaise && emiQuotedPaise > 0n ? emiQuotedPaise : computedEmi;
  const sched = schedule(principalPaise, rateMicro, termMonths, emisPaid, heldEmi);
  const balance = sched.balancePaise;

  const monthlyBasis = daysToPayoff > 31 ? null : monthlyInterestPaise(balance, rateMicro);
  const dailyBasis = dailyInterestPaise(balance, rateMicro, daysToPayoff);
  const chosenInterest = basis === 'monthly' ? monthlyBasis : dailyBasis;

  const lines = [];

  lines.push(line(
    'outstanding',
    'Outstanding principal',
    quotedOutstandingPaise,
    hadChange ? null : balance,
    hadChange
      ? 'This loan had a part-payment, rate reset or EMI change, so the balance after ' + emisPaid + ' EMIs cannot be rebuilt from these terms.'
      : 'Balance after ' + emisPaid + ' EMIs of ' + formatMoney(heldEmi, '₹') + '.',
  ));

  lines.push(line(
    'interest',
    'Interest to the payoff date',
    quotedInterestPaise,
    hadChange ? null : chosenInterest,
    hadChange
      ? 'Same reason: an unknown rate history changes the accrued interest.'
      : basis === 'monthly'
        ? (daysToPayoff > 31
          ? daysToPayoff + ' days since the last EMI: monthly rests cannot price a part month this long, so switch to the daily basis to check this line.'
          : 'One month\'s interest on the balance, monthly rests.')
        : daysToPayoff + ' days at 365 a year on the balance.',
  ));

  const chargeSum = chargeLines.reduce((total, item) => total + item.paise, 0n);
  const chargesRecomputed = chargeLines.length > 0 ? chargeSum : quotedChargesPaise === 0n ? 0n : null;
  lines.push(line(
    'charges',
    'Charges',
    quotedChargesPaise,
    chargesRecomputed,
    chargeLines.length === 0
      ? (quotedChargesPaise === 0n ? 'The quote has no charges.' : 'Type the charge lines from the quote to check their sum.')
      : 'The ' + chargeLines.length + ' charge line' + (chargeLines.length === 1 ? '' : 's') + ' you typed.',
  ));

  const gstRecomputed = quotedChargesPaise === null ? null : roundFraction(quotedChargesPaise * BigInt(gstPct), 100n);
  lines.push(line(
    'gst',
    'GST on charges at ' + gstPct + '%',
    quotedGstPaise,
    gstRecomputed,
    'GST is charged on the charges, not on the principal or the interest.',
  ));

  const canTotal = !hadChange && chosenInterest !== null && quotedChargesPaise !== null && quotedGstPaise !== null;
  const recomputedTotal = canTotal ? balance + chosenInterest + quotedChargesPaise + gstRecomputed : null;
  const total = line('total', 'Total demanded', quotedTotalPaise, recomputedTotal,
    hadChange ? 'Not rebuilt: the schedule could not be rebuilt.' : chosenInterest === null ? 'Not rebuilt: switch to the daily basis to price a part month this long.' : 'Recheck of the lines above, on the basis you picked.');

  // The quote's own arithmetic: its stated components against its stated total. This runs even
  // when the schedule cannot be rebuilt, because it needs nothing but the quote itself.
  const componentSum = (quotedOutstandingPaise || 0n) + (quotedInterestPaise || 0n) + (quotedChargesPaise || 0n) + (quotedGstPaise || 0n);
  const sumDiff = quotedTotalPaise === null ? null : quotedTotalPaise - componentSum;
  const sumCheck = {
    componentSumPaise: componentSum,
    quotedTotalPaise,
    diffPaise: sumDiff,
    verdict: verdictFor(sumDiff),
  };

  // The date the quote's interest runs to, back-solved. Daily basis only: monthly rests carry no day count.
  let implied = null;
  if (!hadChange && basis === 'daily' && quotedInterestPaise !== null && balance > 0n && rateMicro > 0n) {
    const dayPaise = dailyInterestPaise(balance, rateMicro, 1);
    if (dayPaise > 0n) {
      // Recovered by matching, not dividing: division of a rounded paise figure lands a day short about half the time.
      const rough = Number((quotedInterestPaise * 3650000n) / (balance * rateMicro));
      let impliedDays = null;
      let bestGap = null;
      for (let candidate = Math.max(0, rough - 2); candidate <= rough + 2; candidate += 1) {
        const gap = dailyInterestPaise(balance, rateMicro, candidate) - quotedInterestPaise;
        const magnitude = gap < 0n ? -gap : gap;
        if (bestGap === null || magnitude < bestGap || (magnitude === bestGap && candidate === rough)) {
          bestGap = magnitude;
          impliedDays = candidate;
        }
        if (magnitude === 0n) { impliedDays = candidate; bestGap = 0n; break; }
      }
      const startDay = dayNumber(input.lastEmiDate);
      if (startDay !== null && impliedDays >= 0 && impliedDays <= 400) {
        const impliedDate = dateFromDayNumber(startDay + impliedDays);
        const nextEmiDate = addMonths(input.lastEmiDate, 1);
        implied = {
          days: impliedDays,
          date: impliedDate,
          dateLabel: monthLabel(impliedDate),
          nextEmiDate,
          nextEmiLabel: monthLabel(nextEmiDate),
          isNextEmiDate: Boolean(nextEmiDate) && impliedDate === nextEmiDate,
          isPayoffDate: Boolean(input.payoffDate) && impliedDate === input.payoffDate,
          dayCountFromQuote: impliedDays,
        };
      }
    }
  }

  const result = {
    ok: true,
    emi: { quotedPaise: emiQuotedPaise, computedPaise: computedEmi, heldPaise: heldEmi },
    rateMicro,
    payoffDate: input.payoffDate || '',
    lastEmiDate: input.lastEmiDate || '',
    implied,
    balancePaise: balance,
    days: daysToPayoff,
    basis,
    basisInfo: { monthlyPaise: monthlyBasis, dailyPaise: dailyBasis, chosenPaise: chosenInterest },
    gstPct,
    hadChange: Boolean(hadChange),
    payoffDateLabel,
    lastEmiDateLabel,
    chargeLines,
    lines,
    total,
    sumCheck,
    statements: { text: '' },
  };
  result.statements.text = statementText(result, input);
  return result;
}

function direction(diffPaise) {
  if (diffPaise === null || diffPaise === 0n) return '';
  return diffPaise > 0n ? 'the quote is higher' : 'the quote is lower';
}

const VERDICT_QUESTION = {
  outstanding: 'which EMI amount and which monthly rounding the lender used to reach that balance',
  interest: 'which day-count basis and which payoff date the lender used for the interest',
  charges: 'which charge lines make up that total, item by item',
  gst: 'how GST was applied to the charges',
  total: 'how the total was arrived at, given the lines above',
};

/** The letter to the lender: both dates, the difference, and a question. See loan-payoff-letter-PRE-REGISTRATION.md. */
export function payoffMessage(result, input = {}) {
  const c = '₹';
  const out = [];
  const payoffLabel = result.payoffDateLabel || monthLabel(result.payoffDate) || 'the payoff date I asked for';
  const lastEmiLabel = result.lastEmiDateLabel || monthLabel(result.lastEmiDate) || '';
  const interestLine = (result.lines || []).find((l) => l.key === 'interest') || null;
  const implied = result.implied;

  out.push('Subject: my loan payoff quote' + (payoffLabel ? ', payoff on ' + payoffLabel : ''));
  out.push('');
  out.push('Hello,');
  out.push('');
  out.push('I asked for a payoff figure for ' + payoffLabel + (lastEmiLabel ? ', with my last EMI paid on ' + lastEmiLabel : '') + '.');

  if (result.hadChange) {
    out.push('');
    out.push('Because this loan has had a part-payment, a rate reset or an EMI change, I cannot rebuild the balance or the accrued interest from the terms I hold, so I am not disputing any figure. I would like to understand the ones I cannot check.');
    out.push('');
    out.push('Could you send the outstanding principal and the interest to ' + payoffLabel + ' separately, with the day count the interest covers?');
    out.push('');
    out.push('Thank you,');
    return out.join('\n');
  }

  if (!interestLine || interestLine.quotedPaise === null || interestLine.quotedPaise === undefined) {
    out.push('');
    out.push('The quote does not state the interest separately from the other charges, so I cannot tell which part of it is interest for the period.');
    out.push('');
    out.push('Could you send the interest to ' + payoffLabel + ' as its own line, with the day count it covers?');
    out.push('');
    out.push('Thank you,');
    return out.join('\n');
  }

  const quoted = interestLine.quotedPaise;
  const computed = interestLine.recomputedPaise;

  if (implied && implied.isPayoffDate) {
    out.push('');
    out.push('The interest in the quote, ' + formatMoney(quoted, c) + ', is what ' + result.days + ' days from the last EMI comes to at the rate on the loan, so it matches the payoff date I asked for. No change needed on that line.');
    out.push('');
    out.push('Could you confirm the day count used, so I can check the next quote against it?');
    out.push('');
    out.push('Thank you,');
    return out.join('\n');
  }

  if (implied && !implied.isPayoffDate) {
    const diff = computed === null || computed === undefined ? null : quoted - computed;
    out.push('');
    out.push('The interest in the quote is ' + formatMoney(quoted, c) + ', which is what ' + implied.days + ' days from the last EMI comes to, that is to ' + implied.dateLabel + '.');
    if (diff !== null) {
      out.push('');
      out.push('The payoff date I asked for is ' + payoffLabel + ', which is ' + result.days + ' days from the last EMI. At the rate on the loan those ' + result.days + ' days come to ' + formatMoney(computed, c) + ', a difference of ' + formatMoney(diff < 0n ? -diff : diff, c) + '.');
    }
    if (implied.isNextEmiDate) {
      out.push('');
      out.push('The date the quoted interest runs to is my next EMI date (' + implied.nextEmiLabel + '), rather than the payoff date I asked for.');
    }
    out.push('');
    out.push('Could you confirm which date the interest was calculated to, and reissue the quote to ' + payoffLabel + ' if it was run to ' + implied.dateLabel + '?');
    out.push('');
    out.push('Thank you,');
    return out.join('\n');
  }

  out.push('');
  out.push('I could not work out which date the interest in the quote runs to, because it does not match a day count I can recover from the balance and the rate on the loan.');
  out.push('');
  out.push('Could you confirm the day count the interest covers, and the date it was calculated to?');
  out.push('');
  out.push('Thank you,');
  return out.join('\n');
}

export function statementText(result, input = {}) {
  const out = [];
  out.push('Loan payoff quote check');
  out.push(TOOL_URL);
  out.push('');
  const rateText = input.rateText ? String(input.rateText) : (Number(input.rateMicro || 0n) / 100).toFixed(2);
  out.push('Loan: ' + formatMoney(input.principalPaise || 0n, '₹') + ' at ' + rateText + '% a year for ' + (input.termMonths || 0) + ' months, ' + (input.emisPaid || 0) + ' EMIs paid.');
  if (result.payoffDateLabel) out.push('Payoff date: ' + result.payoffDateLabel + (result.lastEmiDateLabel ? ', ' + result.days + ' days after the last EMI on ' + result.lastEmiDateLabel + '.' : '.'));
  out.push('Recheck basis: ' + (result.basis === 'monthly' ? 'monthly rests' : 'daily at 365') + '.');
  out.push('');
  for (const item of result.lines) {
    const parts = [item.label + ':'];
    parts.push('quoted ' + (item.quotedPaise === null ? 'not given' : formatMoney(item.quotedPaise, '₹')));
    parts.push('rechecked ' + (item.recomputedPaise === null ? 'cannot check' : formatMoney(item.recomputedPaise, '₹')));
    if (item.diffPaise !== null) parts.push('difference ' + formatMoney(item.diffPaise, '₹') + (direction(item.diffPaise) ? ' (' + direction(item.diffPaise) + ')' : ''));
    parts.push(VERDICT_WORD[item.verdict]);
    out.push(parts.join(', '));
    if (item.verdict === 'cannot-check' && item.note) out.push('  ' + item.note);
  }
  const t = result.total;
  out.push('Total demanded: quoted ' + (t.quotedPaise === null ? 'not given' : formatMoney(t.quotedPaise, '₹')) + ', rechecked ' + (t.recomputedPaise === null ? 'cannot check' : formatMoney(t.recomputedPaise, '₹')) + (t.diffPaise !== null ? ', difference ' + formatMoney(t.diffPaise, '₹') : '') + ', ' + VERDICT_WORD[t.verdict] + '.');
  out.push('');
  const s = result.sumCheck;
  if (s.quotedTotalPaise === null) {
    out.push('The quote\'s own lines were not checked against its total: type the total the lender asked for.');
  } else {
    out.push('The quote\'s own lines add up to ' + formatMoney(s.componentSumPaise, '₹') + ' against a stated total of ' + formatMoney(s.quotedTotalPaise, '₹') + ': ' + (s.verdict === 'match' ? 'MATCH' : VERDICT_WORD[s.verdict] + ' by ' + formatMoney(s.diffPaise, '₹')) + '.');
  }
  const questions = [];
  for (const item of result.lines.concat([result.total])) {
    if (item.verdict !== 'differs') continue;
    questions.push('- ' + item.label + ': the quote is ' + formatMoney(item.diffPaise < 0n ? -item.diffPaise : item.diffPaise, '₹') + ' ' + (item.diffPaise > 0n ? 'above' : 'below') + ' the figure on the loan\'s own terms. Please confirm ' + VERDICT_QUESTION[item.key] + '.');
  }
  if (questions.length) {
    out.push('');
    out.push('Questions the differences raise:');
    for (const question of questions) out.push(question);
  }
  out.push('');
  out.push('The recheck uses the loan terms typed in: monthly rests, interest rounded to the paise each month, EMI rounded to the paise. It is arithmetic on those terms, not advice, and not a statement that any charge is wrong. A lender may use a different day-count or rounding basis, or the loan may have had a part-payment or rate change this check was not told about.');
  return out.join('\n');
}
