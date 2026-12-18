// Reconciling the earnings side of a payslip: the lines against the gross it prints.
//
// The same equation as the deductions page with the sign reversed, and the same honesty about what one equation over
// several typed figures can and cannot say: the gross is the only figure that stands alone on its side, so it is the
// only single-figure correction; every earnings line gets a scenario, labelled as one, and the lines that could not
// carry the gap - because they would have to go negative - are filtered out by arithmetic.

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

/**
 * The reconciliation.
 *
 * earnings: [{ label, paise }], as the payslip prints them.
 * grossPaise: the gross the payslip prints.
 */
export function earningsReconciliation({ earnings, grossPaise }) {
  if (grossPaise === null || grossPaise === undefined) return null;
  if (!Array.isArray(earnings) || earnings.length === 0) return null;
  if (earnings.some((e) => e === null || e.paise === null || e.paise === undefined)) return null;

  const gross = BigInt(grossPaise);
  const lines = earnings.map((e) => ({ label: String(e.label || ''), paise: BigInt(e.paise) }));
  const totalEarnings = lines.reduce((sum, e) => sum + e.paise, 0n);

  const gap = gross - totalEarnings;
  const reconciles = gap === 0n;

  // The gross alone on its side: what it would have to be for the lines to be right.
  const grossCorrection = totalEarnings;

  const scenarios = lines.map((line) => {
    const wouldHaveToBe = line.paise + gap;
    return {
      label: line.label,
      paise: line.paise,
      wouldHaveToBePaise: wouldHaveToBe,
      couldCarry: wouldHaveToBe >= 0n,
    };
  });
  const couldCarry = scenarios.filter((s) => s.couldCarry);
  const couldNotCarry = scenarios.filter((s) => !s.couldCarry);

  return {
    grossPaise: gross,
    lines,
    totalEarningsPaise: totalEarnings,
    gapPaise: gap,
    reconciles,
    grossCorrectionPaise: grossCorrection,
    scenarios,
    couldCarryCount: BigInt(couldCarry.length),
    couldNotCarryCount: BigInt(couldNotCarry.length),
    accusedLine: null,
  };
}
