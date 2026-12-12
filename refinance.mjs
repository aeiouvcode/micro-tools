// Loan refinance break-even: whether a cheaper rate survives the cost of switching, and what the switch costs
// in cash every month to get there.
//
// Two plans start from the same balance today. Each is amortised month by month at its own rate and term, so the
// reader ends up in a different place at any horizon: different interest paid, different principal repaid,
// different balance outstanding, different monthly payment. This page reports all of those, because a comparison
// that shows only the interest saved flatters a shorter term (the reader paid more cash to get it) and hides the
// cost of a longer one.
//
// What is NOT reported, and why: a single "net position" that adds interest, fees and the balance outstanding.
// Cash paid to date plus the balance still owed equals the opening balance plus interest plus fees, so that sum
// omits the principal the reader has already repaid and counts it as a loss. Two plans are compared honestly by
// the interest-and-fees difference, the balance difference and the monthly cash difference, which this page
// states separately.
//
// Money is integer paise; rates are floating point, because a rate is not a balance.

export const TOOL_URL = 'https://aeiouvcode.github.io/micro-tools/loan-refinance-break-even.html';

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

/** The monthly payment on a balance at a yearly rate for a term, rounded to the paisa. */
export function emiPaise(principalPaise, annualPct, months) {
    const p = Number(principalPaise);
    const r = annualPct / 1200;
    const emi = r === 0 ? p / months : (p * r) / (1 - Math.pow(1 + r, -months));
    return BigInt(Math.round(emi));
}

/**
 * One plan, amortised month by month in paise, measured at a horizon.
 *
 * Each month the balance is charged interest at the monthly rate, rounded to the paisa, and the payment is the
 * EMI, except in the final month where it is whatever remains. The horizon is clamped at the term: past the end
 * of a plan nothing more is paid and the balance is zero.
 */
export function plan(balancePaise, annualPct, months, horizon) {
    const emi = emiPaise(balancePaise, annualPct, months);
    const monthlyRate = annualPct / 1200;
    let balance = balancePaise;
    let interestToHorizon = 0n;
    let repaidToHorizon = 0n;
    let cashToHorizon = 0n;
    const last = Math.min(horizon, months);
    for (let month = 1; month <= last; month += 1) {
        const charge = BigInt(Math.round(Number(balance) * monthlyRate));
        const owed = balance + charge;
        const payment = month === months || emi > owed ? owed : emi;
        interestToHorizon += charge;
        repaidToHorizon += payment - charge;
        cashToHorizon += payment;
        balance = owed - payment;
    }
    // Past its own term a plan has no balance and pays nothing, so the horizon figures are its final ones.
    let fullInterest = interestToHorizon;
    if (months > last) {
        let b = balance;
        for (let month = last + 1; month <= months; month += 1) {
            const charge = BigInt(Math.round(Number(b) * monthlyRate));
            const owed = b + charge;
            const payment = month === months || emi > owed ? owed : emi;
            fullInterest += charge;
            b = owed - payment;
        }
    }
    return {
        balancePaise,
        annualPct,
        months,
        emiPaise: emi,
        interestToHorizonPaise: interestToHorizon,
        repaidToHorizonPaise: repaidToHorizon,
        cashToHorizonPaise: cashToHorizon,
        balanceAtHorizonPaise: balance,
        fullInterestPaise: fullInterest,
    };
}

/**
 * Both plans and the three comparisons a reader acts on.
 *
 * `interestSavingPaise` is the old plan's interest to the horizon less the new plan's, less the switch costs:
 * positive means the switch has paid for itself by then. `balanceDifferencePaise` is how much less the reader
 * owes under the new plan at that month. `monthlyDifferencePaise` is the new payment less the old one: positive
 * means the switch costs that much more every month.
 */
export function refinance(input) {
    const { balancePaise, oldPct, oldMonths, newPct, newMonths, feesPaise, horizon } = input;
    const oldPlan = plan(balancePaise, oldPct, oldMonths, horizon);
    const newPlan = plan(balancePaise, newPct, newMonths, horizon);
    const interestSavingPaise = oldPlan.interestToHorizonPaise - newPlan.interestToHorizonPaise - feesPaise;
    const fullTermSavingPaise = oldPlan.fullInterestPaise - newPlan.fullInterestPaise - feesPaise;
    const balanceDifferencePaise = oldPlan.balanceAtHorizonPaise - newPlan.balanceAtHorizonPaise;
    const monthlyDifferencePaise = newPlan.emiPaise - oldPlan.emiPaise;
    // What each plan has taken out of the reader's pocket by the horizon, switch costs included. This is the
    // figure that shows the extra principal was bought with the reader's own money, not conjured by the rate.
    const cashDifferencePaise = newPlan.cashToHorizonPaise + feesPaise - oldPlan.cashToHorizonPaise;

    // The break-even month is the first month at which the interest saving, net of the switch costs, is not
    // negative. Each plan is clamped at its own term, so the search runs to the longer of the two.
    let breakEvenMonth = null;
    const longest = Math.max(oldMonths, newMonths);
    for (let month = 1; month <= longest; month += 1) {
        const o = plan(balancePaise, oldPct, oldMonths, month);
        const n = plan(balancePaise, newPct, newMonths, month);
        if (o.interestToHorizonPaise - n.interestToHorizonPaise - feesPaise >= 0n) { breakEvenMonth = month; break; }
    }

    return { oldPlan, newPlan, feesPaise, cashDifferencePaise, interestSavingPaise, fullTermSavingPaise, balanceDifferencePaise, monthlyDifferencePaise, breakEvenMonth, horizon };
}

const pct = (x) => x.toFixed(2) + '%';

/** The sentence a reader acts on: the interest difference, the balance difference, and the cash it costs. */
export function verdictText(result) {
    const { oldPlan, newPlan, interestSavingPaise, balanceDifferencePaise, monthlyDifferencePaise, cashDifferencePaise, horizon, breakEvenMonth } = result;
    const cash = monthlyDifferencePaise === 0n
        ? 'at the same monthly payment'
        : monthlyDifferencePaise > 0n
            ? `for ${formatMoney(monthlyDifferencePaise)} more every month`
            : `for ${formatMoney(-monthlyDifferencePaise)} less every month`;
    const balance = balanceDifferencePaise === 0n
        ? 'and you owe the same at that point'
        : balanceDifferencePaise > 0n
            ? `and you owe ${formatMoney(balanceDifferencePaise)} less at that point`
            : `but you owe ${formatMoney(-balanceDifferencePaise)} more at that point`;
    // A rate that did not move is not a fall: the sentence says what happened to it, or says it is unchanged.
    const rateClause = newPlan.annualPct < oldPlan.annualPct
        ? `The rate falls from ${pct(oldPlan.annualPct)} to ${pct(newPlan.annualPct)}`
        : newPlan.annualPct > oldPlan.annualPct
            ? `The rate rises from ${pct(oldPlan.annualPct)} to ${pct(newPlan.annualPct)}`
            : `The rate is unchanged at ${pct(oldPlan.annualPct)}`;
    // The cash each plan has taken so far, switch costs included, so the extra principal is visible as money the
    // reader paid rather than a gain the rate produced.
    const pocket = cashDifferencePaise === 0n
        ? 'and both have taken the same cash from you by then'
        : cashDifferencePaise > 0n
            ? `and it has taken ${formatMoney(cashDifferencePaise)} more out of your pocket by then, switch costs included`
            : `and it has taken ${formatMoney(-cashDifferencePaise)} less out of your pocket by then, switch costs included`;
    if (interestSavingPaise >= 0n) {
        return `By month ${horizon} the new plan has cost ${formatMoney(interestSavingPaise)} less in interest and fees, ${balance}, ${cash}, ${pocket}. ${rateClause}${breakEvenMonth ? `, and the switch has paid for itself by month ${breakEvenMonth}` : ''}.`;
    }
    return `By month ${horizon} the new plan has cost ${formatMoney(-interestSavingPaise)} more in interest and fees, ${balance}, ${cash}, ${pocket}.${breakEvenMonth ? ` The switch pays for itself by month ${breakEvenMonth}.` : ' It does not pay for itself within either term on these figures.'}`;
}

/** The card's sentence: the shape of the trade in words, because the table above it already carries the figures.
 *  Repeating the four numbers in a paragraph is what made the card read as though it disagreed with itself. */
export function cardSentence(result) {
    const { monthlyDifferencePaise, cashDifferencePaise, balanceDifferencePaise, oldPlan, newPlan, horizon, breakEvenMonth } = result;
    const monthly = monthlyDifferencePaise === 0n ? 'the same each month' : monthlyDifferencePaise > 0n ? 'more each month' : 'less each month';
    const cash = cashDifferencePaise === 0n ? 'the same in cash overall' : cashDifferencePaise > 0n ? 'more in cash overall' : 'less in cash overall';
    const balance = balanceDifferencePaise === 0n ? 'owe the same' : balanceDifferencePaise > 0n ? 'owe less' : 'owe more';
    const interest = newPlan.interestToHorizonPaise < oldPlan.interestToHorizonPaise ? 'pay less interest' : newPlan.interestToHorizonPaise > oldPlan.interestToHorizonPaise ? 'pay more interest' : 'pay the same interest';
    const recovered = breakEvenMonth
        ? `The switch fee is recovered by month ${breakEvenMonth}.`
        : 'The switch fee is not recovered within either term on these figures.';
    return `By month ${horizon} you have paid ${monthly} and ${cash}, and you ${balance} and ${interest}. ${recovered}`;
}

/** What would make this comparison meaningless, said beside the verdict rather than instead of it. */
export function cautionText(result) {
    return [
        'Both plans are treated as fixed for their whole term, with the balance refinanced in full and the switch costs paid in cash today rather than added to the loan.',
        'Not modelled: a variable or reset rate, a part-disbursement, a penalty for prepaying the existing loan that you have not entered, insurance, and the tax treatment of any of it.',
        result.oldPlan.months !== result.newPlan.months
            ? 'The terms differ, so the monthly payments differ too: the interest figure alone does not show what the switch costs you in cash each month, which is why it is stated beside it.'
            : '',
    ].filter(Boolean).join(' ');
}

/** The statement to keep: both plans, every figure, and the comparison. */
export function statementText(result) {
    const { oldPlan, newPlan } = result;
    const out = [];
    const line = (p, name) => {
        out.push(name);
        out.push(`  balance ${formatMoney(p.balancePaise)} at ${pct(p.annualPct)} a year over ${p.months} months`);
        out.push(`  monthly payment: ${formatMoney(p.emiPaise)}`);
        out.push(`  interest to month ${result.horizon}: ${formatMoney(p.interestToHorizonPaise)}`);
        out.push(`  principal repaid to month ${result.horizon}: ${formatMoney(p.repaidToHorizonPaise)}`);
        out.push(`  balance at month ${result.horizon}: ${formatMoney(p.balanceAtHorizonPaise)}`);
        out.push(`  cash paid by month ${result.horizon}: ${formatMoney(p.cashToHorizonPaise + (p === newPlan ? result.feesPaise : 0n))}`);
        out.push(`  interest over the whole term: ${formatMoney(p.fullInterestPaise)}`);
    };
    line(oldPlan, 'The plan you have');
    line(newPlan, 'The plan you are offered');
    out.push('');
    out.push(verdictText(result));
    out.push('');
    out.push(cautionText(result));
    return out.join('\n');
}

/** Reads the seven typed fields, naming every bad one rather than one message for all. */
export function readInput(values) {
    const errors = [];
    const money = (label, text) => {
        const p = toPaise(text);
        if (p === null) errors.push(label);
        return p;
    };
    const rate = (label, text) => {
        const t = String(text == null ? '' : text).replace(/[,\s%]/g, '');
        if (t === '' || !/^\d+(\.\d{1,4})?$/.test(t)) { errors.push(label); return null; }
        const n = Number(t);
        if (n > 100) { errors.push(`${label} (a yearly rate up to 100)`); return null; }
        return n;
    };
    const whole = (label, text, max) => {
        const t = String(text == null ? '' : text).replace(/[,\s]/g, '');
        if (t === '' || !/^\d{1,3}$/.test(t)) { errors.push(label); return null; }
        const n = Number(t);
        if (n < 1 || n > max) { errors.push(`${label} (a whole number of months, 1 to ${max})`); return null; }
        return n;
    };
    const balancePaise = money('the balance owed today', values.balance);
    const oldPct = rate('the current yearly rate', values.oldRate);
    const oldMonths = whole('the months left on the current plan', values.oldMonths, 600);
    const newPct = rate('the new yearly rate', values.newRate);
    const newMonths = whole('the months on the new plan', values.newMonths, 600);
    const feesPaise = money('the one-time switch costs, or zero', values.fees);
    const horizon = whole('the comparison horizon in months', values.horizon, 600);
    // A switch cost at or above the balance is not a refinance: the reader would be paying the whole loan again
    // to move it, and every figure downstream would be arithmetic on an impossible trade.
    if (balancePaise !== null && feesPaise !== null && feesPaise >= balancePaise) {
        errors.push('switch costs smaller than the balance, since a cost at or above it is not a refinance');
    }
    return { balancePaise, oldPct, oldMonths, newPct, newMonths, feesPaise, horizon, errors };
}
