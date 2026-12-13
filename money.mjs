// The one money formatter. Indian grouping is the last three digits, then pairs to the left of them; western
// grouping is threes the whole way. Fourteen pages printed money through a copy of this rule and one copy had lost
// the last-three step, so 100 printed as 1,00 on a live page. This file is where the rule lives; each builder inlines
// it into the page it writes, so a page still ships one copy of one function without a second request.
// tests/money-format.mjs asserts the rendered string at every boundary from 99 upward.

/** Format integer paise as money, grouping rupees the Indian way unless the currency says otherwise. */
export function formatMoney(paise, currency = '₹') {
  const negative = paise < 0n;
  const magnitude = negative ? -paise : paise;
  const whole = (magnitude / 100n).toString();
  const fraction = (magnitude % 100n).toString().padStart(2, '0');
  const grouped = currency === '₹'
    ? (whole.length > 3 ? whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + whole.slice(-3) : whole)
    : whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '−' : ''}${currency}${grouped}.${fraction}`;
}

/** The same figure without its sign, for a difference that is stated in words as above or below. */
export const amount = (paise, currency = '₹') => formatMoney(paise < 0n ? -paise : paise, currency);

/**
 * The unit is in the name, deliberately. A consolidation that hands a figure to a formatter has one way to be wrong
 * that no arithmetic check catches: passing rupees where paise were expected, or the reverse, which renders a figure a
 * hundred times out with no error anywhere. So there is no bare entry: a caller picks the one that names the unit it
 * holds, and a reader of the call site can see which. This takes rupees as a number or a string, rounds half away from
 * zero to the paisa, and hands paise to the one formatter.
 */
export function formatRupees(rupees, currency = '₹') {
  const value = typeof rupees === 'string' ? Number(rupees.replace(/[\s,]/g, '')) : Number(rupees);
  if (!Number.isFinite(value)) throw new Error('formatRupees: a rupee figure must be a finite number');
  const paise = BigInt(Math.round(Math.abs(value) * 100)) * (value < 0 ? -1n : 1n);
  return formatMoney(paise, currency);
}
