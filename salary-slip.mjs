// Salary slip check: standard deduction from the Act, PF at the statutory rate, and the tax the declared
// regime implies against the TDS on the slip. Money is integer paise everywhere.
//
// What this does NOT check, and says so on the page: the HRA exemption (the Act delegates its quantum to
// rules - Schedule III, Sl. No. 11 - and the rule for the Act in force has not been read), and professional
// tax against any state's schedule (a state levy under Article 276(2) with no national rate).
export const TOOL_URL = 'https://aeiouvcode.github.io/micro-tools/salary-slip-check.html';

// Section 19(1), Table, Sl. No. 2 of the Income-tax Act, 2025 (not Schedule II, which is income not to be
// included in total income): 75,000 or the salary, whichever is less, where tax is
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

// Surcharge is NOT computed on this page. It starts above this total income, so the page can say exactly where
// its own tax figure stops being the whole tax instead of carrying a generic disclaimer. The threshold and the
// rates it implies are verified against the gazette in the surcharge unit, not here.
export const SURCHARGE_FROM_PAISE = 5000000n * 100n;

// The rounding bands explain a gap; they never shrink one. A single figure rounded to the rupee moves by at most
// 99 paise, and a monthly deduction rounded or truncated and then multiplied by twelve moves by at most
// 12 x 99 = 11 rupees 88, so the upper band runs to 12.00 and stops there: no rounding convention available to a
// payroll moves a figure further, and naming rounding beyond it would invent an excuse for a real difference.
export const ROUNDING_BANDS = { singleFigurePaise: 100n, monthlyPaise: 1200n };

export function roundingExplanation(diffPaise) {
  const gap = diffPaise < 0n ? -diffPaise : diffPaise;
  if (gap === 0n) return '';
  if (gap < ROUNDING_BANDS.singleFigurePaise) {
    return 'the gap is under one rupee, which is what rounding the TDS to the rupee produces';
  }
  if (gap <= ROUNDING_BANDS.monthlyPaise) {
    return `the gap is more than rounding the TDS to the rupee can produce, at most 99 paise, and no more than rounding or truncating each month's deduction and multiplying by twelve can produce, at most twelve times 99 paise, 11 rupees 88`;
  }
  return '';
}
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
  const ptAnnual = toPaise(input.ptAnnual);
  const pfWages = toPaise(input.pfWages);
  const pfPrinted = toPaise(input.pfPrinted);
  const tdsAnnual = toPaise(input.tdsAnnual);
  if (annualGross === null) errors.push('annualGross');
  // Professional tax is deductible only in the old regime, so in the new one it changes no figure: asking for it
  // as a required field puts a barrier in front of the check that the field cannot affect.
  if (regime === 'old' && ptAnnual === null) errors.push('ptAnnual');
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
  const ptEntered = ptAnnual ?? 0n;
  const deducted = standard + (ptDeductible ? ptEntered : 0n);
  const taxable = annualGross > deducted ? annualGross - deducted : 0n;
  const tax = taxOn(taxable, regime);
  const tdsDiff = tdsAnnual - tax.total;

  // The tax above is the tax before surcharge. A reader above the threshold is told that here, where the figure
  // is, rather than in a disclaimer at the foot of the page.
  const surchargeApplies = taxable > SURCHARGE_FROM_PAISE;
  const taxRounding = roundingExplanation(tdsDiff);
  const lines = [
    { key: 'standard', label: 'Standard deduction', expectedPaise: standard, printedPaise: null, diffPaise: null },
    { key: 'pf', label: 'PF employee contribution', expectedPaise: pfExpected, printedPaise: pfPrinted, diffPaise: pfDiff },
    { key: 'tax', label: 'Tax computed from the slip\'s figures', expectedPaise: tax.total, printedPaise: tdsAnnual, diffPaise: tdsDiff },
  ];
  const verdict = (diff) => (diff === null ? 'computed' : diff === 0n ? 'match' : 'differs');
  for (const line of lines) line.verdict = verdict(line.diffPaise);
  return { ok: true, errors: [], regime, annualGross, ptAnnual: ptEntered, ptEntered: ptAnnual !== null, ptDeductible, pfWages, pfPrinted, tdsAnnual, standard, pfExpected, pfDiff, taxable, tax, tdsDiff, surchargeApplies, taxRounding, lines };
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
    : result.ptEntered
        ? `Professional tax: ${formatMoney(result.ptAnnual)} on the slip, and not deducted: section 202(2)(a)(iv) excludes section 19(1) Table Sl. No. 1 where tax is computed under section 202(1). The rate is your state's and is not checked here.`
        : `Professional tax: none entered, and none deducted: section 202(2)(a)(iv) excludes section 19(1) Table Sl. No. 1 where tax is computed under section 202(1), so the figure changes nothing in this regime.`);
  out.push(`Taxable income: ${formatMoney(result.taxable)}`);
  out.push('');
  out.push(`Tax before rebate: ${formatMoney(result.tax.raw)}`);
  out.push(`Rebate under section 156: ${formatMoney(result.tax.raw - result.tax.afterRebate)}`);
  out.push(`Health and education cess at ${CESS_PCT} per cent: ${formatMoney(result.tax.cess)}`);
  out.push(`Tax computed from the slip's figures: ${formatMoney(result.tax.total)}`);
  out.push(`TDS printed on the slip, annualised: ${formatMoney(result.tdsAnnual)}`);
  // The label is a formula, so it has to name the subtraction that gives this number: with the TDS higher than
  // the tax, "computed tax less TDS printed" would be negative and the figure printed is its magnitude.
  out.push(result.tdsDiff === 0n
    ? `Difference between the computed tax and the TDS printed: ${formatMoney(0n)} (none)`
    : result.tdsDiff < 0n
        ? `Difference, tax computed less TDS printed: ${formatMoney(-result.tdsDiff)} (the tax is higher than the TDS)`
        : `Difference, TDS printed less tax computed: ${formatMoney(result.tdsDiff)} (the tax is lower than the TDS)`);
  if (result.taxRounding) out.push(`Rounding: ${result.taxRounding}.`);
  out.push(result.surchargeApplies
    ? `Surcharge: not computed on this page. Above ${formatMoney(SURCHARGE_FROM_PAISE)} of total income the tax carries surcharge and its marginal relief, and the taxable figure above is above that, so the tax stated here is the tax before surcharge.`
    : `Surcharge: none applies. The taxable figure above is at or below ${formatMoney(SURCHARGE_FROM_PAISE)}, where surcharge starts.`);
  out.push('');
  out.push(`PF employee contribution at ${PF_EMPLOYEE_PCT} per cent of ${formatMoney(result.pfWages)}: ${formatMoney(result.pfExpected)}`);
  out.push(`PF printed on the slip: ${formatMoney(result.pfPrinted)}`);
  out.push(`PF difference: ${formatMoney(result.pfDiff < 0n ? -result.pfDiff : result.pfDiff)}${result.pfDiff === 0n ? ' (none)' : result.pfDiff < 0n ? ' short' : ' over'}`);
  out.push('');
  out.push('');
  out.push('Sources: the new-regime slab rates (section 202(1) Table), the rebate and its marginal relief (section 156), the standard deduction (section 19(1) Table Sl. No. 2) and the professional tax exclusion (section 202(2)(a)(iv)) are the Income-tax Act, 2025. The old-regime slab rates, the surcharge threshold and rates, and the Health and Education Cess are the Finance Act, 2026, First Schedule.');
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
  // The tax is written out in its parts, not only as a total: a reader who is handed 1,50,800 alone cannot check
  // it, and the sentence above the box promises they can check every figure without opening the page.
  out.push(`On the slip's own figures the taxable income is ${formatMoney(result.taxable)}. The tax on it is ${formatMoney(result.tax.raw)}, the ${CESS_PCT} per cent cess on that is ${formatMoney(result.tax.cess)}, so the tax comes to ${formatMoney(result.tax.total)}${result.surchargeApplies ? ', before surcharge, which I have not computed' : ''}. The TDS on the slip, annualised, is ${formatMoney(result.tdsAnnual)}.`);
  // Every figure the letter relies on, so payroll can rebuild the taxable figure without the page.
  out.push(result.ptDeductible
    ? `That taxable figure is the gross salary of ${formatMoney(result.annualGross)}, less the standard deduction of ${formatMoney(result.standard)} and the professional tax of ${formatMoney(result.ptAnnual)}.`
    : result.ptEntered
        ? `That taxable figure is the gross salary of ${formatMoney(result.annualGross)}, less the standard deduction of ${formatMoney(result.standard)}. The professional tax of ${formatMoney(result.ptAnnual)} is not deducted from it, because section 202(2)(a)(iv) excludes the deduction under section 19(1), Table, Sl. No. 1, where tax is computed under section 202(1).`
        : `That taxable figure is the gross salary of ${formatMoney(result.annualGross)}, less the standard deduction of ${formatMoney(result.standard)}. No professional tax is deducted from it, because section 202(2)(a)(iv) excludes the deduction under section 19(1), Table, Sl. No. 1, where tax is computed under section 202(1).`);
  out.push(result.pfDiff === 0n
    ? `The PF employee contribution at ${PF_EMPLOYEE_PCT} per cent of the PF wages of ${formatMoney(result.pfWages)} comes to ${formatMoney(result.pfExpected)}, which matches the slip.`
    : `The PF employee contribution at ${PF_EMPLOYEE_PCT} per cent of the PF wages of ${formatMoney(result.pfWages)} comes to ${formatMoney(result.pfExpected)}, against ${formatMoney(result.pfPrinted)} on the slip, ${result.pfDiff < 0n ? 'short by' : 'over by'} ${formatMoney(result.pfDiff < 0n ? -result.pfDiff : result.pfDiff)}.`);
  out.push('');
  // The question follows the figure that moved. A letter that states a PF shortfall and then asks about the
  // investment declaration asks payroll to answer about a figure that did not move.
  if (result.lines.some((line) => line.key === 'pf' && line.verdict === 'differs')) {
    out.push('Could you confirm the PF wages payroll applied for the year, and whether a wage ceiling was applied to them?');
    out.push('');
  }
  if (result.lines.some((line) => line.key === 'tax' && line.verdict === 'differs')) {
    out.push(result.surchargeApplies
      ? 'I have not included surcharge in the tax figure above, so part of that difference may be surcharge and its marginal relief rather than the arithmetic. Could you confirm which investment declaration is on record for this year, and whether surcharge applies to me?'
      : 'I understand TDS is worked out on the investment declaration payroll holds, so a difference may be about the declaration rather than the arithmetic. Could you confirm which declaration is on record for this year?');
    out.push('');
  }
  // The letter asks the recipient to confirm the figures, so it gives them the working. One sentence rather
  // than a bare URL after the signature, which would read as a footer. Decided 18 December for the move-out
  // letter (ledger-runs/DECISION-2026-12-18-letter-reference.md) and applied to every page whose letter asks for
  // confirmation: a tool that asks someone to confirm a number and will not show them the number is the same
  // defect on one page or seven. THIS FILE IS THE SOURCE - the page is generated from it by tests/build-*.mjs.
  out.push('');
  out.push(`The working is at https://aeiouvcode.github.io/micro-tools/salary-slip-check.html if you want to check any line.`);
  out.push('Thank you,');
  return out.join('\n');
}
