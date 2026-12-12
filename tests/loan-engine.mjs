// The loan offer comparison, measured against arithmetic that does not use the page's own code.
//
// Run:  node tests/loan-engine.mjs
//
// Three independent checks, each of which fails on a plausible wrong implementation:
//   1. the annuity identity - discounting the payments at the quoted monthly rate returns the principal;
//   2. amortisation - at the solved rate the balance reaches zero on the last payment;
//   3. the no-fee invariant - with no fee the effective rate must equal the compounding of the quoted monthly
//      rate, which is what catches an annualisation by twelve instead of by compounding.
// Plus the comparison itself: the effective rate is the verdict whatever the two net amounts are, and a
// different term is stated as a trade rather than used as a reason to refuse an answer.
import { emiPaise, presentValue, monthlyIrr, effectiveAnnual, offer, compare, verdictText, cautionText, statementText, readOffers, formatMoney, toPaise } from '../loan-offer.mjs';

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

const CASES = [
    { principalPaise: 100000000n, annualPct: 9, months: 60, feePaise: 2000000n },
    { principalPaise: 100000000n, annualPct: 8.6, months: 60, feePaise: 4000000n },
    { principalPaise: 50000000n, annualPct: 12, months: 36, feePaise: 0n },
    { principalPaise: 200000000n, annualPct: 10.5, months: 240, feePaise: 2500000n },
    { principalPaise: 30000000n, annualPct: 0, months: 12, feePaise: 0n },
];

// ---- 1. The annuity identity -------------------------------------------------------------------------
{
    const gaps = CASES.map((c) => {
        const emi = emiPaise(c.principalPaise, c.annualPct, c.months);
        const pv = presentValue(emi, c.annualPct / 1200, c.months);
        return { case: c, gapPaise: Math.abs(pv - Number(c.principalPaise)) };
    });
    const worst = gaps.reduce((a, b) => (a.gapPaise > b.gapPaise ? a : b));
    // The payment is rounded to the paisa, so the identity holds to a few paise over a 240-month term.
    check('the payments discount back to the principal at the quoted monthly rate', worst.gapPaise < 100, worst);
}

// ---- 2. Amortisation ---------------------------------------------------------------------------------
{
    const results = CASES.map((c) => {
        const o = offer(c.principalPaise, c.annualPct, c.months, c.feePaise);
        let balance = Number(o.netPaise);
        for (let i = 0; i < o.months; i += 1) balance = balance * (1 + o.monthlyRate) - Number(o.emiPaise);
        return { months: o.months, balance };
    });
    const worst = results.reduce((a, b) => (Math.abs(a.balance) > Math.abs(b.balance) ? a : b));
    check('at the solved rate the balance reaches zero on the last payment', Math.abs(worst.balance) < 100, worst);
}

// ---- 3. The no-fee invariant -------------------------------------------------------------------------
{
    const noFee = [9, 12, 8.6, 0.5].map((annualPct) => {
        const o = offer(100000000n, annualPct, 60, 0n);
        const expected = Math.pow(1 + annualPct / 1200, 12) - 1;
        return { annualPct, got: o.effective, expected, gap: Math.abs(o.effective - expected) };
    });
    // The payment is rounded to the paisa before the rate is solved, so the invariant holds to about a
    // millionth of a percentage point rather than exactly: the rounded EMI is a slightly different cash flow
    // from the exact annuity, and the page reports the rate of the payments a borrower actually makes.
    check('with no fee the effective rate is the compounding of the quoted monthly rate',
        noFee.every((r) => r.gap < 1e-6), noFee.map((r) => `${r.annualPct}% -> ${(r.got * 100).toFixed(6)} vs ${(r.expected * 100).toFixed(6)}`));
    check('and 9 per cent a year shows as 9.38 per cent effective, not 9.00',
        Math.abs(offer(100000000n, 9, 60, 0n).effective * 100 - 9.38) < 0.005, offer(100000000n, 9, 60, 0n).effective * 100);
    check('a zero-rate loan with no fee has a zero effective rate',
        Math.abs(offer(30000000n, 0, 12, 0n).effective) < 1e-15, offer(30000000n, 0, 12, 0n).effective);
}

// ---- The worked example, by hand ---------------------------------------------------------------------
{
    // 10,00,000 at 9 per cent for 60 months with 20,000 withheld:
    //   r = 0.0075, (1.0075)^60 = 1.565681, EMI = 7,500 x 1.565681 / 0.565681 = 20,758.36
    //   net = 9,80,000, monthly rate 0.8223%, effective (1.008223)^12 - 1 = 10.33%
    const o = offer(100000000n, 9, 60, 2000000n);
    check('the worked example: the EMI is 20,758.36', formatMoney(o.emiPaise) === '\u20b920,758.36', formatMoney(o.emiPaise));
    check('the worked example: the cash received is 9,80,000.00', formatMoney(o.netPaise) === '\u20b99,80,000.00', formatMoney(o.netPaise));
    check('the worked example: the effective rate is 10.33 per cent', (o.effective * 100).toFixed(2) === '10.33', (o.effective * 100).toFixed(4));
    // 60 payments of the rounded 20,758.36 come to 12,45,501.60, so interest and fee are 2,65,501.60. The
    // September page multiplied the unrounded payment and printed 2,65,501.31, which is 29 paise less than a
    // borrower pays; the rounded payment is the honest cash flow and this page uses it.
    check('the worked example: interest and fee are 2,65,501.60', formatMoney(o.costOfCreditPaise) === '\u20b92,65,501.60', formatMoney(o.costOfCreditPaise));
    check('and the total paid is 60 payments of the rounded EMI', formatMoney(o.totalPaidPaise) === '\u20b912,45,501.60', formatMoney(o.totalPaidPaise));
    const second = offer(100000000n, 8.6, 60, 4000000n);
    check('the second offer, 8.6 per cent with 40,000 withheld, is 10.86 per cent effective', (second.effective * 100).toFixed(2) === '10.86', (second.effective * 100).toFixed(4));
}

// ---- The comparison: name the cheaper offer, whatever the net amounts ---------------------------------
{
    // This is the case the September page refused: same principal, different fees.
    const r = compare(
        { principalPaise: 100000000n, annualPct: 9, months: 60, feePaise: 2000000n },
        { principalPaise: 100000000n, annualPct: 8.6, months: 60, feePaise: 4000000n },
    );
    const text = verdictText(r);
    check('different fees still name a winner', r.rateWinner === 'A' && /^Offer A costs less/.test(text), { winner: r.rateWinner, text: text.slice(0, 80) });
    check('and the verdict carries the gap in percentage points', /0\.53 percentage points apart/.test(text), text.slice(0, 140));
    check('with the same term there is no trade language', !/trade/.test(text), text);
    check('and the same-term verdict states both net amounts', text.includes('\u20b99,80,000.00') && text.includes('\u20b99,60,000.00'), text);
    check('the fee difference is the whole story: no fee means the quoted rate compounded',
        compare({ principalPaise: 100000000n, annualPct: 9, months: 60, feePaise: 0n }, { principalPaise: 100000000n, annualPct: 9, months: 60, feePaise: 2000000n }).rateWinner === 'A', null);
}

// ---- A different term is a trade, stated as one ------------------------------------------------------
{
    // 9 per cent over 60 months against 8.5 per cent over 84: the longer offer has the lower rate and the
    // larger total cost, so the two measures disagree and the page has to say so rather than pick.
    const r = compare(
        { principalPaise: 100000000n, annualPct: 9, months: 60, feePaise: 0n },
        { principalPaise: 100000000n, annualPct: 8.5, months: 84, feePaise: 0n },
    );
    const text = verdictText(r);
    check('a different term is measured on rate and on total cost',
        r.sameTerm === false && /costs less in total: \u20b92,45,501\.60 in interest and fee against \u20b93,30,265\.16/.test(text), text.slice(0, 220));
    check('the rate winner and the cost winner are both named when they differ',
        r.trade === true && /The two measures disagree/.test(text) && /Offer A costs less in total/.test(text), { rate: r.rateWinner, cost: r.costWinner, text });
    // "Costs less" is ambiguous between the rate and the money, and the headline is the line a phone reader sees.
    check('and the trade sentence names the measure rather than claiming "costs less"',
        /^Offer B has the lower rate/.test(text) && !/^Offer B costs less/.test(text), text.slice(0, 90));
    const noTrade = verdictText(compare(
        { principalPaise: 100000000n, annualPct: 9, months: 60, feePaise: 0n },
        { principalPaise: 100000000n, annualPct: 8.5, months: 60, feePaise: 0n },
    ));
    check('a trade that does not exist still reads "costs less"', /^Offer B costs less/.test(noTrade), noTrade.slice(0, 60));
    const agree = compare(
        { principalPaise: 100000000n, annualPct: 9, months: 60, feePaise: 0n },
        { principalPaise: 100000000n, annualPct: 8.5, months: 60, feePaise: 0n },
    );
    check('when the measures agree there is no disagreement sentence', agree.trade === false && !/disagree/.test(verdictText(agree)), verdictText(agree).slice(0, 120));
}

// ---- What actually makes offers incomparable is a caution, not a refusal ------------------------------
{
    const same = compare(
        { principalPaise: 100000000n, annualPct: 9, months: 60, feePaise: 0n },
        { principalPaise: 100000000n, annualPct: 8.6, months: 60, feePaise: 0n },
    );
    const different = compare(
        { principalPaise: 100000000n, annualPct: 9, months: 60, feePaise: 0n },
        { principalPaise: 50000000n, annualPct: 8.6, months: 60, feePaise: 0n },
    );
    check('a different principal is named in the caution', /different amounts/.test(cautionText(different)) && !/different amounts/.test(cautionText(same)), cautionText(different));
    check('the caution always names what is not modelled', /variable or reset rate/.test(cautionText(same)) && /fee charged separately/.test(cautionText(same)), null);
    check('and the caution never replaces the verdict', /^Offer [AB] costs less/.test(verdictText(different)), verdictText(different).slice(0, 60));
}

// ---- Validation reports every bad field, and refuses what cannot be computed -------------------------
{
    const blank = readOffers({ ap: '', ar: '9', an: '60', af: '0', bp: '1000000', br: '8.6', bn: '60', bf: '0' });
    check('a blank field is named, not read as zero', blank.errors.length === 1 && /principal on offer A/.test(blank.errors[0]), blank.errors);
    const bigFee = readOffers({ ap: '100000', ar: '9', an: '60', af: '100000', bp: '100000', br: '9', bn: '60', bf: '0' });
    check('a fee equal to the principal is refused', bigFee.errors.some((e) => /smaller than its principal/.test(e)), bigFee.errors);
    const badMonths = readOffers({ ap: '100000', ar: '9', an: '0', af: '0', bp: '100000', br: '9', bn: '60', bf: '0' });
    check('a zero-month term is refused', badMonths.errors.some((e) => /term on offer A/.test(e)), badMonths.errors);
    const badRate = readOffers({ ap: '100000', ar: '101', an: '60', af: '0', bp: '100000', br: '9', bn: '60', bf: '0' });
    check('a rate above 100 per cent is refused', badRate.errors.some((e) => /between 0 and 100/.test(e)), badRate.errors);
    check('a rate typed with a per cent sign is accepted', readOffers({ ap: '100000', ar: '9.5%', an: '60', af: '0', bp: '100000', br: '9', bn: '60', bf: '0' }).errors.length === 0, null);
}

// ---- The statement carries every figure and the comparison ------------------------------------------
{
    const r = compare(
        { principalPaise: 100000000n, annualPct: 9, months: 60, feePaise: 2000000n },
        { principalPaise: 100000000n, annualPct: 8.6, months: 60, feePaise: 4000000n },
    );
    const s = statementText(r);
    const needs = ['\u20b910,00,000.00', '\u20b920,000.00', '\u20b99,80,000.00', '\u20b920,758.36', '\u20b912,45,501.60', '\u20b92,65,501.60', '10.33%', '10.86%', 'Offer A costs less'];
    const missing = needs.filter((n) => !s.includes(n));
    check('the statement writes out every figure and the verdict', missing.length === 0, missing);
    check('the statement does not point at the page', !/\bentered above\b|\bthis page\b|\bthe fields above\b/i.test(s), s.match(/\bentered above\b|\bthis page\b|\bthe fields above\b/gi));
}

// ---- Against the decimal oracle, which shares no code with the engine ---------------------------------
{
    const { execFileSync } = await import('node:child_process');
    const oracle = JSON.parse(execFileSync('python3', [new URL('./loan-oracle.py', import.meta.url).pathname], { encoding: 'utf8' }));
    const mismatches = [];
    for (const row of oracle) {
        const o = offer(BigInt(row.principal) * 100n, row.annualPct, row.months, BigInt(row.fee) * 100n);
        const emiGapPaise = Math.abs(Number(o.emiPaise) - Math.round(Number(row.emi) * 100));
        const netGapPaise = Math.abs(Number(o.netPaise) - Math.round(Number(row.net) * 100));
        const rateGap = Math.abs(o.effective - Number(row.effective));
        // The oracle solves the exact annuity; the page solves the paisa-rounded payment, so the rates agree to
        // a millionth and the figures to the paisa.
        if (emiGapPaise > 1 || netGapPaise > 0 || rateGap > 1e-6) mismatches.push({ row, emiGapPaise, netGapPaise, rateGap, engine: o.effective });
    }
    check('the engine agrees with an independent decimal solve on every case',
        mismatches.length === 0, mismatches.map((m) => `${m.row.annualPct}% fee ${m.row.fee}: emi off ${m.emiGapPaise}p, rate off ${m.rateGap}`));
    check('and the oracle drove the balance to zero at the rate it found',
        oracle.every((row) => Math.abs(Number(row.closingBalance)) < 0.01), oracle.map((row) => row.closingBalance));
}

console.log(fails === 0 ? '\nloan-engine: the payment, the effective rate and the comparison, measured against independent arithmetic' : `\nloan-engine: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
