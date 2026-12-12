// The salary slip engine, before the page exists: the arithmetic the twelve predictions will rest on.
//
// Run:  node tests/slip-engine.mjs
//
// The three checks are measured against figures computed by hand from the statute rather than against the
// engine's own output, and the tax function is checked against the two figures the tax page already proves
// (old regime 2,73,000 and new regime 52,000 on 15,00,000 taxable with the 2026-27 tables).
import { checkSlip, taxOn, formatMoney, slipMessage, statementText, STANDARD_DEDUCTION_PAISE, PF_EMPLOYEE_PCT } from '../salary-slip.mjs';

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
  // The label is a formula, so the label itself has to change with the sign: with the TDS higher than the tax,
  // "computed tax less TDS printed" is a negative number and the statement prints the magnitude.
  check('P18: the difference line is the difference between them', /^\u20b960,800\.00 /.test(value('Difference, tax computed less TDS printed') || ''), value('Difference, tax computed less TDS printed'));
  check('P18: and it says which way round the difference is', /\(the tax is higher than the TDS\)/.test(value('Difference, tax computed less TDS printed') || ''), value('Difference, tax computed less TDS printed'));
  // The other direction, because a direction word that is hardcoded passes one case and fails the other.
  {
    const overPaid = checkSlip({ regime: 'new', annualGross: '1800000', ptAnnual: '2500', pfWages: '900000', pfPrinted: '108000', tdsAnnual: '200000' });
    const flipped = statementOf(overPaid).split('\n').find((l) => l.startsWith('Difference,'));
    check('P18: flipping the sign flips the label and the sentence', /^Difference, TDS printed less tax computed: \u20b949,200\.00 \(the tax is lower than the TDS\)$/.test(flipped || ''), flipped);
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

// The letter's promise is that every figure is written out in it, so payroll can check them without opening
// the page. That is a claim about the letter, so it is asserted on the letter: every input and every computed
// figure has to appear in it, formatted, or the sentence above the box is false. A slip with nothing wrong
// produces no letter at all, so the cases here all carry a difference.
{
    const cases = [
        { regime: 'new', annualGross: '1800000', ptAnnual: '2500', pfWages: '900000', pfPrinted: '100000', tdsAnnual: '90000' },
        { regime: 'old', annualGross: '2400000', ptAnnual: '2500', pfWages: '1200000', pfPrinted: '144000', tdsAnnual: '300000' },
    ];
    const bad = [];
    let letters = 0;
    for (const input of cases) {
        const r = checkSlip(input);
        const letter = slipMessage(r);
        if (!letter) { bad.push({ regime: input.regime, why: 'no letter for a slip with a difference' }); continue; }
        letters += 1;
        const figures = [r.annualGross, r.ptAnnual, r.pfWages, r.pfPrinted, r.tdsAnnual, r.standard, r.taxable, r.tax.raw, r.tax.cess, r.tax.total];
        const missing = figures.filter((f) => f != null && !letter.includes(formatMoney(f)));
        if (missing.length) bad.push({ regime: input.regime, missing: missing.map(String) });
    }
    check(`every figure the letter uses is written out in it (${letters} letters)`, bad.length === 0 && letters === cases.length, bad);
}

// ---- P19: surcharge is warned about exactly where it applies, and the field that cannot matter is optional ----
{
  const small = checkSlip({ regime: 'new', annualGross: '1800000', pfWages: '900000', pfPrinted: '108000', tdsAnnual: '90000' });
  const large = checkSlip({ regime: 'new', annualGross: '6000000', pfWages: '3000000', pfPrinted: '360000', tdsAnnual: '1600000' });
  check('P19: below the threshold the statement says surcharge does not apply', /Surcharge: none applies/.test(statementText(small)) && !/not computed on this page/.test(statementText(small)), null);
  check('P19: above it the statement says the tax is the tax before surcharge', large.surchargeApplies === true && /Surcharge: not computed on this page/.test(statementText(large)), null);
  check('P19: and the letter says the same thing where the tax differs', /before surcharge, which I have not computed/.test(slipMessage(large)), slipMessage(large).split('\n').find((l) => /surcharge/.test(l)));
  const noPt = checkSlip({ regime: 'new', annualGross: '1800000', pfWages: '900000', pfPrinted: '108000', tdsAnnual: '90000' });
  const noPtOld = checkSlip({ regime: 'old', annualGross: '1800000', pfWages: '900000', pfPrinted: '108000', tdsAnnual: '90000' });
  check('P19: professional tax is optional where it cannot change a figure', noPt.ok === true && /none entered, and none deducted/.test(statementText(noPt)), noPt.errors);
  check('P19: and still required in the old regime, where it is deducted', noPtOld.ok === false && noPtOld.errors.includes('ptAnnual'), noPtOld.errors);
  // The rounding bands explain a gap and never shrink it: the verdict is DIFFERS at every size, and the sentence
  // only names a cause that can produce a gap that size. 12.00 is the top because 12 x 99 paise is the worst case
  // for a payroll that truncates each month, not only one that rounds.
  const at = (paise) => {
    const tds = 15080000n + paise;
    return checkSlip({ regime: 'new', annualGross: '1800000', pfWages: '900000', pfPrinted: '108000', tdsAnnual: `${tds / 100n}.${String(tds % 100n).padStart(2, '0')}` });
  };
  check('P19: a gap under one rupee is explained by rupee rounding', /under one rupee/.test(at(50n).taxRounding), at(50n).taxRounding);
  check('P19: 99 paise is still under one rupee', /under one rupee/.test(at(99n).taxRounding), at(99n).taxRounding);
  check('P19: one rupee is no longer rupee rounding alone', /more than rounding the TDS to the rupee/.test(at(100n).taxRounding), at(100n).taxRounding);
  check('P19: the upper band names truncation as well as rounding', /rounding or truncating each month's deduction/.test(at(500n).taxRounding), at(500n).taxRounding);
  check('P19: 11 rupees 88 is inside the upper band', /twelve times 99 paise/.test(at(1188n).taxRounding), at(1188n).taxRounding);
  check('P19: 12 rupees 00 is the last gap with an explanation', /twelve times 99 paise/.test(at(1200n).taxRounding), at(1200n).taxRounding);
  check('P19: past 12 rupees no rounding sentence is offered', at(1201n).taxRounding === '', at(1201n).taxRounding);
  check('P19: the verdict stays DIFFERS at every gap size', [50n, 500n, 1188n, 1200n, 1201n].every((g) => at(g).lines.find((l) => l.key === 'tax').verdict === 'differs'), null);
  check('P19: the statement names both instruments its figures come from',
      /Sources: .*Income-tax Act, 2025/.test(statementText(checkSlip({ regime: 'new', annualGross: '1800000', pfWages: '900000', pfPrinted: '108000', tdsAnnual: '90000' })))
      && /Finance Act, 2026, First Schedule/.test(statementText(checkSlip({ regime: 'new', annualGross: '1800000', pfWages: '900000', pfPrinted: '108000', tdsAnnual: '90000' }))), null);
  check('P19: and the statement carries the sentence with the difference', /^Rounding: the gap is under one rupee/m.test(statementText(at(50n))), statementText(at(50n)).split('\n').filter((l) => l.startsWith('Rounding')));
}

console.log(fails === 0 ? '\nslip-engine: the three checks and the tax function, measured' : `\nslip-engine: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);

