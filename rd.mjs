// Recurring deposit maturity engine: one instalment a month, each earning from its own deposit date
// to maturity, compounded quarterly on completed quarters with the stub months on simple interest,
// then tax at source on the interest and a comparison with what the bank credited.
//
// Money is integer paise everywhere and the rate is carried in hundredths of a percent, so the
// JavaScript and the Python oracle agree to the paise. The tax function, the tolerance and the
// verdict vocabulary are imported from deposit.mjs rather than written again: two names for one
// rule is how a fork starts.
import { rateMicroOf } from './payoff.mjs';
import { formatMoney, roundFraction } from './settlement.mjs';
import { tdsPaise, verdictFor, TOLERANCE_PAISE } from './deposit.mjs';

export { rateMicroOf, tdsPaise, verdictFor, TOLERANCE_PAISE };

export const TOOL_URL = 'https://aeiouvcode.github.io/micro-tools/recurring-deposit-maturity-check.html';

/** One instalment at maturity: completed quarters compounded, the remaining months on simple interest. */
export function instalmentValue(amountPaise, rateMicro, months) {
  const quarters = Math.floor(months / 3);
  const stub = months - quarters * 3;
  let balance = amountPaise;
  for (let q = 0; q < quarters; q += 1) {
    balance = roundFraction(balance * (40000n + rateMicro), 40000n);
  }
  if (stub > 0) {
    balance = roundFraction(balance * (120000n + rateMicro * BigInt(stub)), 120000n);
  }
  return balance;
}

/** The figure a bank gets by paying simple interest throughout. Shown, never called correct. */
export function instalmentValueSimple(amountPaise, rateMicro, months) {
  return roundFraction(amountPaise * (120000n + rateMicro * BigInt(months)), 120000n);
}

/** Both conventions over the whole schedule, and what was actually paid in. */
export function rdTotals(amountPaise, rateMicro, instalments) {
  let stated = 0n;
  let simple = 0n;
  for (let k = 1; k <= instalments; k += 1) {
    const months = instalments - k + 1;
    stated += instalmentValue(amountPaise, rateMicro, months);
    simple += instalmentValueSimple(amountPaise, rateMicro, months);
  }
  const deposited = amountPaise * BigInt(instalments);
  return {
    statedPaise: stated,
    simplePaise: simple,
    depositedPaise: deposited,
    statedInterestPaise: stated - deposited,
    simpleInterestPaise: simple - deposited,
  };
}

/**
 * Which convention the credited figure is consistent with, within the same one-rupee tolerance the
 * verdicts use. 'neither' means the difference stands as a question.
 */
export function conventionFor(creditedPaise, statedMaturityPaise, simpleMaturityPaise) {
  if (creditedPaise === null || creditedPaise === undefined) return 'unknown';
  const gap = (a, b) => (a - b < 0n ? b - a : a - b);
  if (gap(creditedPaise, statedMaturityPaise) <= TOLERANCE_PAISE) return 'stated';
  if (gap(creditedPaise, simpleMaturityPaise) <= TOLERANCE_PAISE) return 'simple';
  return 'neither';
}

/**
 * The recheck. `refuse` is a list of reasons the maturity cannot be rebuilt; any of them makes every
 * money line UNVERIFIED with no number, because a wrong figure would put a difference on a credit
 * that is correct.
 */
export function checkRecurringDeposit(input) {
  const {
    amountPaise, rateMicro, instalments, tdsPct, creditedPaise,
    quotedInterestPaise = null, quotedTdsPaise = null, refuse = [],
  } = input;
  const refuses = refuse.filter(Boolean);
  if (refuses.length > 0) {
    return {
      ok: true, refused: true, reasons: refuses,
      lines: [
        { key: 'deposited', label: 'Instalments paid in', quotedPaise: null, recomputedPaise: null, diffPaise: null, verdict: 'cannot-check', note: refuses[0] },
        { key: 'interest', label: 'Interest to maturity', quotedPaise: null, recomputedPaise: null, diffPaise: null, verdict: 'cannot-check', note: 'Not rebuilt.' },
        { key: 'tds', label: 'Tax deducted at source', quotedPaise: null, recomputedPaise: null, diffPaise: null, verdict: 'cannot-check', note: 'Not rebuilt.' },
        { key: 'maturity', label: 'Maturity value', quotedPaise: null, recomputedPaise: null, diffPaise: null, verdict: 'cannot-check', note: 'No verdict: the terms cannot produce a figure.' },
      ],
      total: { key: 'maturity', label: 'Maturity value', quotedPaise: null, recomputedPaise: null, diffPaise: null, verdict: 'cannot-check' },
      sumCheck: { componentSumPaise: null, quotedTotalPaise: null, diffPaise: null, verdict: 'cannot-check' },
      basis: { statedPaise: null, simplePaise: null, gapPaise: null },
      convention: 'unknown',
    };
  }

  const totals = rdTotals(amountPaise, rateMicro, instalments);
  const tax = tdsPaise(totals.statedInterestPaise, tdsPct);
  const maturity = totals.statedPaise - tax;
  const simpleTax = tdsPaise(totals.simpleInterestPaise, tdsPct);
  const simpleMaturity = totals.simplePaise - simpleTax;

  const line = (key, label, quoted, recomputed, note) => {
    const diff = quoted === null || recomputed === null ? null : quoted - recomputed;
    return { key, label, quotedPaise: quoted, recomputedPaise: recomputed, diffPaise: diff, verdict: verdictFor(diff), note: note || '' };
  };

  const lines = [
    line('deposited', 'Instalments paid in', null, totals.depositedPaise, `${instalments} instalments of the amount you typed.`),
    line('interest', 'Interest to maturity', quotedInterestPaise, totals.statedInterestPaise, 'Each instalment earns from its own date: completed quarters compounded, the stub months on simple interest.'),
    line('tds', 'Tax deducted at source', quotedTdsPaise, tax, `At the ${tdsPct}% you gave. The page does not model your tax position.`),
    line('maturity', 'Maturity value', creditedPaise, maturity, 'Instalments plus interest, less tax at source.'),
  ];

  const componentSum = totals.depositedPaise + totals.statedInterestPaise - tax;
  const sumDiff = creditedPaise === null ? null : creditedPaise - componentSum;

  return {
    ok: true, refused: false, reasons: [],
    lines,
    total: lines[3],
    sumCheck: { componentSumPaise: componentSum, quotedTotalPaise: creditedPaise, diffPaise: sumDiff, verdict: verdictFor(sumDiff) },
    basis: { statedPaise: maturity, simplePaise: simpleMaturity, gapPaise: simpleMaturity - maturity },
    convention: conventionFor(creditedPaise, maturity, simpleMaturity),
    interestPaise: totals.statedInterestPaise,
    tdsPaise: tax,
    maturityPaise: maturity,
    depositedPaise: totals.depositedPaise,
  };
}

/** The figure a difference is measured in, unsigned, so a statement never prints a minus sign. */
function amount(paise) {
  const value = paise < 0n ? -paise : paise;
  return formatMoney(value, '₹');
}

/** The statement the reader sends to the branch: what they typed and what the arithmetic derives. */
/**
 * The letter to the branch. The statement is the record; this is the message, and the branch has not seen
 * the page, so every figure is written out in it. It is built from the same result and the same formatters
 * as the statement, so a figure cannot appear in the letter that the statement does not carry - the
 * standing tenth prediction - and the wording never asserts that the bank is wrong: a gap is a convention
 * difference until the bank says otherwise.
 */
export function rdMessage(result, meta = {}) {
  if (!result || result.refused) return '';
  const c = '\u20b9';
  const out = [];
  out.push('Subject: the maturity value of my recurring deposit');
  out.push('');
  out.push('Hello,');
  out.push('');
  if (meta.terms) out.push(meta.terms.charAt(0).toUpperCase() + meta.terms.slice(1) + '.');
  out.push('');
  const maturity = (result.lines || []).find((l) => l.key === 'maturity') || null;
  const credited = maturity && maturity.quotedPaise !== null ? formatMoney(maturity.quotedPaise, c) : null;
  if (credited) out.push('The passbook shows ' + credited + ' at maturity.');
  out.push('Working each instalment to maturity under the rule the account states, compounded quarterly with the months after the last completed quarter on simple interest, the total comes to ' + formatMoney(result.basis.statedPaise, c) + '.');
  out.push('Simple interest throughout would give ' + formatMoney(result.basis.simplePaise, c) + ', and the two differ by ' + amount(result.basis.gapPaise) + ' on these terms.');
  out.push('');
  if (result.convention === 'stated') {
    out.push('That agrees with the credited value within one rupee.');
    out.push('');
    out.push('Could you confirm the convention and the day count the bank applies at maturity, so I can check the next deposit against the same basis?');
  } else if (result.convention === 'simple') {
    out.push('That is a different convention rather than a different answer: the credited figure agrees with simple interest throughout.');
    out.push('');
    out.push('Could you confirm that the bank applies simple interest throughout rather than compounding quarterly, and the day count it uses?');
  } else {
    out.push('The credited value is ' + amount(result.total.diffPaise) + ' ' + (result.total.diffPaise > 0n ? 'above' : 'below') + ' the stated convention, and it does not match simple interest either.');
    out.push('');
    out.push('Could you confirm which convention and which day count produced the credited figure, so I can check it against them?');
  }
  out.push('');
  // The letter asks the recipient to confirm the figures, so it gives them the working. One sentence rather
  // than a bare URL after the signature, which would read as a footer. Decided 18 December for the move-out
  // letter (ledger-runs/DECISION-2026-12-18-letter-reference.md) and applied to every page whose letter asks for
  // confirmation: a tool that asks someone to confirm a number and will not show them the number is the same
  // defect on one page or seven. THIS FILE IS THE SOURCE - the page is generated from it by tests/build-*.mjs.
  out.push('');
  out.push(`The working is at https://aeiouvcode.github.io/micro-tools/recurring-deposit-maturity-check.html if you want to check any line.`);
  out.push('Thank you,');
  return out.join('\n');
}

export function rdStatementText(result, meta = {}) {
  const out = [];
  out.push('Recurring deposit maturity check');
  if (meta.terms) out.push(meta.terms);
  if (meta.dates) out.push(meta.dates);
  if (meta.tdsLabel) out.push('Tax at source: ' + meta.tdsLabel);
  out.push('');
  if (result.refused) {
    for (const item of result.lines) out.push(`${item.label}: not checked`);
    out.push('');
    out.push('Why: ' + result.reasons.join(' '));
  } else {
    for (const item of result.lines) {
      if (item.key === 'deposited') {
        out.push(`${item.label}: ${formatMoney(item.recomputedPaise, '₹')}`);
        continue;
      }
      if (item.quotedPaise === null) {
        out.push(`${item.label}: not shown on the passbook; the arithmetic gives ${formatMoney(item.recomputedPaise, '₹')}`);
        continue;
      }
      const verdict = item.verdict === 'match' ? 'MATCH' : item.verdict === 'differs' ? 'DIFFERS ' + amount(item.diffPaise) : 'UNVERIFIED';
      out.push(`${item.label}: passbook ${formatMoney(item.quotedPaise, '₹')}, arithmetic ${formatMoney(item.recomputedPaise, '₹')}, ${verdict}`);
    }
    out.push('');
    out.push(`Compounded quarterly per instalment with the stub months on simple interest: ${formatMoney(result.basis.statedPaise, '₹')}. Simple interest throughout: ${formatMoney(result.basis.simplePaise, '₹')}. The two differ by ${amount(result.basis.gapPaise)} on these terms.`);
    out.push('');
    if (result.convention === 'stated') {
      out.push('The credited maturity value agrees with the stated convention within one rupee.');
    } else if (result.convention === 'simple') {
      out.push('The credited maturity value agrees with the simple-interest convention, not with the one this page computes with. That is a different convention, not a different answer.');
    } else {
      out.push(`The credited maturity value is ${amount(result.total.diffPaise)} ${result.total.diffPaise > 0n ? 'above' : 'below'} the stated convention, and it does not match the simple-interest convention either.`);
    }
    out.push('');
    out.push('This compares your credit against one stated convention. A difference means your bank used a different one: banks differ on stub-period interest, on whether the last quarter compounds, on rounding at the paise or the rupee, and on when tax at source is deducted. Ask them which convention and which day count produced the figure.');
  }
  out.push('');
  out.push(TOOL_URL);
  return out.join('\n');
}
