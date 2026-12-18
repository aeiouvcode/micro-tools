// The interest a provident fund passbook should have been credited, worked out two ways.
//
// The Scheme's method is para 60(2)(a) of the Employees' Provident Fund Scheme, 1952: interest on a monthly running
// balance, with the year's opening balance earning twelve months, each sum credited during the year earning "from the
// first day of the month succeeding the month credit", each sum withdrawn earning only up to the last day of the month
// preceding the month of withdrawal, and the total rounded to the nearest rupee with fifty paise counting as the next
// higher rupee. Text read 16 December 2026 at https://indiankanoon.org/doc/146511126/.
//
// The second figure is the one a reader gets if they multiply each month's closing balance by a twelfth of the rate.
// It is on the page because it is the mistake the page exists to explain: it overstates by exactly one month's interest
// on the year's total contributions, which is the number that turns "my passbook is short" into "I multiplied wrong".
//
// Everything is integer paise. The rate is a decimal string as typed, converted to hundredths of a percent, so 8.25 is
// 825 and no floating point touches a rupee.

/** Rupees as typed to integer paise, or null. Same rules as the other money pages: spaces and commas dropped, at most
 *  two decimals, a leading currency sign ignored. */
export function toPaise(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const cleaned = String(value).replace(/[\s,]/g, '').replace(/^[₹$€£]/, '');
  if (!/^\d*(?:\.\d{1,2})?$/.test(cleaned) || cleaned === '' || cleaned === '.') return null;
  const [whole, fraction = ''] = cleaned.split('.');
  return BigInt(whole || '0') * 100n + BigInt((fraction + '00').slice(0, 2));
}

/** A rate as typed ("8.25") to hundredths of a percent (825), or null. At most two decimals, 0 to 100. */
export function toRateHundredths(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const cleaned = String(value).replace(/[\s,%]/g, '');
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, fraction = ''] = cleaned.split('.');
  const hundredths = BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
  if (hundredths <= 0n || hundredths > 10000n) return null;
  return hundredths;
}

/** The tolerance, in paise: 650. Twelve months of fifty paise, plus fifty paise for the annual rounding. Derived in
 *  EPF-INTEREST-PRE-REGISTRATION.md, where the multiplication is written out and where the first version of this
 *  number (1200) is kept beside the correction that it never followed from its own rule. */
export const TOLERANCE_PAISE = 650n;

/** A whole number of rupees as typed to paise, for the twelve contribution rows. Empty is zero, not null: a month with
 *  no contribution is a real month in a real passbook. */
export function toMonthPaise(value) {
  if (value === null || value === undefined || String(value).trim() === '') return 0n;
  return toPaise(value);
}

/** Nearest rupee, fifty paise counting as the next higher rupee (para 60(2)(a)(iv)). */
export function roundToRupee(paise) {
  const negative = paise < 0n;
  const magnitude = negative ? -paise : paise;
  const rupees = (2n * magnitude + 100n) / 200n; // half up, on the paise
  return negative ? -rupees * 100n : rupees * 100n;
}

/**
 * The two figures, and the gap to what was credited.
 *
 * openingPaise: the balance at credit on the last day of the preceding year.
 * contributionsPaise: twelve values, April to March, the sum credited in each month.
 * withdrawals: [{ month: 1..12, paise }], April is 1. A withdrawal in month w earns nothing from month w onward.
 * creditedPaise: the interest the passbook shows, or null when the reader has not typed one.
 */
export function passbookInterest({ openingPaise, contributionsPaise, withdrawals = [], rateHundredths, creditedPaise = null }) {
  if (openingPaise === null || rateHundredths === null) return null;
  if (!Array.isArray(contributionsPaise) || contributionsPaise.length !== 12) return null;
  if (contributionsPaise.some((p) => p === null || p === undefined)) return null;

  const opening = BigInt(openingPaise);
  const rate = BigInt(rateHundredths);
  const withdraw = new Array(12).fill(0n);
  for (const w of withdrawals) {
    if (!Number.isInteger(w.month) || w.month < 1 || w.month > 12) return null;
    withdraw[w.month - 1] += BigInt(w.paise);
  }

  // Month by month, in paise-months: the balance that earns during month m, multiplied by the months it earns. The
  // Scheme's earning balance excludes a contribution in the month it is credited and includes a withdrawal only for the
  // months before it is taken; the closing-balance figure includes both from their own month.
  let schemePaiseMonths = 0n;
  let closingPaiseMonths = 0n;
  let balanceScheme = opening;
  let balanceClosing = opening;
  const monthlyBalances = [];
  for (let m = 0; m < 12; m += 1) {
    // The order of these two lines is the paragraph. A sum withdrawn stops earning from its own month - it earns "up
    // to the last day of the month preceding the month of withdrawal" - so it leaves the earning balance before the
    // month is counted. A sum credited starts earning "from the first day of the month succeeding the month credit",
    // so it joins after. Getting this order wrong gives a withdrawal one month more than the Scheme does, which is a
    // whole month's interest on the amount, and the oracle below caught exactly that.
    balanceScheme -= withdraw[m];
    schemePaiseMonths += balanceScheme;
    balanceScheme += contributionsPaise[m];
    balanceClosing += contributionsPaise[m] - withdraw[m];
    closingPaiseMonths += balanceClosing;
    monthlyBalances.push(balanceClosing);
  }

  // Interest = paise-months x rate% / 1200 = paise-months x rateHundredths / 120000, exact, then rounded once.
  const schemeExactPaise = (schemePaiseMonths * rate) / 120000n;
  const closingExactPaise = (closingPaiseMonths * rate) / 120000n;
  const schemePaise = roundToRupee(schemeExactPaise);
  const closingPaise = roundToRupee(closingExactPaise);

  const totalContributions = contributionsPaise.reduce((a, b) => a + b, 0n);
  const totalWithdrawals = withdraw.reduce((a, b) => a + b, 0n);

  const result = {
    schemePaise,
    closingPaise,
    monthlyBalances,
    totalContributions,
    totalWithdrawals,
    // The gap between the two conventions is one month's interest on the year's total contributions: a contribution
    // credited in month c earns 12-c months under the Scheme and 13-c months on closing balances. Kept as a figure
    // because it is the sentence that explains a reader's own arithmetic. It is the difference of the two exact
    // figures, not of the two rounded ones: rounding each figure first moved it by half a rupee on the first passbook
    // tried, which is enough to stop the gap matching a shortfall it should have explained.
    conventionGapExactPaise: closingExactPaise - schemeExactPaise,
    conventionGapPaise: roundToRupee(closingExactPaise - schemeExactPaise),
    tolerancePaise: TOLERANCE_PAISE,
  };
  if (creditedPaise === null || creditedPaise === undefined) return { ...result, creditedPaise: null, verdict: null, differencePaise: null };

  const credited = BigInt(creditedPaise);
  const difference = credited - schemePaise; // positive: credited more than the Scheme gives
  let verdict;
  if (difference === 0n) verdict = 'MATCH';
  else if (difference < 0n && -difference <= TOLERANCE_PAISE) verdict = 'MATCH_ROUNDING';
  else if (difference > 0n && difference <= TOLERANCE_PAISE) verdict = 'MATCH_ROUNDING';
  else {
    // Outside the rounding band, the question is whether the gap is the convention's. The closing-balance figure is
    // always the higher of the two, so a gap of that size is the convention in either direction: a passbook below the
    // Scheme's figure by it used closing balances and under-credited, one above it by it used closing balances and
    // over-credited. Both are explained; neither is the reader's arithmetic and neither is an accusation.
    const gap = result.conventionGapExactPaise;
    const size = difference < 0n ? -difference : difference;
    const isConvention = gap > 0n && size >= gap - TOLERANCE_PAISE && size <= gap + TOLERANCE_PAISE;
    if (isConvention) verdict = difference < 0n ? 'CONVENTION_SHORT' : 'CONVENTION_HIGHER';
    else verdict = difference < 0n ? 'SHORT' : 'HIGHER';
  }
  return { ...result, creditedPaise: credited, differencePaise: difference, verdict };
}

/**
 * Whether the rows could have come from a real passbook at all.
 *
 * Returns null when they could, or { row, reason } naming the row and the arithmetic that failed. The page prints that
 * sentence and stops: no interest figure, no verdict. A page that calls a passbook short on impossible numbers is worse
 * than one that says nothing.
 */
export function inputFault({ openingPaise, contributionsPaise, withdrawals = [] }) {
  if (openingPaise === null || openingPaise === undefined) return { row: 0, reason: 'no opening balance' };
  if (!Array.isArray(contributionsPaise) || contributionsPaise.length !== 12) return { row: 0, reason: 'not twelve months' };
  const opening = BigInt(openingPaise);
  const withdraw = new Array(12).fill(0n);
  for (const w of withdrawals) {
    if (!Number.isInteger(w.month) || w.month < 1 || w.month > 12) return { row: 0, reason: 'a withdrawal with no month' };
    if (BigInt(w.paise) < 0n) return { row: w.month, reason: 'a negative withdrawal' };
    withdraw[w.month - 1] += BigInt(w.paise);
  }
  let balance = opening;
  for (let m = 0; m < 12; m += 1) {
    const contribution = BigInt(contributionsPaise[m] ?? 0n);
    if (contribution < 0n) return { row: m + 1, reason: 'a negative contribution' };
    const next = balance + contribution - withdraw[m];
    if (next < 0n) return { row: m + 1, reason: 'the balance would go below nothing' };
    if (withdraw[m] > 0n && withdraw[m] > balance + contribution) return { row: m + 1, reason: 'a withdrawal larger than the balance behind it' };
    balance = next;
  }
  if (opening === 0n && contributionsPaise.every((p) => BigInt(p) === 0n)) return { row: 0, reason: 'no balance and no contributions' };
  return null;
}
