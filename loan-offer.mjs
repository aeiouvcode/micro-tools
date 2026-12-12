// Loan offer comparison: what two fixed-rate offers actually cost once a fee is withheld at disbursal.
//
// The quoted rate is not the cost of the loan when the lender keeps part of the principal. Borrow 10,00,000 at
// 9 per cent for 60 months with 20,000 withheld and you receive 9,80,000 while paying the EMI on 10,00,000, so
// the money you actually hold costs more than 9 per cent. The figure that compares offers is the rate that makes
// the present value of the payments equal the cash actually received: the monthly internal rate of return of
// those cash flows, compounded to a year.
//
// Figures are held in paise; the rate solve runs in floating point because it is a root-find, not a balance.

export const TOOL_URL = 'https://aeiouvcode.github.io/micro-tools/loan-offer-comparison.html';

export const formatMoney = (paise) => {
    const negative = paise < 0n;
    const digits = (negative ? -paise : paise).toString().padStart(3, '0');
    const rupees = digits.slice(0, -2);
    const paisePart = digits.slice(-2);
    const grouped = rupees.length > 3
        ? rupees.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + rupees.slice(-3)
        : rupees;
    return (negative ? '\u2212' : '') + '\u20b9' + grouped + '.' + paisePart;
};

/** Rupees typed by a reader, in paise, or null when the text is not a number. */
export const toPaise = (value) => {
    const text = String(value == null ? '' : value).replace(/[,\s\u20b9]/g, '');
    if (text === '' || !/^\d+(\.\d{0,2})?$/.test(text)) return null;
    const [whole, frac = ''] = text.split('.');
    return BigInt(whole) * 100n + BigInt((frac + '00').slice(0, 2));
};

/**
 * The monthly payment, rounded to the paisa: EMI = P x r / (1 - (1 + r)^-n), with r = annualPct / 1200.
 *
 * The annuity identity is what makes this checkable: discounting n payments of the EMI at r returns P.
 */
export function emiPaise(principalPaise, annualPct, months) {
    const p = Number(principalPaise);
    const r = annualPct / 1200;
    const emi = r === 0 ? p / months : (p * r) / (1 - Math.pow(1 + r, -months));
    return BigInt(Math.round(emi));
}

/** Present value of `months` payments of `paymentPaise` at a monthly rate, in paise. */
export function presentValue(paymentPaise, monthlyRate, months) {
    const c = Number(paymentPaise);
    if (monthlyRate === 0) return c * months;
    return (c * (1 - Math.pow(1 + monthlyRate, -months))) / monthlyRate;
}

/**
 * The monthly rate at which the payments are worth exactly the cash received, by bisection on a bracket that
 * always contains it: at 0 the present value is the whole repayment, above the cash received, and at 100 per
 * cent a month it is a few paise, below it.
 */
export function monthlyIrr(netPaise, paymentPaise, months) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 200; i += 1) {
        const mid = (lo + hi) / 2;
        if (presentValue(paymentPaise, mid, months) > Number(netPaise)) lo = mid;
        else hi = mid;
    }
    return (lo + hi) / 2;
}

/** A monthly rate as a yearly rate compounded monthly: (1 + m)^12 - 1. */
export const effectiveAnnual = (monthlyRate) => Math.expm1(12 * Math.log1p(monthlyRate));

/** One offer, from the four figures a reader has. */
export function offer(principalPaise, annualPct, months, feePaise) {
    const emi = emiPaise(principalPaise, annualPct, months);
    const net = principalPaise - feePaise;
    const monthly = monthlyIrr(net, emi, months);
    return {
        principalPaise,
        feePaise,
        netPaise: net,
        months,
        annualPct,
        emiPaise: emi,
        totalPaidPaise: emi * BigInt(months),
        costOfCreditPaise: emi * BigInt(months) - net,
        monthlyRate: monthly,
        effective: effectiveAnnual(monthly),
    };
}

/**
 * Both offers, and the comparison a reader acts on.
 *
 * The effective rate is the comparison whatever the two net amounts are: it is defined on the cash each offer
 * puts in hand, which is the whole reason a withheld fee belongs in the number. Two things do change the answer
 * and are handled here rather than by refusing to answer: a different term, where a lower rate over a longer
 * term can cost more in money, and a different principal, where the rates compare the cost of each loan rather
 * than the same money.
 */
export function compare(a, b) {
    const first = offer(a.principalPaise, a.annualPct, a.months, a.feePaise);
    const second = offer(b.principalPaise, b.annualPct, b.months, b.feePaise);
    const gapPoints = Math.abs(first.effective - second.effective) * 100;
    const rateWinner = gapPoints < 1e-9 ? 'tie' : first.effective < second.effective ? 'A' : 'B';
    const costWinner = first.costOfCreditPaise === second.costOfCreditPaise
        ? 'tie'
        : first.costOfCreditPaise < second.costOfCreditPaise ? 'A' : 'B';
    return {
        first,
        second,
        rateWinner,
        costWinner,
        gapPoints,
        sameTerm: first.months === second.months,
        samePrincipal: first.principalPaise === second.principalPaise,
        trade: rateWinner !== 'tie' && costWinner !== 'tie' && rateWinner !== costWinner,
    };
}

const pct = (x) => (x * 100).toFixed(2) + '%';

/** The line a reader acts on: which offer costs less, by how much, and what that means in money. */
export function verdictText(result) {
    const { first, second, rateWinner, costWinner, gapPoints, sameTerm, trade } = result;
    if (rateWinner === 'tie') {
        return `The two offers cost the same on these figures: ${pct(first.effective)} a year effective each, with ${formatMoney(first.netPaise)} in hand and ${formatMoney(first.emiPaise)} a month against ${formatMoney(second.netPaise)} in hand and ${formatMoney(second.emiPaise)} a month.`;
    }
    const cheap = rateWinner === 'A' ? first : second;
    const dear = rateWinner === 'A' ? second : first;
    const head = `Offer ${rateWinner} costs less: ${pct(cheap.effective)} a year effective against ${pct(dear.effective)}, ${gapPoints.toFixed(2)} percentage points apart.`;
    if (!sameTerm) {
        const cost = `Over the whole term offer ${rateWinner} costs ${formatMoney(cheap.costOfCreditPaise)} in interest and fee against ${formatMoney(dear.costOfCreditPaise)} on the other, because ${cheap.months} months is a different length of borrowing.`;
        if (!trade) return `${head} ${cost}`;
        // "Costs less" is ambiguous between the rate and the money when the two measures disagree, and the
        // headline is the only line a reader on a phone is sure to read. So the headline names the measure and
        // the first sentence names the other one.
        const costCheap = costWinner === 'A' ? first : second;
        const costDear = costWinner === 'A' ? second : first;
        return `Offer ${rateWinner} has the lower rate: ${pct(cheap.effective)} a year effective against ${pct(dear.effective)}, ${gapPoints.toFixed(2)} percentage points apart. Offer ${costWinner} costs less in total: ${formatMoney(costCheap.costOfCreditPaise)} in interest and fee against ${formatMoney(costDear.costOfCreditPaise)}, because ${cheap.months} months is a different length of borrowing. The two measures disagree, and the choice between a cheaper rate and less paid overall is yours to make.`;
    }
    return `${head} On offer ${rateWinner} you get ${formatMoney(cheap.netPaise)} in hand and pay ${formatMoney(cheap.emiPaise)} a month for ${cheap.months} months, ${formatMoney(cheap.costOfCreditPaise)} in interest and fee in all; the other offer gives ${formatMoney(dear.netPaise)} in hand and costs ${formatMoney(dear.costOfCreditPaise)}.`;
}

/** What would make these two offers not comparable at all. Said beside the verdict, never instead of it. */
export function cautionText(result) {
    const out = [];
    if (!result.samePrincipal) {
        out.push(`The two offers are for different amounts, ${formatMoney(result.first.principalPaise)} against ${formatMoney(result.second.principalPaise)}, so the rates compare the cost of each loan rather than the same money.`);
    }
    out.push('Both offers are treated as fixed for the whole term, with the fee withheld at disbursal and no other charge. A variable or reset rate, or a fee charged separately rather than withheld, changes the effective rate and is not modelled here.');
    return out.join(' ');
}

/** The statement to keep: every figure, the formula behind it, and the comparison. */
export function statementText(result) {
    const out = [];
    const line = (o, name) => {
        out.push(name);
        out.push(`  principal ${formatMoney(o.principalPaise)} at ${o.annualPct} per cent a year for ${o.months} months, fee withheld ${formatMoney(o.feePaise)}`);
        out.push(`  cash received: ${formatMoney(o.principalPaise)} less ${formatMoney(o.feePaise)} = ${formatMoney(o.netPaise)}`);
        out.push(`  monthly payment: ${formatMoney(o.emiPaise)}`);
        out.push(`  total paid: ${formatMoney(o.emiPaise)} x ${o.months} = ${formatMoney(o.totalPaidPaise)}`);
        out.push(`  interest and fee: ${formatMoney(o.totalPaidPaise)} less ${formatMoney(o.netPaise)} = ${formatMoney(o.costOfCreditPaise)}`);
        out.push(`  effective annual rate: ${pct(o.effective)}`);
    };
    line(result.first, 'Offer A');
    line(result.second, 'Offer B');
    out.push('');
    out.push(verdictText(result));
    out.push('');
    out.push(cautionText(result));
    return out.join('\n');
}

/** Reads the eight typed fields, reporting every bad one rather than one message for all. */
export function readOffers(values) {
    const errors = [];
    const missing = (label, parsed) => {
        if (parsed === null) errors.push(label);
        return parsed;
    };
    const rate = (label, text) => {
        const t = String(text == null ? '' : text).replace(/[,\s%]/g, '');
        if (t === '' || !/^\d+(\.\d{1,4})?$/.test(t)) { errors.push(label); return null; }
        const n = Number(t);
        if (n < 0 || n > 100) { errors.push(`${label} (a yearly rate between 0 and 100)`); return null; }
        return n;
    };
    const months = (label, text) => {
        const t = String(text == null ? '' : text).replace(/[,\s]/g, '');
        if (t === '' || !/^\d{1,3}$/.test(t)) { errors.push(label); return null; }
        const n = Number(t);
        if (n < 1 || n > 600) { errors.push(`${label} (a whole number of months, 1 to 600)`); return null; }
        return n;
    };
    const side = (prefix, name) => {
        const principal = missing(`the principal on offer ${name}`, toPaise(values[`${prefix}p`]));
        const annual = rate(`the yearly rate on offer ${name}`, values[`${prefix}r`]);
        const term = months(`the term on offer ${name}`, values[`${prefix}n`]);
        const fee = missing(`the fee on offer ${name}, or zero`, toPaise(values[`${prefix}f`]));
        if (principal !== null && fee !== null && fee >= principal) errors.push(`a fee on offer ${name} smaller than its principal`);
        return { principalPaise: principal, annualPct: annual, months: term, feePaise: fee };
    };
    const a = side('a', 'A');
    const b = side('b', 'B');
    return { a, b, errors };
}
