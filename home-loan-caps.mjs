// What a year's home-loan interest and principal are actually worth as deductions, and the sentence that matters
// more than either figure: under the section 202(1) rates neither deduction is allowed at all.
//
// The caps come from the Income Tax Department's "Threshold limits under Income-tax Act" page read on 17 December
// 2026: 24(b) up to Rs 2,00,000 of interest on a self-occupied house property, and since assessment year 2020-21
// that is the aggregate across two self-occupied properties; 80C a shared ceiling of Rs 1,50,000 with 80CCC and
// 80CCD(1). The page states the caps as rupees and the reader's own other 80C contributions are an input, because
// the ceiling is shared and a page that treated it as 80C's own allowance would overstate the deduction.
import { formatMoney } from './money.mjs';

export const RULES = {
  interestCapPaise: 20000000n,   // 24(b): Rs 2,00,000
  eightyCCeilingPaise: 15000000n, // 80C, shared with 80CCC and 80CCD(1): Rs 1,50,000
  source: 'Income Tax Department, Threshold limits under Income-tax Act',
};

const toPaise = (rupees) => {
  const s = String(rupees).trim().replace(/[,₹\s]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  return BigInt(whole) * 100n + BigInt((frac + '00').slice(0, 2));
};

export function compute(input) {
  const regime = String(input.regime || '').trim();
  if (regime !== 'old' && regime !== 'new') return { fault: 'Say which rates the year is being taxed under.' };
  const property = String(input.property || 'self-occupied').trim();
  if (property !== 'self-occupied') return { fault: 'This check covers a self-occupied house property. A let-out property has its own rules, and this page would give you the wrong answer for one.' };
  const interest = toPaise(input.interest);
  const principal = toPaise(input.principal);
  const other80C = toPaise(input.other80C || '0');
  if (interest === null || principal === null || other80C === null) return { fault: 'Give the interest, the principal and any other 80C contributions as amounts, with up to two decimal places.' };
  if (interest === 0n && principal === 0n) return { fault: 'There is nothing to allow on a year with no interest and no principal.' };

  // The new regime's answer is not an error: it is the answer, and it is the most useful sentence on the page.
  if (regime === 'new') {
    return { fault: null, regime, disallowed: true, interest, principal, other80C,
             interestAllowed: 0n, principalAllowed: 0n, total: 0n };
  }

  const interestAllowed = interest > RULES.interestCapPaise ? RULES.interestCapPaise : interest;
  const room = other80C >= RULES.eightyCCeilingPaise ? 0n : RULES.eightyCCeilingPaise - other80C;
  const principalAllowed = principal > room ? room : principal;
  return {
    fault: null, regime, disallowed: false, interest, principal, other80C,
    interestAllowed, principalAllowed, total: interestAllowed + principalAllowed,
    room, interestOverCap: interest > RULES.interestCapPaise ? interest - RULES.interestCapPaise : 0n,
  };
}

export { toPaise, formatMoney };
