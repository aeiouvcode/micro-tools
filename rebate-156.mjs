// The rebate on tax for a resident individual, section 156 of the Income-tax Act, 2025 - which is what section 87A
// of the 1961 Act became. The page is written against the section text, not against a remembered summary of it.
//
// The tax itself is an input, not something this engine derives: the rebate is computed from the tax payable, and a
// page that also carried a slab table would be carrying figures this lane has not read for the year it names. So the
// reader brings the tax payable - from their own computation or the Department's calculator - and this page answers
// the rebate question, including the marginal relief, which is the part people get wrong.
import { formatMoney } from './money.mjs';

export const RULES = {
  plainLimitPaise: 50000000n,          // 156(1): Rs 5,00,000 for any resident individual
  plainCapPaise: 1250000n,             // Rs 12,500
  newLimitPaise: 120000000n,           // 156(2)(a): Rs 12,00,000 under the section 202(1) rates
  newCapPaise: 6000000n,               // Rs 60,000
  act: 'Income-tax Act, 2025',
  section: '156',
};

const toPaise = (rupees) => {
  const s = String(rupees).trim().replace(/[,₹\s]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  return BigInt(whole) * 100n + BigInt((frac + '00').slice(0, 2));
};

export function compute(input) {
  const income = toPaise(input.income);
  if (income === null) return { fault: 'Give the total income as an amount, with up to two decimal places.' };
  if (income <= 0n) return { fault: 'A total income of zero has no tax to rebate.' };
  const tax = toPaise(input.taxPayable);
  if (tax === null) return { fault: 'Give the tax payable before the rebate as an amount, with up to two decimal places.' };
  const regime = String(input.regime || '').trim();
  if (regime !== 'new' && regime !== 'old') return { fault: 'Say which rates the tax was worked out under: the section 202(1) rates, or the rates that carry the lower rebate limit.' };

  const underNew = regime === 'new';
  const limit = underNew ? RULES.newLimitPaise : RULES.plainLimitPaise;
  const cap = underNew ? RULES.newCapPaise : RULES.plainCapPaise;

  let rebate = 0n;
  let reason;
  if (income <= limit) {
    rebate = tax < cap ? tax : cap;
    reason = income === limit ? 'at-the-limit' : 'under-the-limit';
  } else if (underNew) {
    // 156(2)(b): where the tax payable exceeds the amount by which the income goes over Rs 12,00,000, the rebate is
    // that excess. So crossing the limit costs at most the crossing.
    const excess = income - limit;
    rebate = tax > excess ? tax - excess : 0n;
    reason = rebate > 0n ? 'marginal-relief' : 'over-the-limit';
  } else {
    rebate = 0n;
    reason = 'over-the-limit';
  }
  if (rebate > tax) rebate = tax;   // 156(3)

  return { fault: null, income, tax, regime, limit, cap, rebate, taxAfter: tax - rebate, reason, excess: income > limit ? income - limit : 0n };
}

export { toPaise, formatMoney };
