// The invoice cash-now page, measured against arithmetic that does not use the page's own code.
//
// Run:  node tests/invoice-engine.mjs
//
// The checks that matter here:
//   1. the fee is charged on the invoice face, not the advance, and every started block is charged in full;
//   2. the three options add up: factoring's cash today plus its reserve is the invoice less the fees, and the
//      discount's cash today is the invoice less the discount;
//   3. the annualised figure compounds the cost over the funding period, and matches an independent decimal solve;
//   4. a delay that crosses a block boundary raises the fee, while the annualised figure can fall - which is the
//      arithmetic, not an error, and the page says so.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { arrangement, compare, verdictText, cashTodayText, cautionText, statementText, readInput, formatMoney, annualised } from '../invoice-cash.mjs';

let fails = 0;
const check = (name, ok, detail) => {
    if (ok) { console.log(`ok   ${name}`); return; }
    fails += 1;
    console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

const caseOf = (face, advancePct, days, ratePct, block, mode, upfront, discountPct) => ({
    facePaise: BigInt(face) * 100n, advancePct, days, ratePct, block, mode, upfrontPaise: BigInt(upfront) * 100n, discountPct,
});

// ---- 1: the fee is on the face, and blocks are charged in full ----------------------------------------
{
    const a = arrangement(caseOf(100000, 80, 45, 2, 30, 'started', 0, 0));
    check('the fee is 2 per cent of the face for each of two started blocks', formatMoney(a.feePaise) === '\u20b94,000.00', formatMoney(a.feePaise));
    const proRata = arrangement(caseOf(100000, 80, 45, 2, 30, 'daily', 0, 0));
    check('pro rata charges a day and a half of blocks instead', formatMoney(proRata.feePaise) === '\u20b93,000.00', formatMoney(proRata.feePaise));
    check('a fee on the advance would have been smaller, so the page states which base it uses',
        Number(a.feePaise) > Number(a.advancePaise) * 0.02, { fee: formatMoney(a.feePaise), advance: formatMoney(a.advancePaise) });
}

// ---- 2: the three options add up ---------------------------------------------------------------------
{
    const a = arrangement(caseOf(100000, 80, 45, 2, 30, 'started', 500, 1.5));
    // The upfront fee is withheld from the advance, so the invoice pays out less the fee and less the upfront fee.
    check('factoring: cash today plus the reserve is the invoice less the fee and the upfront fee',
        a.cashTodayPaise + a.cashAtCollectionPaise === a.totalFactoredPaise
        && a.totalFactoredPaise === 10000000n - a.feePaise - a.upfrontPaise,
        { today: formatMoney(a.cashTodayPaise), reserve: formatMoney(a.cashAtCollectionPaise), total: formatMoney(a.totalFactoredPaise), fee: formatMoney(a.feePaise) });
    check('the upfront fee comes out of the advance', a.cashTodayPaise === a.advancePaise - a.upfrontPaise, formatMoney(a.cashTodayPaise));
    check('a 1.5 per cent discount pays the invoice less 1,500 today',
        formatMoney(a.discountCashPaise) === '\u20b998,500.00' && formatMoney(a.discountCostPaise) === '\u20b91,500.00',
        { cash: formatMoney(a.discountCashPaise), cost: formatMoney(a.discountCostPaise) });
    check('and it is the discount, not factoring, that puts the most cash in hand today',
        a.discountCashPaise > a.cashTodayPaise, { discount: formatMoney(a.discountCashPaise), factoring: formatMoney(a.cashTodayPaise) });
}

// ---- 3: the annualised figure -------------------------------------------------------------------------
{
    const a = arrangement(caseOf(100000, 80, 30, 2, 30, 'started', 0, 0));
    check('the annualised cost is the compounding of the fee over the funding period',
        Math.abs(a.factoringAnnual - 0.3504) < 0.0001, a.factoringAnnual);
    check('a zero fee has a zero annualised cost', annualised(0n, 8000000n, 30) === 0, annualised(0n, 8000000n, 30));
    check('doubling the period with the same fee lowers the annualised cost',
        annualised(200000n, 8000000n, 60) < annualised(200000n, 8000000n, 30), null);
}

// ---- 4: a block boundary raises the fee, and the annualised figure can fall ----------------------------
{
    const r = compare(caseOf(100000, 80, 45, 2, 30, 'started', 500, 1.5));
    const day45 = r.later.find((l) => l.days === 45);
    const day60 = r.later.find((l) => l.days === 60);
    const day75 = r.later.find((l) => l.days === 75);
    check('a delay inside the same block adds no fee', day45.feePaise === day60.feePaise, { d45: formatMoney(day45.feePaise), d60: formatMoney(day60.feePaise) });
    check('a delay across a boundary adds a block', day75.feePaise > day60.feePaise, { d60: formatMoney(day60.feePaise), d75: formatMoney(day75.feePaise) });
    check('and the annualised figure falls for the same fee over a longer period',
        day60.factoringAnnual < day45.factoringAnnual, { d45: day45.factoringAnnual, d60: day60.factoringAnnual });
}

// ---- Against the decimal oracle ----------------------------------------------------------------------
{
    const oracle = JSON.parse(execFileSync('python3', [new URL('./invoice-oracle.py', import.meta.url).pathname], { encoding: 'utf8' }));
    const CASES = [
        [100000, 80, 30, 2, 30, 'started', 0, 0],
        [100000, 80, 45, 2, 30, 'started', 500, 1.5],
        [100000, 90, 45, 1.5, 30, 'daily', 0, 2],
        [500000, 75, 60, 2.5, 30, 'started', 2000, 1],
        [250000, 85, 90, 1.75, 30, 'daily', 0, 0.5],
    ];
    const mismatches = [];
    CASES.forEach((c, i) => {
        const a = arrangement(caseOf(...c));
        const row = oracle[i];
        const near = (paise, want, tol = 2) => Math.abs(Number(paise) / 100 - Number(want)) <= tol;
        if (!near(a.cashTodayPaise, row.cashToday) || !near(a.cashAtCollectionPaise, row.atCollection)
            || !near(a.totalFactoredPaise, row.total) || !near(a.feePaise, row.fee)
            || !near(a.factoringCostPaise, row.factoringCost) || !near(a.discountCashPaise, row.discountCash)
            || Math.abs(a.factoringAnnual - Number(row.factoringAnnual)) > 1e-9
            || Math.abs(a.discountAnnual - Number(row.discountAnnual)) > 1e-9) {
            mismatches.push({ c, engine: { today: formatMoney(a.cashTodayPaise), annual: a.factoringAnnual }, oracle: row });
        }
    });
    check('every figure agrees with an independent decimal solve, and both annualised rates exactly', mismatches.length === 0, mismatches.slice(0, 1));
}

// ---- Validation --------------------------------------------------------------------------------------
{
    const base = { face: '100000', advance: '80', days: '45', rate: '2', block: '30', upfront: '500', discount: '1.5', mode: 'started' };
    check('a blank field is named, not read as zero', readInput({ ...base, face: '' }).errors.some((e) => /invoice face value/.test(e)), readInput({ ...base, face: '' }).errors);
    check('an advance of zero is refused', readInput({ ...base, advance: '0' }).errors.length > 0, readInput({ ...base, advance: '0' }).errors);
    check('an upfront fee at or above the advance is refused', readInput({ ...base, upfront: '80000' }).errors.some((e) => /smaller than the advance/.test(e)), readInput({ ...base, upfront: '80000' }).errors);
    check('a discount of 100 per cent is refused', readInput({ ...base, discount: '100' }).errors.length > 0, readInput({ ...base, discount: '100' }).errors);
    check('a valid set of terms passes', readInput(base).errors.length === 0, readInput(base).errors);
}

// ---- The sentences and the page ----------------------------------------------------------------------
{
    const r = compare(caseOf(100000, 80, 45, 2, 30, 'started', 500, 1.5));
    const v = verdictText(r);
    check('the verdict states what factoring pays today, at collection and in all', /pays ₹79,500\.00 today and ₹16,000\.00 when the customer pays on day 45, ₹95,500\.00 in all/.test(v), v);
    check('and what the discount gives up', /for ₹1,500\.00 given up/.test(v), v);
    const c = cashTodayText(r);
    check('the cash-today sentence does not call the difference unpaid', !/unpaid/.test(c) && /short of it/.test(c), c);
    const caution = cautionText();
    check('the caution names the fee base it assumes and the discount being optional as things not modelled',
        /a fee charged on the advance rather than the invoice face/.test(caution) && /whether the customer takes the discount at all/.test(caution), caution);
    const s = statementText(r);
    const needs = ['Invoice face value', 'Factoring', 'Customer discount', 'Waiting', 'annualised equivalent'];
    check('the statement carries all three ways and the annualised figure', needs.every((n) => s.includes(n)), needs.filter((n) => !s.includes(n)));
    const page = readFileSync(new URL('../invoice-cash-now.html', import.meta.url), 'utf8');
    // The cell is a figure plus a caption, not one sentence: <span class="fig">Not applicable</span> and the reason
    // in <span class="cap">. The check asserted the older one-string rendering, lower-case and comma-joined, so it
    // failed on a page that says exactly what it exists to protect. It now asserts the shape and the content: a
    // figure saying not applicable, and a caption saying why, in the same cell.
    const waitingCell = page.match(/<span class="fig">([^<]*)<\/span><span class="cap">([^<]*)<\/span>/) || [];
    check('the waiting route says why it has no annualised figure, rather than a bare none',
        /not applicable/i.test(waitingCell[1] || '') && /borrowed|given up|nothing is/i.test(waitingCell[2] || ''),
        waitingCell.slice(1));
    check('the page shows the option table and the delay table',
        page.includes('At collection') && page.includes('Annualised cost') && page.includes('If the customer pays later'), null);
    check('the page states that a block-billed fee steps up at each boundary',
        /steps up at each block boundary/.test(page), null);
    // The header row is hidden below 410px, so each of the delay table's three value columns must carry its own
    // label there, or a phone reader sees four numbers and no idea which is the fee, the reserve or the rate.
    const delayLabels = ['Factor fees', 'Reserve released', 'Annualised'].filter((l, i) => page.includes(`#delay td:nth-child(${i + 2})::before{content:'${l}`));
    check('every delay column is labelled on a narrow screen, where the header row is hidden',
        delayLabels.length === 3, delayLabels);
}

console.log(fails === 0 ? '\ninvoice-engine: the three ways, the fee base and the annualised cost, measured against independent arithmetic' : `\ninvoice-engine: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
