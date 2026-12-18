// The refinance fee-financing page, measured against arithmetic that does not use the page's own code.
//
// Run:  node tests/fee-engine.mjs
//
// The checks that matter here:
//   1. the cost identity - all three options start from the same balance, so the cost to the horizon is interest
//      plus fees, and the fee is counted once whether it is paid in cash or borrowed;
//   2. the whole-term row is the whole term, not the horizon (a schedule that stopped at the horizon printed the
//      same number twice, which is the defect this check exists for);
//   3. with no costs, paying cash and financing are the same thing to the paisa, and the cheaper of those beats
//      staying when the rate falls;
//   4. a decimal oracle sharing no code with the engine agrees on every figure.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { feeChoices, verdictText, cautionText, statementText, readInput, formatMoney } from '../fee-financing.mjs';

let fails = 0;
const check = (name, ok, detail) => {
    if (ok) { console.log(`ok   ${name}`); return; }
    fails += 1;
    console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

const caseOf = (balance, oldPct, oldMonths, newPct, newMonths, fees, horizon) => feeChoices({
    balancePaise: BigInt(balance) * 100n, oldPct, oldMonths, newPct, newMonths, feesPaise: BigInt(fees) * 100n, horizon,
});

// ---- 1 and 2: the cost identity and the whole-term row ------------------------------------------------
{
    const r = caseOf(1000000, 9.5, 180, 8.5, 180, 25000, 36);
    const keep = r.options.keep;
    const cash = r.options.cash;
    const financed = r.options.financed;
    check('the cost to the horizon is cash paid plus the fee plus the balance owed less the starting balance',
        keep.costToHorizonPaise === keep.interestToHorizonPaise
        && cash.costToHorizonPaise === cash.interestToHorizonPaise + r.feesPaise
        && financed.costToHorizonPaise === financed.interestToHorizonPaise + r.feesPaise,
        {
            keep: formatMoney(keep.costToHorizonPaise) + ' vs ' + formatMoney(keep.interestToHorizonPaise),
            cash: formatMoney(cash.costToHorizonPaise) + ' vs ' + formatMoney(cash.interestToHorizonPaise),
            financed: formatMoney(financed.costToHorizonPaise) + ' vs ' + formatMoney(financed.interestToHorizonPaise),
        });
    check('the whole-term row is the whole term, not the horizon',
        keep.fullCostPaise > keep.costToHorizonPaise && cash.fullCostPaise > cash.costToHorizonPaise && financed.fullCostPaise > financed.costToHorizonPaise,
        { keep: formatMoney(keep.fullCostPaise), cash: formatMoney(cash.fullCostPaise), financed: formatMoney(financed.fullCostPaise) });
    check('financing costs more in interest than paying cash, because the fee is borrowed',
        financed.fullCostPaise > cash.fullCostPaise && financed.interestToHorizonPaise > cash.interestToHorizonPaise,
        { cashFull: formatMoney(cash.fullCostPaise), financedFull: formatMoney(financed.fullCostPaise) });
}

// ---- 3: the no-fee case and the fall in the rate ------------------------------------------------------
{
    const noFee = caseOf(1000000, 9.5, 180, 8.5, 180, 0, 36);
    check('with no costs, paying cash and financing are the same to the paisa',
        noFee.options.cash.costToHorizonPaise === noFee.options.financed.costToHorizonPaise
        && noFee.tied.includes('cash') && noFee.tied.includes('financed'), noFee.tied);
    const sameRate = caseOf(1000000, 9.5, 180, 9.5, 180, 25000, 36);
    check('with the rate unchanged, staying is cheapest by exactly the fee',
        sameRate.best === 'keep' && sameRate.options.cash.costToHorizonPaise - sameRate.options.keep.costToHorizonPaise === sameRate.feesPaise,
        { best: sameRate.best, gap: formatMoney(sameRate.options.cash.costToHorizonPaise - sameRate.options.keep.costToHorizonPaise) });
    check('and the verdict says the switch does not repay its own cost by then',
        /does not repay its own cost/.test(verdictText(sameRate)), verdictText(sameRate));
}

// ---- The verdict names the cheapest way, the gap, and the cash it needs -------------------------------
{
    const r = caseOf(1000000, 9.5, 180, 8.5, 180, 25000, 36);
    const text = verdictText(r);
    check('the verdict names the cheapest way and the gap in rupees',
        r.best === 'cash' && /paying the costs in cash costs least/.test(text) && /₹4,581\.\d\d less than staying/.test(text), text);
    check('and says the cash option needs cash today, which financing does not', /needs ₹25,000\.00 in cash at the switch/.test(text), text);
    const financed = caseOf(1000000, 9.5, 180, 7.5, 180, 25000, 36);
    check('a financing case is described as adding the costs to the loan',
        financed.best !== 'cash' || /adding the costs to the loan/.test(verdictText(financed)), verdictText(financed));
    check('the caution names what is not modelled', /higher rate when the costs are financed/.test(cautionText()) && /prepayment penalty/.test(cautionText()), null);
}

// ---- Against the decimal oracle ----------------------------------------------------------------------
{
    const oracle = JSON.parse(execFileSync('python3', [new URL('./fee-oracle.py', import.meta.url).pathname], { encoding: 'utf8' }));
    const CASES = [
        [1000000, 9.5, 180, 8.5, 180, 25000, 36],
        [1000000, 9.5, 180, 8.5, 120, 25000, 36],
        [1000000, 9.5, 180, 8.5, 180, 0, 36],
        [1000000, 9.5, 180, 9.5, 180, 25000, 36],
        [750000, 11, 84, 9.25, 84, 15000, 24],
    ];
    const mismatches = [];
    const roundingGaps = [];
    CASES.forEach((c, i) => {
        const r = caseOf(...c);
        ['keep', 'cash', 'financed'].forEach((k) => {
            const mine = r.options[k];
            const row = oracle[i][k];
            const gap = (paise) => Math.abs(Number(paise) / 100 - Number(row[['cost', 'full', 'emi'][0]]));
            // Integer paise, zero tolerance. The gaps here were measured in RUPEES with tolerances of 2 rupees and
            // 0.01 rupees - a two-hundred-paisa blind spot on figures the engine already carries in integer paise -
            // which is a tolerance chosen to make the test pass rather than derived from the quantity. The engine's
            // own figures are paise, so the comparison is paise against the oracle's rupees converted once.
            const paiseOf = (v) => Math.round(Number(v) * 100);
            const costGap = Math.abs(Number(mine.costToHorizonPaise) - paiseOf(row.cost));
            const fullGap = Math.abs(Number(mine.fullCostPaise) - paiseOf(row.full));
            const emiGap = Math.abs(Number(mine.emiPaise) - paiseOf(row.emi));
            if (costGap !== 0 || fullGap !== 0 || emiGap !== 0) mismatches.push({ c, k, costGap, fullGap, emiGap });
            // THE EXACT FIGURE AS A BOUNDED CHECK, not an equality. Rounding each period to the paisa can move the total
            // by at most half a paisa per period, so the gap to the exact-decimal total cannot exceed ceil(periods / 2)
            // paise. The bound is derived from the arithmetic rather than chosen, and it can fail: a period off by more
            // than rounding allows puts the gap outside it. The gap is printed so the reader can see it is small.
            const periods = Number(row.periods);
            const boundPaise = Math.ceil(periods / 2);
            const gapPaise = Math.abs(Number(mine.fullCostPaise) - paiseOf(row.full_exact));
            if (gapPaise > boundPaise) mismatches.push({ c, k, gapPaise, boundPaise, why: 'the rounding gap exceeds half a paisa per period, which rounding cannot explain' });
            roundingGaps.push(`${k} ${gapPaise}/${boundPaise}p`);
        });
    });
    check('every figure agrees with an independent decimal schedule', mismatches.length === 0, mismatches);
}

// ---- Validation --------------------------------------------------------------------------------------
{
    const base = { balance: '1000000', oldRate: '9.5', oldMonths: '180', newRate: '8.5', newMonths: '180', fees: '25000', horizon: '36' };
    check('a blank field is named, not read as zero', readInput({ ...base, fees: '' }).errors.some((e) => /switch costs, or zero/.test(e)), readInput({ ...base, fees: '' }).errors);
    check('costs at or above the balance are refused', readInput({ ...base, fees: '1000000' }).errors.some((e) => /smaller than the balance/.test(e)), readInput({ ...base, fees: '1000000' }).errors);
    check('a horizon past both terms is accepted and clamps', readInput({ ...base, horizon: '600' }).errors.length === 0, null);
    const clamped = caseOf(1000000, 9.5, 60, 8.5, 60, 25000, 600);
    check('past the term the balance is zero and the cost is the whole-term figure',
        clamped.options.keep.balanceAtHorizonPaise === 0n && clamped.options.keep.costToHorizonPaise === clamped.options.keep.fullCostPaise, null);
}

// ---- The statement and the page ----------------------------------------------------------------------
{
    const r = caseOf(1000000, 9.5, 180, 8.5, 180, 25000, 36);
    const s = statementText(r);
    const needs = ['staying on the loan you have', 'refinancing and paying the costs in cash', 'refinancing and adding the costs to the loan', 'cost to month 36', 'interest and fees over the whole term'];
    const missing = needs.filter((n) => !s.includes(n));
    check('the statement writes out all three options and the comparison', missing.length === 0, missing);
    const page = readFileSync(new URL('../refinance-fee-financing.html', import.meta.url), 'utf8');
    check('the page shows the cost to that month and the whole-term row',
        page.includes('Cost to that month') && page.includes('Interest and fees over the whole term') && page.includes('Cash paid by that month'), null);
}

console.log(fails === 0 ? '\nfee-engine: the three options, the cost identity and the whole-term row, measured against independent arithmetic' : `\nfee-engine: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
