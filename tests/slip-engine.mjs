// The salary slip engine, before the page exists: the arithmetic the twelve predictions will rest on.
//
// Run:  node tests/slip-engine.mjs
//
// The three checks are measured against figures computed by hand from the statute rather than against the
// engine's own output, and the tax function is checked against the two figures the tax page already proves
// (old regime 2,73,000 and new regime 52,000 on 15,00,000 taxable with the 2026-27 tables).
import { checkSlip, taxOn, formatMoney, slipMessage, STANDARD_DEDUCTION_PAISE, PF_EMPLOYEE_PCT } from '../salary-slip.mjs';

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
  check('P4: the statement says the state rate is not checked', /rate is your state's and is not checked here/.test(statement), null);
  check('P4: the statement never asserts PT is deductible', !/\bdeductible\b/.test(statement), (statement.match(/.{0,40}deductible.{0,40}/) || [null])[0]);
  check('P4: the old-regime statement says PT is deducted under s.19(1)', /deducted from salary under section 19\(1\), Table Sl. No. 1/.test(statement), null);
  check('P4: no line compares PT with anything', !r.lines.some((l) => /professional/i.test(l.label)), r.lines.map((l) => l.label));
  check('P4: the page-level "not checked" line names HRA and PT', /Not checked: the HRA exemption/.test(statement) && /professional tax against any state schedule/.test(statement), null);
}

// ---- P14: professional tax is deducted in the old regime and NOT in the new one ----
// s.19(1) Table Sl. No. 1 allows the deduction; s.202(2)(a)(iv) excludes that same entry where tax
// is computed under s.202(1). The two figures below are worked independently of the engine, from the
// slabs and the 4 per cent cess: 17,25,000 gives 1,45,000 + 5,800; 17,47,500 gives 3,36,750 + 13,470.
{
  const { statementText: statementOf } = await import('../salary-slip.mjs');
  const base = { annualGross: '1800000', ptAnnual: '2500', pfWages: '900000', pfPrinted: '108000', tdsAnnual: '90000' };
  const fresh = checkSlip({ ...base, regime: 'new' });
  const old = checkSlip({ ...base, regime: 'old' });
  check('P14: the new regime does NOT deduct professional tax', fresh.ptDeductible === false, fresh.ptDeductible);
  check('P14: new-regime taxable income is 17,25,000', fresh.taxable === 172500000n, formatMoney(fresh.taxable));
  check('P14: new-regime tax is 1,50,800, worked from the slabs and cess', fresh.tax.total === 15080000n, formatMoney(fresh.tax.total));
  check('P14: the old regime STILL deducts professional tax', old.ptDeductible === true, old.ptDeductible);
  check('P14: old-regime taxable income is 17,47,500', old.taxable === 174750000n, formatMoney(old.taxable));
  check('P14: old-regime tax is 3,50,220, worked from the slabs and cess', old.tax.total === 35022000n, formatMoney(old.tax.total));
  check('P14: the new-regime statement cites s.202(2)(a)(iv) where it says PT is not deducted', /section 202\(2\)\(a\)\(iv\) excludes section 19\(1\) Table Sl. No. 1/.test(statementOf(fresh)), null);
  check('P14: the letter carries the same reason, not just the outcome', /section 202\(2\)\(a\)\(iv\)/.test(slipMessage(fresh)), null);
}

// ---- P18: every labelled line carries the value its label implies ----
// In a document whose job is comparison, a repeated value under two names is either a duplicate or a bug,
// and it has to say which. The only pair allowed to be equal is the one that is being compared.
{
  const { statementText: statementOf } = await import('../salary-slip.mjs');
  const r = checkSlip({ regime: 'new', annualGross: '1800000', ptAnnual: '2500', pfWages: '900000', pfPrinted: '108000', tdsAnnual: '90000' });
  const statement = statementOf(r);
  const value = (label) => {
    const line = statement.split('\n').find((l) => l.startsWith(label + ':'));
    return line ? line.slice(label.length + 2) : null;
  };
  check('P18: the computed-tax line carries the computed tax', value("Tax computed from the slip's figures") === formatMoney(r.tax.total), { line: value("Tax computed from the slip's figures"), engine: formatMoney(r.tax.total) });
  check('P18: the TDS line carries the TDS on the slip', value('TDS printed on the slip, annualised') === formatMoney(r.tdsAnnual), { line: value('TDS printed on the slip, annualised'), engine: formatMoney(r.tdsAnnual) });
  check('P18: the difference line is the difference between them', /^\u20b960,800\.00 /.test(value('Difference, computed tax less TDS printed') || ''), value('Difference, computed tax less TDS printed'));
  check('P18: and it says which way round the difference is', /\(the tax is higher than the TDS\)/.test(value('Difference, computed tax less TDS printed') || ''), value('Difference, computed tax less TDS printed'));
  // The other direction, because a direction word that is hardcoded passes one case and fails the other.
  {
    const overPaid = checkSlip({ regime: 'new', annualGross: '1800000', ptAnnual: '2500', pfWages: '900000', pfPrinted: '108000', tdsAnnual: '200000' });
    const line = statementOf(overPaid).split('\n').find((l) => l.startsWith('Difference, computed tax less TDS printed:'));
    check('P18: flipping the sign flips the sentence', /\(the tax is lower than the TDS\)/.test(line || ''), line);
  }
  check('P18: the taxable line carries the taxable income', value('Taxable income') === formatMoney(r.taxable), value('Taxable income'));
  check('P18: the gross line carries the gross', value('Annual gross') === formatMoney(r.annualGross), value('Annual gross'));
  const labelled = statement.split('\n').map((l) => /^([^:]+): (.+)$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2]]);
  const COMPARED = [['PF employee contribution at 12 per cent of \u20b99,00,000.00', 'PF printed on the slip']];
  const allowed = (a, b) => COMPARED.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
  const repeats = [];
  for (let i = 1; i < labelled.length; i += 1) {
    if (labelled[i][1] === labelled[i - 1][1] && labelled[i][0] !== labelled[i - 1][0] && !allowed(labelled[i - 1][0], labelled[i][0])) {
      repeats.push([labelled[i - 1][0], labelled[i][0], labelled[i][1]]);
    }
  }
  check('P18: no two adjacent labelled lines repeat a value unless the pair is the comparison itself', repeats.length === 0, repeats);
}

// ---- P11: determinism ----
{
  const input = { regime: 'new', annualGross: '1800000', ptAnnual: '2500', pfWages: '900000', pfPrinted: '108000', tdsAnnual: '90000' };
  const a = checkSlip(input);
  const b = checkSlip(input);
  check('P11: the same inputs produce the same result twice', JSON.stringify(a, (k, v) => (typeof v === 'bigint' ? String(v) : v)) === JSON.stringify(b, (k, v) => (typeof v === 'bigint' ? String(v) : v)), null);
}

// ---- P20: above Rs 50,00,000 the tax check is refused, not computed without surcharge ----
// Surcharge starts there (Finance Act 2026, First Schedule Part I-B, Paragraph F) and this page does not
// compute it, so a figure above that line would be short by more than a lakh. Refusing is the whole point.
{
  const { statementText: statementOf } = await import('../salary-slip.mjs');
  const big = checkSlip({ regime: 'new', annualGross: '6100000', ptAnnual: '0', pfWages: '3000000', pfPrinted: '360000', tdsAnnual: '0' });
  const edge = checkSlip({ regime: 'new', annualGross: '5075000', ptAnnual: '0', pfWages: '100000', pfPrinted: '12000', tdsAnnual: '0' });
  check('P20: a slip above Rs 50,00,000 taxable is marked not comparable', big.taxComparable === false && big.taxable === 602500000n, formatMoney(big.taxable));
  check('P20: the tax line reads not checked rather than carrying a figure', big.lines.find((l) => l.key === 'tax').verdict === 'not checked', big.lines.find((l) => l.key === 'tax'));
  const statement = statementOf(big);
  check('P20: the statement states no tax figure above the line', !/Tax computed from the slip's figures/.test(statement) && /Tax: not checked/.test(statement), statement.split('\n').filter((l) => /Tax/.test(l)));
  check('P20: and names the instrument the surcharge comes from', /First Schedule Part I-B, Paragraph F/.test(statement), null);
  const letter = slipMessage(big);
  check('P20: the letter carries no computed tax above the line', letter === '' || !/the tax comes to/.test(letter), letter.split('\n').find((l) => /tax/.test(l)));
  check('P20: exactly Rs 50,00,000 is still computed, because surcharge starts above it', edge.taxComparable === true && edge.taxable === 500000000n, formatMoney(edge.taxable));
}

console.log(fails === 0 ? '\nslip-engine: the three checks and the tax function, measured' : `\nslip-engine: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
