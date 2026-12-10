// The one EMI formula the fleet uses, lifted verbatim from emi-prepayment.html.
// tests/lq-crosscheck.mjs asserts emi-prepayment.html still contains this exact text, with a
// mutated copy as the positive control, so a change on one side cannot drift the other silently.
export function emiFor(p,r,n){if(n<=0)return 0;if(r===0)return p/n;return p*r/(1-Math.pow(1+r,-n))}
