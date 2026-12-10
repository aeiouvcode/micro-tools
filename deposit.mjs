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
 * rate change, loan-backed, no tax rate given); any of them makes every money line CANNOT CHECK
 * with no number, because a wrong figure here would put a DIFFERS on a credit that is correct.
 */
export function checkDeposit(input) {
  const { principalPaise, rateMicro, quarters, tdsPct, creditedPaise, refuse = [] } = input;
  const refuses = refuse.filter(Boolean);
  if (refuses.length > 0) {
    return {
      ok: true, refused: true, reasons: refuses,
      lines: [
        { key: 'principal', label: 'Principal', quotedPaise: principalPaise, recomputedPaise: null, diffPaise: null, verdict: 'cannot-check', note: refuses[0] },
        { key: 'interest', label: 'Interest to maturity', quotedPaise: null, recomputedPaise: null, diffPaise: null, verdict: 'cannot-check', note: 'Not rebuilt.' },
        { key: 'tds', label: 'Tax deducted at source', quotedPaise: null, recomputedPaise: null, diffPaise: null, verdict: 'cannot-check', note: 'Not rebuilt.' },
        { key: 'maturity', label: 'Maturity value', quotedPaise: creditedPaise, recomputedPaise: null, diffPaise: null, verdict: 'cannot-check', note: 'No verdict: the terms cannot produce a figure.' },
      ],
      total: { key: 'maturity', quotedPaise: creditedPaise, recomputedPaise: null, diffPaise: null, verdict: 'cannot-check' },
      sumCheck: { componentSumPaise: null, quotedTotalPaise: creditedPaise, diffPaise: null, verdict: 'cannot-check' },
      basis: { perQuarterPaise: null, atMaturityPaise: null },
    };
  }

  const perQuarter = valuePerQuarter(principalPaise, rateMicro, quarters);
  const atMaturity = valueAtMaturityOnly(principalPaise, rateMicro, quarters);
  const interest = perQuarter - principalPaise;
  const tax = tdsPaise(interest, tdsPct);
  const maturity = perQuarter - tax;

  const line = (key, label, quoted, recomputed, note) => {
    const diff = quoted === null || recomputed === null ? null : quoted - recomputed;
    return { key, label, quotedPaise: quoted, recomputedPaise: recomputed, diffPaise: diff, verdict: verdictFor(diff), note: note || '' };
  };

  const lines = [
    line('principal', 'Principal', principalPaise, principalPaise, 'The amount deposited.'),
    line('interest', 'Interest to maturity', null, interest, `${quarters} quarters, interest rounded to the paise each quarter.`),
    line('tds', 'Tax deducted at source', null, tax, `At the ${tdsPct}% you gave. The page does not model your tax position.`),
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
    format: (paise) => formatMoney(paise, '₹'),
  };
}
