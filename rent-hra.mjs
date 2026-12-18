// The arithmetic of a rent receipt and HRA claim check.
//
// The exemption under section 10(13A) is the least of three limbs: the HRA received, the rent paid less a
// percentage of basic salary, and a percentage of basic salary that depends on the city. This module does that
// arithmetic in integer paise and nothing else. It does not decide whether the reader is entitled to it, which
// percentages apply to their year or employer, or whether their city counts as a metro: the reader types those,
// and the page prints them back on the statement so the arithmetic can be checked against them.
//
// Two things this module deliberately does that a calculator usually does not: it names which limb limited the
// exemption (all of them when they tie), and it compares the rent claimed against the receipts actually held.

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

/** Percent as typed to hundredths of a percent, so 12.5% is exact. */
export function toPercentHundredths(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const cleaned = String(value).replace(/[\s,%]/g, '');
  if (!/^\d*(?:\.\d*)?$/.test(cleaned) || cleaned === '' || cleaned === '.') return null;
  const [whole, fraction = ''] = cleaned.split('.');
  if (fraction.length > 2) return null;
  return BigInt(whole || '0') * 100n + BigInt((fraction + '00').slice(0, 2));
}

/** A whole number of months, 1 to 12. */
export function toMonths(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const cleaned = String(value).trim();
  if (!/^\d{1,2}$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (n < 1 || n > 12) return null;
  return n;
}

/** paise × percent (hundredths) to paise, rounded half away from zero. */
export function percentOfPaise(paise, percentHundredths) {
  const numerator = paise * percentHundredths;
  const negative = numerator < 0n;
  const magnitude = negative ? -numerator : numerator;
  const rounded = (2n * magnitude + 10000n) / 20000n;
  return negative ? -rounded : rounded;
}

export const LIMBS = ['hra', 'rentLessFloor', 'cap'];

export const LIMB_LABEL = {
  hra: 'the HRA you received',
  rentLessFloor: 'the rent you paid, less the floor on basic',
  cap: 'the cap on basic you selected',
};

/** The cap's label with its own percentage in it, because the page does not know the reader's city. */
export function capLabel(result) {
  return 'the ' + (Number(result.capPercentUsed) / 100) + ' per cent cap on basic you selected';
}

/**
 * The claim.
 *
 * basicMonthlyPaise, hraMonthlyPaise, rentMonthlyPaise: monthly figures as typed.
 * months: how many months the claim covers.
 * floorPercentHundredths: the percentage of basic subtracted from rent (the reader types it).
 * capMetroPercentHundredths, capOtherPercentHundredths: the two cap percentages, both supplied by the caller.
 * capChoice: 'metro' or 'other', supplied by the caller. Which one applies is a fact about where the reader lives,
 *   so it is chosen explicitly and never inferred from a city name; the result carries the choice back so the
 *   statement can print which cap it used.
 * receiptsPaise: the rent receipts the reader actually holds, as monthly amounts; may be empty.
 *
 * Returns every figure the page shows, so the statement is the sum of the figures displayed.
 */
export function hraClaim({
  basicMonthlyPaise,
  hraMonthlyPaise,
  rentMonthlyPaise,
  months,
  floorPercentHundredths,
  capMetroPercentHundredths,
  capOtherPercentHundredths,
  capChoice,
  receiptsPaise = [],
}) {
  if (basicMonthlyPaise === null || hraMonthlyPaise === null || rentMonthlyPaise === null) return null;
  if (!Number.isInteger(months) || months < 1 || months > 12) return null;
  if (floorPercentHundredths === null || capMetroPercentHundredths === null || capOtherPercentHundredths === null) return null;
  if (capChoice !== 'metro' && capChoice !== 'other') return null;

  // Coerced rather than trusted: a caller that hands in a Number would otherwise multiply a BigInt by a Number
  // and throw at the first figure, which reads as a page defect rather than a typing mistake.
  const basicMonthly = BigInt(basicMonthlyPaise);
  const hraMonthly = BigInt(hraMonthlyPaise);
  const rentMonthly = BigInt(rentMonthlyPaise);
  const floorPercent = BigInt(floorPercentHundredths);
  const capMetroPercent = BigInt(capMetroPercentHundredths);
  const capOtherPercent = BigInt(capOtherPercentHundredths);
  const capPercent = capChoice === 'metro' ? capMetroPercent : capOtherPercent;
  const receipts = receiptsPaise.map((p) => BigInt(p));

  const basicAnnual = basicMonthly * BigInt(months);
  const hraAnnual = hraMonthly * BigInt(months);
  const rentAnnual = rentMonthly * BigInt(months);

  const floorDeduction = percentOfPaise(basicAnnual, floorPercent);
  const rentLessFloorRaw = rentAnnual - floorDeduction;
  const rentLessFloor = rentLessFloorRaw < 0n ? 0n : rentLessFloorRaw;
  const cap = percentOfPaise(basicAnnual, capPercent);

  const values = { hra: hraAnnual, rentLessFloor, cap };
  let exemption = hraAnnual;
  for (const limb of LIMBS) if (values[limb] < exemption) exemption = values[limb];

  // Every limb that produced the exemption, so a tie names both rather than picking one silently.
  const limiting = LIMBS.filter((limb) => values[limb] === exemption);

  // The exemption on the other cap. The eight-city list decides 50 against 40, and a reader who picks the wrong one
  // gets a figure that is too high while the rent limb masks it - so the other cap's answer is computed and shown
  // beside this one rather than left for a reader to discover after the employer's payroll disagrees.
  const otherCapPercent = capChoice === 'metro' ? capOtherPercent : capMetroPercent;
  const otherCap = percentOfPaise(basicAnnual, otherCapPercent);
  const otherValues = { hra: hraAnnual, rentLessFloor, cap: otherCap };
  let otherExemption = hraAnnual;
  for (const limb of LIMBS) if (otherValues[limb] < otherExemption) otherExemption = otherValues[limb];
  const otherLimiting = LIMBS.filter((limb) => otherValues[limb] === otherExemption);

  const receiptsTotal = receipts.reduce((sum, p) => sum + p, 0n);
  const receiptsShortfall = rentAnnual > receiptsTotal ? rentAnnual - receiptsTotal : 0n;
  const receiptsSurplus = receiptsTotal > rentAnnual ? receiptsTotal - rentAnnual : 0n;

  return {
    months,
    basicAnnual,
    hraAnnual,
    rentAnnual,
    floorDeduction,
    floorPercentUsed: floorPercent,
    rentLessFloorRaw,
    rentLessFloor,
    cap,
    capChoice,
    capPercentUsed: capPercent,
    capMetroPercent,
    capOtherPercent,
    values,
    exemption,
    limiting,
    floorFlooredAtZero: rentLessFloorRaw < 0n,
    otherCapPercent,
    otherCap,
    otherExemption,
    otherLimiting,
    receiptsTotal,
    receiptsShortfall,
    receiptsSurplus,
    receiptsCount: receipts.length,
  };
}

/** The three limbs in the order the page prints them, with the label each one carries. */
export function limbRows(result) {
  return LIMBS.map((limb) => ({
    limb,
    label: limb === 'cap' ? capLabel(result) : LIMB_LABEL[limb],
    paise: result.values[limb],
    limiting: result.limiting.includes(limb),
  }));
}
