// Reconciling a payslip: gross less deductions against the net it prints.
//
// One equation, and with more than one deduction it cannot be narrowed to a figure. This module therefore returns:
// the implied net and the gap; the gross that would make the equation hold, which is the one single-figure correction
// the equation supports; and, per deduction, a SCENARIO - what that deduction would have to be if it alone carried the
// whole gap - labelled as a scenario and never as a correction.
//
// It also counts which deductions could carry the gap at all, which is arithmetic and not judgment: a deduction
// smaller than a positive gap would have to go negative to carry it, so it is out.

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
 * grossPaise: the gross the payslip prints.
 * deductions: [{ label, paise }], as printed.
 * netPaise: the net the payslip prints.
 */
export function deductionReconciliation({ grossPaise, deductions, netPaise }) {
  if (grossPaise === null || grossPaise === undefined) return null;
  if (netPaise === null || netPaise === undefined) return null;
  if (!Array.isArray(deductions) || deductions.length === 0) return null;
  if (deductions.some((d) => d === null || d.paise === null || d.paise === undefined)) return null;

  const gross = BigInt(grossPaise);
  const net = BigInt(netPaise);
  const lines = deductions.map((d) => ({ label: String(d.label || ''), paise: BigInt(d.paise) }));
  const totalDeducted = lines.reduce((sum, d) => sum + d.paise, 0n);

  const impliedNet = gross - totalDeducted;
  const gap = net - impliedNet;
  const reconciles = gap === 0n;

  // The one single-figure correction the equation supports: the gross is alone on its side of it.
  const grossCorrection = net + totalDeducted;

  // Per deduction, a scenario: what it would have to be if it alone carried the whole gap. A deduction smaller than a
  // positive gap would have to go negative, so it cannot carry it, and that is counted rather than left to the reader.
  const scenarios = lines.map((d) => {
    const wouldHaveToBe = d.paise - gap;
    return {
      label: d.label,
      paise: d.paise,
      wouldHaveToBePaise: wouldHaveToBe,
      couldCarry: wouldHaveToBe >= 0n,
    };
  });
  const couldCarry = scenarios.filter((s) => s.couldCarry);
  const couldNotCarry = scenarios.filter((s) => !s.couldCarry);

  return {
    grossPaise: gross,
    netPaise: net,
    lines,
    totalDeductedPaise: totalDeducted,
    impliedNetPaise: impliedNet,
    gapPaise: gap,
    reconciles,
    grossCorrectionPaise: grossCorrection,
    scenarios,
    couldCarryCount: BigInt(couldCarry.length),
    couldNotCarryCount: BigInt(couldNotCarry.length),
    // Stated so a page cannot accidentally present one of them as the answer.
    accusedDeduction: null,
  };
}
