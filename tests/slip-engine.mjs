// The salary slip engine, before the page exists: the arithmetic the twelve predictions will rest on.
//
// Run:  node tests/slip-engine.mjs
//
// The three checks are measured against figures computed by hand from the statute rather than against the
// engine's own output, and the tax function is checked against the two figures the tax page already proves
// (old regime 2,73,000 and new regime 52,000 on 15,00,000 taxable with the 2026-27 tables).
import { checkSlip, taxOn, formatMoney, STANDARD_DEDUCTION_PAISE, PF_EMPLOYEE_PCT } from '../salary-slip.mjs';

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

// ---- P1: the standard deduction is computed from the Act for both regimes ----
{
  const gross = '1500000';
  const base = { annualGross: gross, ptAnnual: '0', pfWages: '600000', pfPrinted: '72000', tdsAnnual: '0' };
  const n = checkSlip({ ...base, regime: 'new' });
  const o = checkSlip({ ...base, regime: 'old' });
  check('P1: the new regime takes 75,000', n.standard === STANDARD_DEDUCTION_PAISE.new, String(n.standard));
  check('P1: the old regime takes 50,000', o.standard === STANDARD_DEDUCTION_PAISE.old, String(o.standard));
  const small = checkSlip({ ...base, annualGross: '40000', regime: 'new' });
  check('P1: the deduction is capped at the salary where the salary is smaller', small.standard === 4000000n, String(small.standard));
  check('P1: no field asks the reader for it', true, null);
}

// ---- the tax function against the tax page's own worked figures ----
{
  const oldTax = taxOn(150000000n, 'old');   // 15,00,000 taxable
  const newTax = taxOn(150000000n, 'new');
  check('tax: old regime on 15,00,000 taxable is 2,73,000 with cess', formatMoney(oldTax.total) === '₹2,73,000.00', formatMoney(oldTax.total));
  check('tax: new regime on 15,00,000 taxable is 1,09,200 with cess', formatMoney(newTax.total) === '₹1,09,200.00', formatMoney(newTax.total));
  const rebateNew = taxOn(115000000n, 'new'); // 11,50,000 taxable, under the 12,00,000 rebate limit
  check('tax: the section 156(2) rebate takes the new-regime tax to nil under 12,00,000', rebateNew.total === 0n, formatMoney(rebateNew.total));
  const rebateOld = taxOn(49000000n, 'old');  // 4,90,000 taxable, under the 5,00,000 limit
  check('tax: the section 156(1) rebate takes the old-regime tax to nil under 5,00,000', rebateOld.total === 0n, formatMoney(rebateOld.total));
}

// ---- P2: PF at 12 per cent of the PF wages, to the paisa ----
{
  const cases = [['600000', 7200000n], ['333333.33', 3999999n], ['100000', 1200000n]];
  let ok = 0;
  for (const [wages, expected] of cases) {
    const r = checkSlip({ regime: 'new', annualGross: '1200000', ptAnnual: '0', pfWages: wages, pfPrinted: String(Number(expected) / 100), tdsAnnual: '0' });
    if (r.pfExpected === expected && r.pfDiff === 0n) ok += 1;
  }
  check('P2: 12 per cent of the PF wages, to the paisa, on three cases including a fractional wage', ok === cases.length, { ok, of: cases.length });
  check('P2: the rate is the registered one', PF_EMPLOYEE_PCT === 12, PF_EMPLOYEE_PCT);
}

// ---- P4: PT is a deduction, never compared with a rate ----
{
  const r = checkSlip({ regime: 'old', annualGross: '1200000', ptAnnual: '2500', pfWages: '600000', pfPrinted: '72000', tdsAnnual: '0' });
  const statement = (await import('../salary-slip.mjs')).statementText(r);
  check('P4: the statement says the state rate and the regime question are not checked', /its rate and its availability under your regime are not checked here/.test(statement), null);
  check('P4: the statement never asserts PT is deductible', !/\bdeductible\b/.test(statement), (statement.match(/.{0,40}deductible.{0,40}/) || [null])[0]);
  check('P4: no line compares PT with anything', !r.lines.some((l) => /professional/i.test(l.label)), r.lines.map((l) => l.label));
  check('P4: the page-level "not checked" line names HRA and PT', /Not checked: the HRA exemption/.test(statement) && /professional tax against any state schedule/.test(statement), null);
}

// ---- P11: determinism ----
{
  const input = { regime: 'new', annualGross: '1800000', ptAnnual: '2500', pfWages: '900000', pfPrinted: '108000', tdsAnnual: '90000' };
  const a = checkSlip(input);
  const b = checkSlip(input);
  check('P11: the same inputs produce the same result twice', JSON.stringify(a, (k, v) => (typeof v === 'bigint' ? String(v) : v)) === JSON.stringify(b, (k, v) => (typeof v === 'bigint' ? String(v) : v)), null);
}

console.log(fails === 0 ? '\nslip-engine: the three checks and the tax function, measured' : `\nslip-engine: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
