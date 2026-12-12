// Invoice cash-now: factor the invoice, offer the customer a discount for paying today, or wait.
//
// Three ways to be paid on an invoice, and they do not pay the same money at the same time. Factoring advances a
// percentage today and releases the rest when the customer pays, keeping a fee; a discount gets almost all of it
// today in exchange for giving up a percentage; waiting gets all of it later. The figures that compare them are
// cash today, cash at collection, total received, and the annualised equivalent cost of the money received early.
//
// The annualised figure compounds the fee over the funding period: (1 + fee / cash today)^(365 / days) - 1. It is
// a comparison, not a lender's APR, and it is only meaningful when the fee is small relative to the cash.
//
// Money is integer paise; the annualisation is floating point because it is a rate.

export const TOOL_URL = 'https://aeiouvcode.github.io/micro-tools/invoice-cash-now.html';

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

export const toPaise = (value) => {
    const text = String(value == null ? '' : value).replace(/[,\s\u20b9]/g, '');
    if (text === '' || !/^\d+(\.\d{0,2})?$/.test(text)) return null;
    const [whole, frac = ''] = text.split('.');
    return BigInt(whole) * 100n + BigInt((frac + '00').slice(0, 2));
};

/** The annualised equivalent of a cost paid over `days` on cash received today, compounded. */
export const annualised = (costPaise, cashTodayPaise, days) => {
    if (cashTodayPaise <= 0n || days <= 0) return 0;
    const ratio = Number(costPaise) / Number(cashTodayPaise);
    return Math.expm1(Math.log1p(ratio) * (365 / days));
};

/**
 * One arrangement at a given collection day.
 *
 * `advance` is the percentage of the invoice paid today, `ratePct` the fee per block charged on the invoice face,
 * `block` the block length in days, `mode` whether each started block is charged in full or the fee is pro rata,
 * `upfrontPaise` a fee taken from the advance, and `discountPct` what the customer is offered to pay today.
 */
export function arrangement(input) {
    const { facePaise, advancePct, days, ratePct, block, mode, upfrontPaise, discountPct } = input;
    const advancePaise = (facePaise * BigInt(Math.round(advancePct * 100))) / 10000n;
    const units = mode === 'started' ? Math.ceil(days / block) : days / block;
    const feePaise = BigInt(Math.round((Number(facePaise) * ratePct * units) / 100));
    const cashTodayPaise = advancePaise - upfrontPaise;
    const reservePaise = facePaise - advancePaise - feePaise;
    const discountPaise = (facePaise * BigInt(Math.round(discountPct * 100))) / 10000n;
    const discountCashPaise = facePaise - discountPaise;
    return {
        days,
        advancePaise,
        upfrontPaise,
        feePaise,
        cashTodayPaise,
        reservePaise,
        // Factoring pays the advance today and the reserve when the customer pays; a discount is paid in full today.
        cashAtCollectionPaise: reservePaise,
        totalFactoredPaise: cashTodayPaise + reservePaise,
        factoringCostPaise: upfrontPaise + feePaise,
        factoringAnnual: annualised(upfrontPaise + feePaise, cashTodayPaise, days),
        discountCostPaise: discountPaise,
        discountCashPaise,
        discountAnnual: annualised(discountPaise, discountCashPaise, days),
    };
}

/** The three ways, and the collection days around the entered one, so a reader sees what lateness costs. */
export function compare(input) {
    const now = arrangement(input);
    const later = [input.days, input.days + 15, input.days + 30]
        .filter((d, i, all) => d <= 3650 && all.indexOf(d) === i)
        .map((d) => arrangement({ ...input, days: d }));
    return { now, later, input };
}

const pct = (x) => (Number.isFinite(x) ? (x * 100).toFixed(2) + '%' : 'not meaningful');

/** The sentence a reader acts on: what each way pays today, and what the early money costs. */
export function verdictText(result) {
    const a = result.now;
    const parts = [];
    parts.push(`Factoring pays ${formatMoney(a.cashTodayPaise)} today and ${formatMoney(a.cashAtCollectionPaise)} when the customer pays on day ${a.days}, ${formatMoney(a.totalFactoredPaise)} in all, for ${formatMoney(a.factoringCostPaise)} in fees.`);
    if (a.discountCostPaise > 0n) {
        parts.push(`A ${pct(a.discountCostPaise === 0n ? 0 : Number(a.discountCostPaise) / Number(result.input.facePaise))} discount gets ${formatMoney(a.discountCashPaise)} today and nothing later, for ${formatMoney(a.discountCostPaise)} given up.`);
    } else {
        parts.push(`No discount is entered, so that option pays ${formatMoney(a.discountCashPaise)} today and nothing later.`);
    }
    parts.push(`Waiting pays nothing today and ${formatMoney(result.input.facePaise)} on day ${a.days}.`);
    return parts.join(' ');
}

/** Which option gives the most cash today, and what that costs over the whole invoice. */
export function cashTodayText(result) {
    const a = result.now;
    const options = [
        { name: 'Factoring', today: a.cashTodayPaise, total: a.totalFactoredPaise },
        { name: 'A customer discount', today: a.discountCashPaise, total: a.discountCashPaise },
        { name: 'Waiting', today: 0n, total: result.input.facePaise },
    ].sort((x, y) => (x.today === y.today ? 0 : x.today > y.today ? -1 : 1));
    const most = options[0];
    const given = result.input.facePaise - most.total;
    if (most.today === 0n) {
        return 'None of the three pays you anything today on these figures.';
    }
    // "Leaves unpaid" would be wrong: nothing is unpaid, the money is simply not received, because part of the
    // invoice was given up or kept as a fee.
    return `${most.name} gives the most cash today: ${formatMoney(most.today)}. Across the whole invoice you receive ${formatMoney(most.total)} of the ${formatMoney(result.input.facePaise)} face value, ${formatMoney(given)} short of it.`;
}

/** What the comparison does not cover. */
export function cautionText() {
    return 'Assumes the customer pays in full on the day entered, that funding and the reserve release happen on that day, and that fees come out of the reserve except the upfront fee. Not modelled: a fee charged on the advance rather than the invoice face, taxes, minimum-volume or tiered pricing, disputes, default, recourse buybacks, and any use the customer makes of the discount being optional.';
}

/** The statement to keep: every figure, and the collection-day table. */
export function statementText(result) {
    const a = result.now;
    const out = [];
    out.push(`Invoice face value: ${formatMoney(result.input.facePaise)}`);
    out.push(`Advance: ${result.input.advancePct.toFixed(2)} per cent, which is ${formatMoney(a.advancePaise)}`);
    out.push(`Fee: ${result.input.ratePct.toFixed(2)} per cent of the invoice per ${result.input.block} day block, ${result.input.mode === 'started' ? 'each block started charged in full' : 'pro rata by the day'}`);
    out.push('');
    out.push('Factoring');
    out.push(`  cash today: ${formatMoney(a.advancePaise)} less ${formatMoney(a.upfrontPaise)} upfront = ${formatMoney(a.cashTodayPaise)}`);
    out.push(`  fee for ${a.days} days: ${formatMoney(a.feePaise)}`);
    out.push(`  reserve released on day ${a.days}: ${formatMoney(a.reservePaise)}`);
    out.push(`  total received: ${formatMoney(a.totalFactoredPaise)}`);
    out.push(`  cost of the early money: ${formatMoney(a.factoringCostPaise)}, an annualised equivalent of ${pct(a.factoringAnnual)}`);
    out.push('');
    out.push('Customer discount');
    out.push(`  cash today: ${formatMoney(a.discountCashPaise)}`);
    out.push(`  given up: ${formatMoney(a.discountCostPaise)}, an annualised equivalent of ${pct(a.discountAnnual)}`);
    out.push('');
    out.push('Waiting');
    out.push(`  cash today: ${formatMoney(0n)}, and ${formatMoney(result.input.facePaise)} on day ${a.days}`);
    out.push('');
    out.push(cashTodayText(result));
    out.push('');
    out.push(cautionText());
    return out.join('\n');
}

/** Reads the eight fields, naming every bad one. */
export function readInput(values) {
    const errors = [];
    const money = (label, text) => {
        const p = toPaise(text);
        if (p === null) errors.push(label);
        return p;
    };
    const num = (label, text, min, max) => {
        const t = String(text == null ? '' : text).replace(/[,\s%]/g, '');
        if (t === '' || !/^\d+(\.\d{1,4})?$/.test(t)) { errors.push(label); return null; }
        const n = Number(t);
        if (n < min || n > max) { errors.push(`${label} (between ${min} and ${max})`); return null; }
        return n;
    };
    const whole = (label, text, min, max) => {
        const t = String(text == null ? '' : text).replace(/[,\s]/g, '');
        if (t === '' || !/^\d{1,4}$/.test(t)) { errors.push(label); return null; }
        const n = Number(t);
        if (n < min || n > max) { errors.push(`${label} (a whole number from ${min} to ${max})`); return null; }
        return n;
    };
    const facePaise = money('the invoice face value', values.face);
    const advancePct = num('the advance percentage', values.advance, 1, 100);
    const days = whole('the day the customer pays', values.days, 1, 3650);
    const ratePct = num('the fee percentage', values.rate, 0, 100);
    const block = whole('the fee block in days', values.block, 1, 365);
    const upfrontPaise = money('the upfront fee, or zero', values.upfront);
    const discountPct = num('the discount percentage', values.discount, 0, 99.99);
    const mode = values.mode === 'daily' ? 'daily' : 'started';
    if (facePaise !== null && advancePct !== null && upfrontPaise !== null) {
        const advancePaise = (facePaise * BigInt(Math.round(advancePct * 100))) / 10000n;
        if (upfrontPaise >= advancePaise) errors.push('an upfront fee smaller than the advance, so some cash arrives today');
    }
    return { facePaise, advancePct, days, ratePct, block, upfrontPaise, discountPct, mode, errors };
}
