// Tax on a sale of listed equity shares, equity-oriented fund units or business trust units, for a transfer on or
// after 23 July 2024. Two rates, one exemption, one holding line, and the exemption is per year, which is the part
// a single sale cannot know by itself - so the reader brings what they have already used.
//
// Money is integer paise throughout, the way money.mjs states it, and tax is rounded once at the end.
import { formatMoney } from './money.mjs';

export const RULES = {
  shortRateNumerator: 200n,         // Section 111A, 20%: 200 parts per thousand, so both rates share a denominator
  longRateNumerator: 125n,          // Section 112A, 12.5%
  rateDenominator: 1000n,           // both rates are carried as parts per thousand so the maths stays integer
  longExemptionPaise: 12500000n,    // Rs 1,25,000 in paise
  holdingMonths: 12,
  effectiveFrom: '2024-07-23',
};

const toPaise = (rupees) => {
  const s = String(rupees).trim().replace(/[,₹\s]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  return BigInt(whole) * 100n + BigInt((frac + '00').slice(0, 2));
};

const parseDate = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return { y, m: mo, d, t: date.getTime() };
};

// Long-term means held for MORE than twelve months: a sale on the same day-of-month twelve months later is still
// short-term, which is the boundary the official page states as "not more than 24 months ... reduced to 12".
const term = (buy, sell) => {
  const months = (sell.y - buy.y) * 12 + (sell.m - buy.m) - (sell.d < buy.d ? 1 : 0);
  return months > RULES.holdingMonths ? 'long' : 'short';
};

export function compute(input) {
  const buy = parseDate(input.buyDate);
  const sell = parseDate(input.sellDate);
  if (!buy || !sell) return { fault: 'Give both dates as real calendar dates.' };
  if (sell.t < buy.t) return { fault: 'The sale date is before the purchase date.' };
  if (sell.t < Date.parse(RULES.effectiveFrom + 'T00:00:00Z')) {
    return { fault: 'This check covers sales on or after 23 July 2024. An earlier sale was taxed under the rules that applied then, and this page would give you the wrong answer.' };
  }
  const sale = toPaise(input.saleValue);
  const cost = toPaise(input.costValue);
  const used = toPaise(input.longUsed || '0');
  if (sale === null || cost === null || used === null) return { fault: 'Give the sale value, the cost and the exemption already used as amounts, with up to two decimal places.' };

  const gain = sale - cost;
  const held = term(buy, sell);
  const remaining = RULES.longExemptionPaise > used ? RULES.longExemptionPaise - used : 0n;
  const taxable = held === 'long' ? (gain > remaining ? gain - remaining : 0n) : (gain > 0n ? gain : 0n);
  const rateNumerator = held === 'long' ? RULES.longRateNumerator : RULES.shortRateNumerator;
  // One rounding, at the end: half a paise rounds up.
  const tax = taxable > 0n ? (taxable * rateNumerator + RULES.rateDenominator / 2n) / RULES.rateDenominator : 0n;

  return {
    fault: null, gain, held, remaining, taxable, tax,
    ratePercent: Number(rateNumerator) / Number(RULES.rateDenominator) * 100,
    sale, cost, used,
    effectiveOnGain: gain > 0n ? Number(tax) / Number(gain) * 100 : 0,
  };
}

export { toPaise, formatMoney };
