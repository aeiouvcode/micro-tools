// Deposit maturity check engine: quarterly compounding on the exact balance, tax at source on the
// interest, and the comparison with what the bank credited.
//
// Money is integer paise. Interest is rounded to the paise once a quarter, on the exact balance, so
// the JavaScript and the Python oracle agree to the paise rather than to a float. The rate is
// carried in hundredths of a percent (rateMicro) for the same reason.
import { rateMicroOf } from './payoff.mjs';
import { formatMoney, roundFraction } from './settlement.mjs';

export { rateMicroOf };

export const TOOL_URL = 'https://aeiouvcode.github.io/micro-tools/deposit-maturity-check.html';
export const TOLERANCE_PAISE = 100n;
export const TDS_RATES = [0, 10, 20];

/** One quarter's growth, rounded to the paise: balance x (1 + rate/400). */
export function quarterGrowth(balancePaise, rateMicro) {
  return roundFraction(balancePaise * (40000n + rateMicro), 40000n);
}

/** Value after `quarters` quarters, interest rounded to the paise each quarter (the stated rule). */
export function valuePerQuarter(principalPaise, rateMicro, quarters) {
  let balance = principalPaise;
  for (let q = 0; q < quarters; q += 1) balance = quarterGrowth(balance, rateMicro);
  return balance;
}

/** Value with rounding only at maturity, which some banks use. Shown, never presented as correct. */
export function valueAtMaturityOnly(principalPaise, rateMicro, quarters) {
  const factor = (40000n + rateMicro) ** BigInt(quarters);
  const scale = 40000n ** BigInt(quarters);
  return roundFraction(principalPaise * factor, scale);
}

/** Tax at source on the interest, at the rate the reader gives. Never assumed. */
export function tdsPaise(interestPaise, tdsPct) {
  return roundFraction(interestPaise * BigInt(tdsPct), 100n);
}

export function verdictFor(diffPaise) {
  if (diffPaise === null || diffPaise === undefined) return 'cannot-check';
  return (diffPaise < 0n ? -diffPaise : diffPaise) <= TOLERANCE_PAISE ? 'match' : 'differs';
}

/**
 * The recheck. `refuse` is a list of reasons the maturity cannot be rebuilt (premature closure,
 * rate change, loan-backed, no tax rate given, tax given as an amount rather than a rate); any of
 * them makes every money line UNVERIFIED with no number, because a wrong figure here would put a
 * DIFFERS on a credit that is correct.
 */
export function checkDeposit(input) {
  const {
    principalPaise, rateMicro, quarters, tdsPct, creditedPaise,
    quotedInterestPaise = null, quotedTdsPaise = null, refuse = [],
  } = input;
  const refuses = refuse.filter(Boolean);
  if (refuses.length > 0) {
    return {
      ok: true, refused: true, reasons: refuses,
      lines: [
        { key: 'principal', label: 'Principal', quotedPaise: null, recomputedPaise: null, diffPaise: null, verdict: 'cannot-check', note: refuses[0] },
        { key: 'interest', label: 'Interest to maturity', quotedPaise: null, recomputedPaise: null, diffPaise: null, verdict: 'cannot-check', note: 'Not rebuilt.' },
        { key: 'tds', label: 'Tax deducted at source', quotedPaise: null, recomputedPaise: null, diffPaise: null, verdict: 'cannot-check', note: 'Not rebuilt.' },
        { key: 'maturity', label: 'Maturity value', quotedPaise: null, recomputedPaise: null, diffPaise: null, verdict: 'cannot-check', note: 'No verdict: the terms cannot produce a figure.' },
      ],
      total: { key: 'maturity', label: 'Maturity value', quotedPaise: null, recomputedPaise: null, diffPaise: null, verdict: 'cannot-check' },
      sumCheck: { componentSumPaise: null, quotedTotalPaise: null, diffPaise: null, verdict: 'cannot-check' },
      basis: { perQuarterPaise: null, atMaturityPaise: null },
    };
  }

  const perQuarter = valuePerQuarter(principalPaise, rateMicro, quarters);
  const interestAtMaturity = perQuarter - principalPaise;
  if (tdsPct === null) {
    // The rate at source was declared absent rather than given. Nothing is assumed: the interest is
    // still rebuilt, and the credit is read backwards to say what tax it implies.
    const impliedTax = principalPaise + interestAtMaturity - creditedPaise;
    const share = interestAtMaturity > 0n ? Number((impliedTax * 10000n) / interestAtMaturity) / 100 : null;
    const named = impliedTax <= TOLERANCE_PAISE ? 'nil'
      : share === null ? 'a share of the interest'
      : Math.abs(share - 10) <= 0.1 ? '10% of the interest'
      : Math.abs(share - 20) <= 0.1 ? '20% of the interest'
      : 'no rate this page knows (' + share.toFixed(2) + '% of the interest)';
    const interestDiff = quotedInterestPaise === null ? null : quotedInterestPaise - interestAtMaturity;
    const linesAbsent = [
      { key: 'principal', label: 'Principal', quotedPaise: principalPaise, recomputedPaise: principalPaise, diffPaise: 0n, verdict: 'match', note: 'The amount deposited.' },
      { key: 'interest', label: 'Interest to maturity', quotedPaise: quotedInterestPaise, recomputedPaise: interestAtMaturity, diffPaise: interestDiff, verdict: quotedInterestPaise === null ? 'absent' : verdictFor(interestDiff), note: `${quarters} quarters, interest rounded to the paise each quarter.` },
      { key: 'tds', label: 'Tax deducted at source', quotedPaise: quotedTdsPaise, recomputedPaise: null, diffPaise: null, verdict: quotedTdsPaise === null ? 'absent' : verdictFor(quotedTdsPaise - impliedTax), note: 'The rate at source is not on the receipt, so the page does not assume one.' },
      { key: 'maturity', label: 'Maturity value', quotedPaise: creditedPaise, recomputedPaise: principalPaise + interestAtMaturity - impliedTax, diffPaise: 0n, verdict: 'cannot-check', note: 'The credit implies tax of ' + amount(impliedTax) + ', which is ' + named + '.' },
    ];
    return {
      ok: true, refused: false, reasons: [], taxAbsent: true, impliedTaxPaise: impliedTax, impliedShare: share,
      lines: linesAbsent,
      total: linesAbsent[3],
      sumCheck: { componentSumPaise: null, quotedTotalPaise: creditedPaise, diffPaise: null, verdict: 'cannot-check' },
      basis: { perQuarterPaise: perQuarter, atMaturityPaise: valueAtMaturityOnly(principalPaise, rateMicro, quarters) },
      interestPaise: interestAtMaturity,
      tdsPaise: null,
      maturityPaise: null,
    };
  }
  const atMaturity = valueAtMaturityOnly(principalPaise, rateMicro, quarters);
  const interest = perQuarter - principalPaise;
  const tax = tdsPaise(interest, tdsPct);
  const maturity = perQuarter - tax;

  const line = (key, label, quoted, recomputed, note) => {
    const diff = quoted === null || recomputed === null ? null : quoted - recomputed;
    // A line the document did not state is an absence, not a verdict: it has no figure to disagree with.
    const verdict = quoted === null && recomputed !== null ? 'absent' : verdictFor(diff);
    return { key, label, quotedPaise: quoted, recomputedPaise: recomputed, diffPaise: diff, verdict, note: note || '' };
  };

  const lines = [
    line('principal', 'Principal', principalPaise, principalPaise, 'The amount deposited.'),
    line('interest', 'Interest to maturity', quotedInterestPaise, interest, `${quarters} quarters, interest rounded to the paise each quarter.`),
    line('tds', 'Tax deducted at source', quotedTdsPaise, tax, `At the ${tdsPct}% you gave. The page does not model your tax position.`),
    line('maturity', 'Maturity value', creditedPaise, maturity, 'Principal plus interest, less tax at source.'),
  ];

  // The statement's own identity: principal + interest - tax must equal the maturity value.
  const componentSum = principalPaise + interest - tax;
  const sumDiff = creditedPaise === null ? null : creditedPaise - componentSum;

  return {
    ok: true, refused: false, reasons: [],
    lines,
    total: lines[3],
    sumCheck: { componentSumPaise: componentSum, quotedTotalPaise: creditedPaise, diffPaise: sumDiff, verdict: verdictFor(sumDiff) },
    basis: { perQuarterPaise: perQuarter, atMaturityPaise: atMaturity },
    interestPaise: interest,
    tdsPaise: tax,
    maturityPaise: maturity,
  };
}

/** The annual rate a gross maturity implies, compounded quarterly, in percent. */
export function impliedRatePercent(grossPaise, principalPaise, quarters) {
  if (!quarters || quarters <= 0 || principalPaise <= 0n || grossPaise <= 0n) return null;
  const ratio = Number(grossPaise) / Number(principalPaise);
  const rate = (Math.pow(ratio, 1 / quarters) - 1) * 4 * 100;
  return Number.isFinite(rate) ? rate : null;
}

const pp = (rate) => (rate === null ? '—' : rate.toFixed(2) + '%');

/**
 * The letter to the branch. One receipt, the amount credited, the amount the receipt's own terms rebuild,
 * the difference in rupees, and the rate the credit implies stated twice - before and after tax at source -
 * because the same credit implies a lower rate before tax than after it, and the page must not pick one and
 * call it the bank's rate. See deposit-letter-PRE-REGISTRATION.md.
 */
export function depositMessage(result, meta = {}) {
  const c = '₹';
  const out = [];
  const maturity = (result.lines || []).find((l) => l.key === 'maturity') || null;
  const interest = (result.lines || []).find((l) => l.key === 'interest') || null;
  const principal = meta.principalPaise || null;
  const quarters = meta.quarters || null;
  const ratePercent = meta.rateMicro ? Number(meta.rateMicro) / 100 : null;
  const credited = maturity && maturity.quotedPaise != null ? maturity.quotedPaise : null;

  out.push('Subject: the maturity value of my fixed deposit');
  out.push('');
  out.push('Hello,');
  out.push('');

  if (result.refused) {
    out.push('I am checking the amount credited at maturity on my fixed deposit, and I cannot work the figure out from the receipt: ' + (result.reasons && result.reasons[0] ? result.reasons[0] : 'the terms on the receipt do not settle it.'));
    out.push('');
    out.push('Could you send the maturity statement for the deposit, with the rate applied and the quarters it was applied for?');
    out.push('');
    out.push('Thank you,');
    return out.join('\n');
  }

  if (result.taxAbsent) {
    out.push('I am checking the amount credited at maturity on my fixed deposit. The credit is ' + formatMoney(credited === null ? 0n : credited, c) + ', and on the receipt\'s own terms the interest to maturity is ' + formatMoney(interest && interest.recomputedPaise ? interest.recomputedPaise : 0n, c) + '.');
    out.push('');
    out.push('The receipt does not show the tax deducted, so I can only say that the credit implies tax of ' + amount(result.impliedTaxPaise || 0n) + ', which is ' + (result.impliedShare === null ? 'a share of the interest I cannot name' : result.impliedShare.toFixed(2) + '% of the interest') + '.');
    out.push('');
    out.push('Could you confirm the tax deducted at source and the rate it was applied at, so I can check the credit against it?');
    out.push('');
    out.push('Thank you,');
    return out.join('\n');
  }

  const rebuilt = maturity && maturity.recomputedPaise != null ? maturity.recomputedPaise : null;
  const difference = credited !== null && rebuilt !== null ? credited - rebuilt : null;
  const beforeTax = credited !== null && principal ? impliedRatePercent(credited, principal, quarters) : null;
  const grossAfterTax = credited !== null && result.tdsPaise != null ? credited + result.tdsPaise : null;
  const afterTax = grossAfterTax !== null && principal ? impliedRatePercent(grossAfterTax, principal, quarters) : null;

  if (difference !== null && difference === 0n) {
    out.push('I am checking the amount credited at maturity on my fixed deposit, and it matches the receipt\'s own terms: ' + formatMoney(credited, c) + ' against ' + formatMoney(rebuilt, c) + ' rebuilt from ' + (ratePercent === null ? 'the rate on the receipt' : pp(ratePercent) + ' for ' + quarters + ' quarters') + '.');
    out.push('');
    out.push('Could you confirm how the interest is compounded and rounded, so I can check the next deposit against the same basis?');
    out.push('');
    out.push('Thank you,');
    return out.join('\n');
  }

  out.push('I am checking the amount credited at maturity on my fixed deposit. The bank credited ' + formatMoney(credited === null ? 0n : credited, c) + '.');
  if (rebuilt !== null) {
    out.push('');
    out.push('On the receipt\'s own terms - ' + formatMoney(principal || 0n, c) + ' at ' + (ratePercent === null ? 'the rate stated' : pp(ratePercent)) + ' for ' + quarters + ' quarters, compounded quarterly - the maturity value comes to ' + formatMoney(rebuilt, c) + (difference === null ? '' : ', a difference of ' + amount(difference)) + '.');
  }
  if (beforeTax !== null || afterTax !== null) {
    out.push('');
    // The letter stands on its own: the bank never saw the page, so the tax rate is named rather than called
    // "the rate I gave". Anything the recipient cannot see has to be written out.
    const tdsLabel = meta.tdsPct === null || meta.tdsPct === undefined ? 'the rate at source' : Number(meta.tdsPct) + ' per cent';
    out.push('Read backwards, the credit is what ' + pp(beforeTax) + ' a year would give if nothing was deducted at source, and what ' + pp(afterTax) + ' a year would give with tax deducted at source at ' + tdsLabel + '. ' + (ratePercent === null ? '' : 'The rate on the receipt is ' + pp(ratePercent) + '.'));
  }
  out.push('');
  out.push('I may have the compounding or the tax treatment wrong. Could you confirm the rate applied, the quarters it was applied for, and the tax deducted at source, so I can check the credit against them?');
  out.push('');
  out.push('Thank you,');
  return out.join('\n');
}

/** The figure a difference is measured in, unsigned, so a statement never prints a minus sign. */
function amount(paise) {
  const value = paise < 0n ? -paise : paise;
  return formatMoney(value, '₹');
}

/**
 * The statement the reader sends to the branch. Only what they typed and what the arithmetic
 * derives: no advice, no entitlement, no figure that did not come from one of those two places.
 */
export function statementText(result, meta = {}) {
  const out = [];
  out.push('Deposit maturity check');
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
      if (item.quotedPaise === null) {
        out.push(item.recomputedPaise === null
          ? `${item.label}: not stated on the receipt, and not assumed`
          : `${item.label}: not shown on the receipt; the arithmetic gives ${formatMoney(item.recomputedPaise, '₹')}`);
        continue;
      }
      if (item.verdict === 'cannot-check' && result.taxAbsent) {
        out.push(`${item.label}: not rebuilt. ${item.note}`);
        continue;
      }
      const verdict = item.verdict === 'match' ? 'MATCH' : item.verdict === 'differs' ? 'DIFFERS ' + amount(item.diffPaise) : item.verdict === 'absent' ? 'NOT STATED' : 'UNVERIFIED';
      out.push(`${item.label}: receipt ${formatMoney(item.quotedPaise, '₹')}, arithmetic ${formatMoney(item.recomputedPaise, '₹')}, ${verdict}`);
    }
    out.push('');
    out.push(`Interest rounded each quarter gives ${formatMoney(result.basis.perQuarterPaise, '₹')}; rounded only at maturity it gives ${formatMoney(result.basis.atMaturityPaise, '₹')}. The difference between the two conventions is ${amount(result.basis.atMaturityPaise - result.basis.perQuarterPaise)} on these terms.`);
    const total = result.total;
    if (total.verdict === 'differs') {
      out.push('');
      out.push(`Question for the branch: the maturity value on the receipt is ${amount(total.diffPaise)} ${total.diffPaise > 0n ? 'above' : 'below'} what these terms give. Which rounding convention and which day count produced the credited figure?`);
    } else if (total.verdict === 'match') {
      out.push('');
      out.push('The credited maturity value agrees with the arithmetic on these terms within one rupee.');
    }
  }
  out.push('');
  out.push(TOOL_URL);
  return out.join('\n');
}
