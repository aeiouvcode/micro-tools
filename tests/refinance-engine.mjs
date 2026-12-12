// The refinance page, measured against arithmetic that does not use the page's own code.
//
// Run:  node tests/refinance-engine.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { refinance, verdictText, cautionText, statementText, readInput, formatMoney } from '../refinance.mjs';

let fails = 0;
const check = (name, ok, detail) => {
    if (ok) { console.log(`ok   ${name}`); return; }
    fails += 1;
    console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

const caseOf = (balance, oldPct, oldMonths, newPct, newMonths, fees, horizon) => refinance({
    balancePaise: BigInt(balance) * 100n, oldPct, oldMonths, newPct, newMonths, feesPaise: BigInt(fees) * 100n, horizon,
});

// ---- 1. The identity case ----------------------------------------------------------------------------
{
    const same = caseOf(1000000, 9.5, 180, 9.5, 180, 0, 24);
    check('the same rate, term and no costs show no difference at all',
        same.interestSavingPaise === 0n && same.balanceDifferencePaise === 0n && same.monthlyDifferencePaise === 0n && same.breakEvenMonth === 1,
        { saving: formatMoney(same.interestSavingPaise), balance: formatMoney(same.balanceDifferencePaise), monthly: formatMoney(same.monthlyDifferencePaise), breakEven: same.breakEvenMonth });
    check('and the verdict says the rate is unchanged rather than that it falls',
        /The rate is unchanged at 9\.50%/.test(verdictText(same)), verdictText(same));
}

// ---- 2. The comparison: balance at the horizon and the monthly cash difference -----------------------
{
    const shorter = caseOf(1000000, 9.5, 180, 9.5, 120, 0, 36);
    check('a shorter term at the same rate still reports the extra principal repaid as a smaller balance',
        shorter.balanceDifferencePaise > 0n && shorter.monthlyDifferencePaise > 0n, { balance: formatMoney(shorter.balanceDifferencePaise), monthly: formatMoney(shorter.monthlyDifferencePaise) });
    check('and the verdict states the monthly cash it costs to get there', /for ₹2,497\.51 more every month/.test(verdictText(shorter)), verdictText(shorter));
    const longer = caseOf(1000000, 9.5, 180, 8.5, 240, 0, 36);
    check('a longer term at a lower rate reports a larger balance and a smaller payment',
        longer.balanceDifferencePaise < 0n && longer.monthlyDifferencePaise < 0n, { balance: formatMoney(longer.balanceDifferencePaise), monthly: formatMoney(longer.monthlyDifferencePaise) });
    check('and its verdict says you owe more at that point', /you owe ₹[0-9,]+\.\d\d more at that point/.test(verdictText(longer)), verdictText(longer));
}

// ---- 3. The break-even month -------------------------------------------------------------------------
{
    const r = caseOf(1000000, 9.5, 180, 8.5, 180, 25000, 36);
    const at = (m) => caseOf(1000000, 9.5, 180, 8.5, 180, 25000, m).interestSavingPaise;
    check('the break-even month is the first month the saving is not negative',
        r.breakEvenMonth === 31 && at(30) < 0n && at(31) >= 0n, { breakEven: r.breakEvenMonth, month30: formatMoney(at(30)), month31: formatMoney(at(31)) });
    const never = caseOf(1000000, 9.5, 180, 9.5, 180, 100000, 36);
    check('costs that never pay back leave the break-even empty', never.breakEvenMonth === null, never.breakEvenMonth);
}

// ---- Against the decimal oracle ----------------------------------------------------------------------
{
    const oracle = JSON.parse(execFileSync('python3', [new URL('./refinance-oracle.py', import.meta.url).pathname], { encoding: 'utf8' }));
    const CASES = [
        [1000000, 9.5, 180, 8.5, 180, 25000, 36],
        [1000000, 9.5, 180, 8.5, 120, 25000, 36],
        [1000000, 9.5, 180, 9.5, 180, 0, 24],
        [2000000, 10, 240, 8.75, 240, 40000, 60],
        [750000, 11, 84, 9.25, 60, 15000, 24],
    ];
    const rupees = (paise) => Number(paise) / 100;
    const mismatches = [];
    CASES.forEach((c, i) => {
        const row = oracle[i];
        const r = caseOf(...c);
        const gaps = {
            interestSaving: Math.abs(rupees(r.interestSavingPaise) - Number(row.interestSaving)),
            balanceDifference: Math.abs(rupees(r.balanceDifferencePaise) - Number(row.balanceDifference)),
            monthlyDifference: Math.abs(rupees(r.monthlyDifferencePaise) - Number(row.monthlyDifference)),
        };
        if (gaps.interestSaving > 2 || gaps.balanceDifference > 2 || gaps.monthlyDifference > 0.05 || r.breakEvenMonth !== row.breakEven) {
            mismatches.push({ c, gaps, breakEven: r.breakEvenMonth, oracleBreakEven: row.breakEven });
        }
    });
    check('every figure agrees with an independent decimal schedule, and every break-even month matches exactly', mismatches.length === 0, mismatches);
}

// ---- Validation --------------------------------------------------------------------------------------
{
    const base = { balance: '1000000', oldRate: '9.5', oldMonths: '180', newRate: '8.5', newMonths: '120', fees: '25000', horizon: '36' };
    check('a blank field is named, not read as zero', readInput({ ...base, oldMonths: '' }).errors.some((e) => /months left on the current plan/.test(e)), readInput({ ...base, oldMonths: '' }).errors);
    check('switch costs equal to the balance are refused', readInput({ ...base, fees: '1000000' }).errors.some((e) => /smaller than the balance/.test(e)), readInput({ ...base, fees: '1000000' }).errors);
    check('and costs above it are refused too', readInput({ ...base, fees: '1200000' }).errors.some((e) => /smaller than the balance/.test(e)), readInput({ ...base, fees: '1200000' }).errors);
    check('a horizon longer than either term is accepted and clamps', readInput({ ...base, horizon: '600' }).errors.length === 0, null);
    const clamped = caseOf(1000000, 9.5, 60, 8.5, 60, 25000, 600);
    check('past both terms the horizon figures are the full-term ones',
        clamped.interestSavingPaise === clamped.fullTermSavingPaise && clamped.oldPlan.balanceAtHorizonPaise === 0n, { horizon: formatMoney(clamped.interestSavingPaise), full: formatMoney(clamped.fullTermSavingPaise) });
}

// ---- The statement, and the page that must keep showing the balance row ------------------------------
{
    const r = caseOf(1000000, 9.5, 180, 8.5, 120, 25000, 36);
    const s = statementText(r);
    const needs = ['balance at month 36', 'principal repaid to month 36', 'monthly payment', 'interest over the whole term'];
    const missing = needs.filter((n) => !s.includes(n));
    check('the statement carries the balance, the principal repaid and the whole-term interest', missing.length === 0, missing);
    check('the caution says the terms differ and why that matters', /terms differ/.test(cautionText(r)), cautionText(r).slice(0, 120));
    const page = readFileSync(new URL('../loan-refinance-break-even.html', import.meta.url), 'utf8');
    check('the page still shows the balance you owe and the monthly payment rows',
        page.includes('Balance you owe then') && page.includes('Principal repaid by then') && page.includes('Monthly payment'), null);
}

console.log(fails === 0 ? '\nrefinance-engine: the two schedules, the three comparisons and the break-even month, measured against independent arithmetic' : `\nrefinance-engine: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
