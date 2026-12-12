// Salary slip check: standard deduction from the Act, PF at the statutory rate, and the tax the declared
// regime implies against the TDS on the slip. Money is integer paise everywhere.
//
// What this does NOT check, and says so on the page: the HRA exemption (the Act delegates its quantum to
// rules - Schedule III, Sl. No. 11 - and the rule for the Act in force has not been read), and professional
// tax against any state's schedule (a state levy under Article 276(2) with no national rate).
export const TOOL_URL = 'https://aeiouvcode.github.io/micro-tools/salary-slip-check.html';

// Schedule II, Sl. No. 2 of the Income-tax Act, 2025: 75,000 or the salary, whichever is less, where tax is
// computed under s.202(1); 50,000 or the salary, whichever is less, otherwise. Read 12 December 2026 from
// gazette CG-DL-E-22082025-265620.
export const STANDARD_DEDUCTION_PAISE = { new: 7500000n, old: 5000000n };

// The same slab tables the tax page carries, registered in rates.json against the Finance Act, 2026 and the
// Income-tax Act, 2025. Rupees at the top of each band, rate on the excess.
export const SLABS = {
  old: [[250000, 0], [500000, 0.05], [1000000, 0.2], [null, 0.3]],
  new: [[400000, 0], [800000, 0.05], [1200000, 0.1], [1600000, 0.15], [2000000, 0.2], [2400000, 0.25], [null, 0.3]],
};
// Section 156(1) and 156(2) of the Income-tax Act, 2025.
export const REBATE = { new: { limit: 1200000, cap: 60000 }, old: { limit: 500000, cap: 12500 } };
export const CESS_PCT = 4;
export const PF_EMPLOYEE_PCT = 12;

export const formatMoney = (paise) => {
  const negative = paise < 0n;
  const [whole, frac] = (negative ? -paise : paise).toString().padStart(3, '0').replace(/^0+(?=\d{3})/, '').split('');
  const digits = (negative ? -paise : paise).toString();
  const padded = digits.length <= 2 ? digits.padStart(3, '0') : digits;
  const rupees = padded.slice(0, -2);
  const paisePart = padded.slice(-2);
  const grouped = rupees.length > 3
    ? rupees.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + rupees.slice(-3)
    : rupees;
  return (negative ? '\u2212' : '') + '\u20b9' + grouped + '.' + paisePart;
};

const toPaise = (value) => {
  const text = String(value == null ? '' : value).replace(/[,\s\u20b9]/g, '');
  if (text === '' || !/^\d+(\.\d{0,2})?$/.test(text)) return null;
  const [whole, frac = ''] = text.split('.');
  return BigInt(whole) * 100n + BigInt((frac + '00').slice(0, 2));
};

/** Slab tax in paise, on an annual taxable income in paise. */
export function slabTax(taxablePaise, regime) {
  const slabs = SLABS[regime];
  let tax = 0n;
  let previous = 0n;
  for (const [top, rate] of slabs) {
    const topPaise = top === null ? null : BigInt(top) * 100n;
    const bandTop = topPaise === null || topPaise > taxablePaise ? taxablePaise : topPaise;
    if (bandTop > previous) {
      const band = bandTop - previous;
      tax += BigInt(Math.round(Number(band) * rate));
    }
    if (topPaise === null || taxablePaise <= topPaise) break;
    previous = topPaise;
  }
  return tax;
}

/** Rebate under s.156, then cess. */
export function taxOn(taxablePaise, regime) {
  const raw = slabTax(taxablePaise, regime);
  const { limit, cap } = REBATE[regime];
  const limitPaise = BigInt(limit) * 100n;
  let afterRebate = raw;
  if (taxablePaise <= limitPaise) afterRebate = raw > BigInt(cap) * 100n ? raw - BigInt(cap) * 100n : 0n;
  else if (regime === 'new') {
    // Marginal relief above the new-regime rebate limit: tax is capped at the income above the limit.
    const excess = taxablePaise - limitPaise;
    if (raw > excess && excess < raw) afterRebate = excess;
  }
  const cess = BigInt(Math.round(Number(afterRebate) * CESS_PCT / 100));
  return { raw, afterRebate, cess, total: afterRebate + cess };
}

export const checkSlip = (input = {}) => {
  const errors = [];
  const regime = input.regime === 'old' ? 'old' : 'new';
  const annualGross = toPaise(input.annualGross);
  const ptAnnual = toPaise(input.ptAnnual ?? '0');
  const pfWages = toPaise(input.pfWages);
  const pfPrinted = toPaise(input.pfPrinted);
  const tdsAnnual = toPaise(input.tdsAnnual);
  if (annualGross === null) errors.push('annualGross');
  if (ptAnnual === null) errors.push('ptAnnual');
  if (pfWages === null) errors.push('pfWages');
  if (pfPrinted === null) errors.push('pfPrinted');
  if (tdsAnnual === null) errors.push('tdsAnnual');
  if (errors.length) return { ok: false, errors };

  // 1. Standard deduction: computed from the Act, never asked for.
  const cap = STANDARD_DEDUCTION_PAISE[regime];
  const standard = annualGross < cap ? annualGross : cap;

  // 2. PF at 12 per cent of the PF wages, to the paisa.
  const pfExpected = (pfWages * BigInt(PF_EMPLOYEE_PCT)) / 100n;
  const pfDiff = pfPrinted - pfExpected;

  // 3. Tax on the annual taxable income the slip's own figures give, against the TDS.
  // Professional tax is deductible from salary under s.19(1), Table Sl. No. 1, but s.202(2)(a)(iv)
  // excludes that same entry where tax is computed under s.202(1). So it is deducted in the old
  // regime and not in the new one. Source: Income-tax Act, 2025, gazette CG-DL-E-22082025-265620,
  // s.19 at gazette page 41 and s.202 at pages 227-228, read 12 December 2026.
  const ptDeductible = regime === 'old';
  const deducted = standard + (ptDeductible ? ptAnnual : 0n);
  const taxable = annualGross > deducted ? annualGross - deducted : 0n;
  const tax = taxOn(taxable, regime);
  const tdsDiff = tdsAnnual - tax.total;

  // Surcharge starts at Rs 50,00,000 of total income (Finance Act 2026, First Schedule Part I-B,
  // Paragraph F, Table 1 Sl. No. 1) and this page does not compute it. So the tax comparison stops at
  // that line and says so, rather than printing a figure short by more than a lakh on a Rs 60 lakh
  // slip. Refusing is the same choice the page already makes about the state professional tax rate.
  const TAX_CEILING_PAISE = 500000000n; // Rs 50,00,000 in paise: five crore paise, not fifty crore
  const taxComparable = taxable <= TAX_CEILING_PAISE;

  const lines = [
    { key: 'standard', label: 'Standard deduction', expectedPaise: standard, printedPaise: null, diffPaise: null },
    { key: 'pf', label: 'PF employee contribution', expectedPaise: pfExpected, printedPaise: pfPrinted, diffPaise: pfDiff },
    taxComparable
      ? { key: 'tax', label: 'Tax computed from the slip\'s figures', expectedPaise: tax.total, printedPaise: tdsAnnual, diffPaise: tdsDiff }
      : { key: 'tax', label: 'Tax computed from the slip\'s figures', expectedPaise: null, printedPaise: tdsAnnual, diffPaise: null, verdict: 'not checked' },
  ];
  const verdict = (diff) => (diff === null ? 'computed' : diff === 0n ? 'match' : 'differs');
  for (const line of lines) line.verdict = line.verdict || verdict(line.diffPaise);
  return { ok: true, errors: [], regime, annualGross, ptAnnual, ptDeductible, pfWages, pfPrinted, tdsAnnual, standard, pfExpected, pfDiff, taxable, tax, tdsDiff, taxComparable, lines };
};

/** The statement: every figure, on the slip's own numbers. */
export function statementText(result) {
  if (!result || !result.ok) return '';
  const out = [];
  out.push('Salary slip check');
  out.push(`Regime: ${result.regime === 'new' ? 'new (section 202(1))' : 'old'}`);
  out.push('');
  out.push(`Annual gross: ${formatMoney(result.annualGross)}`);
  out.push(`Standard deduction: ${formatMoney(result.standard)}`);
  out.push(result.ptDeductible
    ? `Professional tax: ${formatMoney(result.ptAnnual)} (deducted from salary under section 19(1), Table Sl. No. 1; the rate is your state's and is not checked here)`
    : `Professional tax: ${formatMoney(result.ptAnnual)} on the slip, and not deducted: section 202(2)(a)(iv) excludes section 19(1) Table Sl. No. 1 where tax is computed under section 202(1). The rate is your state's and is not checked here.`);
  out.push(`Taxable income: ${formatMoney(result.taxable)}`);
  out.push('');
  if (result.taxComparable) {
    out.push(`Tax before rebate: ${formatMoney(result.tax.raw)}`);
    out.push(`Rebate under section 156: ${formatMoney(result.tax.raw - result.tax.afterRebate)}`);
    out.push(`Health and education cess at ${CESS_PCT} per cent: ${formatMoney(result.tax.cess)}`);
    out.push(`Tax computed from the slip's figures: ${formatMoney(result.tax.total)}`);
  } else {
    out.push(`Tax: not checked. The taxable income is above Rs 50,00,000, where surcharge applies (Finance Act, 2026, First Schedule Part I-B, Paragraph F), and this page does not compute surcharge, so it states no tax figure.`);
  }
  if (result.taxComparable) {
    out.push(`TDS printed on the slip, annualised: ${formatMoney(result.tdsAnnual)}`);
    out.push(`Difference, computed tax less TDS printed: ${formatMoney(result.tdsDiff < 0n ? -result.tdsDiff : result.tdsDiff)}${result.tdsDiff === 0n ? ' (none)' : result.tdsDiff < 0n ? ' (the tax is higher than the TDS)' : ' (the tax is lower than the TDS)'}`);
  } else {
    out.push(`TDS printed on the slip, annualised: ${formatMoney(result.tdsAnnual)} (not compared: the tax is not computed above Rs 50,00,000)`);
  }
  out.push('');
  out.push(`PF employee contribution at ${PF_EMPLOYEE_PCT} per cent of ${formatMoney(result.pfWages)}: ${formatMoney(result.pfExpected)}`);
  out.push(`PF printed on the slip: ${formatMoney(result.pfPrinted)}`);
  out.push(`PF difference: ${formatMoney(result.pfDiff < 0n ? -result.pfDiff : result.pfDiff)}${result.pfDiff === 0n ? ' (none)' : result.pfDiff < 0n ? ' short' : ' over'}`);
  out.push('');
  out.push('Not checked: the HRA exemption (the Act delegates its quantum to rules this page has not read) and professional tax against any state schedule.');
  return out.join('\n');
}

/** The letter to payroll. Same figures, written out, one question they can answer. */
export function slipMessage(result) {
  if (!result || !result.ok) return '';
  // A slip where every figure agrees has nothing to send. Handing someone a question for payroll on a
  // clean slip is worse than no tool at all, because the page has just told them everything matches.
  if (!result.lines.some((line) => line.verdict === 'differs')) return '';
  const out = [];
  out.push('Subject: the figures on my salary slip');
  out.push('');
  out.push('Hello,');
  out.push('');
  out.push(`I have checked my salary slip against the standard deduction, the PF rate and the tax the ${result.regime === 'new' ? 'new' : 'old'} regime implies.`);
  out.push('');
  out.push(result.taxComparable
    ? `On the slip's own figures the taxable income is ${formatMoney(result.taxable)}, and the tax comes to ${formatMoney(result.tax.total)}. The TDS on the slip, annualised, is ${formatMoney(result.tdsAnnual)}.`
    : `On the slip's own figures the taxable income is ${formatMoney(result.taxable)}. I have not worked out the tax on that: it is above Rs 50,00,000, where surcharge applies, and I did not want to put a figure in front of you that leaves surcharge out.`);
  // Every figure the letter relies on, so payroll can rebuild the taxable figure without the page.
  out.push(result.ptDeductible
    ? `That taxable figure is the gross salary of ${formatMoney(result.annualGross)}, less the standard deduction of ${formatMoney(result.standard)} and the professional tax of ${formatMoney(result.ptAnnual)}.`
    : `That taxable figure is the gross salary of ${formatMoney(result.annualGross)}, less the standard deduction of ${formatMoney(result.standard)}. The professional tax of ${formatMoney(result.ptAnnual)} is not deducted from it, because section 202(2)(a)(iv) excludes that deduction where tax is computed under section 202(1).`);
  out.push(result.pfDiff === 0n
    ? `The PF employee contribution at ${PF_EMPLOYEE_PCT} per cent of the PF wages comes to ${formatMoney(result.pfExpected)}, which matches the slip.`
    : `The PF employee contribution at ${PF_EMPLOYEE_PCT} per cent of the PF wages comes to ${formatMoney(result.pfExpected)}, against ${formatMoney(result.pfPrinted)} on the slip, ${result.pfDiff < 0n ? 'short by' : 'over by'} ${formatMoney(result.pfDiff < 0n ? -result.pfDiff : result.pfDiff)}.`);
  out.push('');
  // The closing question asks about the thing that actually differs. A letter that leads with the
  // investment declaration on a slip where only the PF figure is off is asking the wrong question.
  const taxDiffers = result.taxComparable && result.tdsDiff !== 0n;
  if (taxDiffers) {
    out.push('I understand TDS is worked out on the investment declaration payroll holds, so a difference may be about the declaration rather than the arithmetic. Could you confirm which declaration is on record for this year?');
  } else if (result.pfDiff !== 0n) {
    out.push(`Could you confirm which PF wages the ${formatMoney(result.pfPrinted)} on the slip was worked out on? At ${PF_EMPLOYEE_PCT} per cent, ${formatMoney(result.pfWages)} gives ${formatMoney(result.pfExpected)}.`);
  } else {
    out.push('Could you confirm the figures above against the payroll record for this year?');
  }
  out.push('');
  out.push('Thank you,');
  return out.join('\n');
}
