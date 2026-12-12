// Refinance switch costs: pay them in cash today, or add them to the new loan.
//
// Three ways to be at the same starting point: stay on the loan you have, refinance and pay the switch costs in
// cash, or refinance and add them to the principal. All three start from the balance owed today, so the figure
// that compares them is the cost to date: cash paid by the month you choose (the monthly payments, plus the fee
// if you paid it) plus the balance still owed, less the balance you started with. That is interest plus fees, and
// it is the same quantity for all three because the starting balance is identical.
//
// Money is integer paise; rates are floating point, because a rate is not a balance.

export const TOOL_URL = 'https://aeiouvcode.github.io/micro-tools/refinance-fee-financing.html';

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

export function emiPaise(principalPaise, annualPct, months) {
    const p = Number(principalPaise);
    const r = annualPct / 1200;
    const emi = r === 0 ? p / months : (p * r) / (1 - Math.pow(1 + r, -months));
    return BigInt(Math.round(emi));
}

/** One loan amortised month by month, measured at a horizon (clamped at the term). */
export function schedule(principalPaise, annualPct, months, horizon) {
    const emi = emiPaise(principalPaise, annualPct, months);
    const monthlyRate = annualPct / 1200;
    let balance = principalPaise;
    let interestToHorizon = 0n;
    let cashToHorizon = 0n;
    let fullInterest = 0n;
    let balanceAtHorizon = principalPaise;
    for (let month = 1; month <= months; month += 1) {
        const charge = BigInt(Math.round(Number(balance) * monthlyRate));
        const owed = balance + charge;
        const payment = month === months || emi > owed ? owed : emi;
        fullInterest += charge;
        if (month <= horizon) {
            interestToHorizon += charge;
            cashToHorizon += payment;
        }
        balance = owed - payment;
        if (month === horizon) balanceAtHorizon = balance;
    }
    const atHorizon = horizon >= months ? 0n : balanceAtHorizon;
    return { principalPaise, annualPct, months, emiPaise: emi, interestToHorizonPaise: interestToHorizon, cashToHorizonPaise: cashToHorizon, balanceAtHorizonPaise: atHorizon, fullInterestPaise: fullInterest };
}

export function feeChoices(input) {
    const { balancePaise, oldPct, oldMonths, newPct, newMonths, feesPaise, horizon } = input;
    // `cashFee` is what leaves the reader's pocket at the switch; `feeInCost` is the cost borne over the loan,
    // which is the same fee whether paid today or borrowed, because a financed fee is repaid in the principal.
    const build = (principal, rate, months, cashFee, feeInCost) => {
        const plan = schedule(principal, rate, months, horizon);
        const cost = plan.cashToHorizonPaise + cashFee + plan.balanceAtHorizonPaise - balancePaise;
        return { ...plan, cashFeePaise: cashFee, costToHorizonPaise: cost, fullCostPaise: plan.fullInterestPaise + feeInCost };
    };
    const options = {
        keep: build(balancePaise, oldPct, oldMonths, 0n, 0n),
        cash: build(balancePaise, newPct, newMonths, feesPaise, feesPaise),
        financed: build(balancePaise + feesPaise, newPct, newMonths, 0n, feesPaise),
    };
    const ranked = ['keep', 'cash', 'financed'].slice().sort((a, b) => {
        const d = options[a].costToHorizonPaise - options[b].costToHorizonPaise;
        return d < 0n ? -1 : d > 0n ? 1 : 0;
    });
    const best = ranked[0];
    const tied = ranked.filter((k) => options[k].costToHorizonPaise === options[best].costToHorizonPaise);
    return { options, ranked, best, tied, horizon, balancePaise, feesPaise };
}

const NAMES = { keep: 'staying on the loan you have', cash: 'refinancing and paying the costs in cash', financed: 'refinancing and adding the costs to the loan' };

export function verdictText(result) {
    const { options, best, tied, horizon, feesPaise } = result;
    const cost = (k) => options[k].costToHorizonPaise;
    if (tied.length > 1) {
        const label = tied.map((k) => NAMES[k]).join(' and ');
        return `By month ${horizon}, ${label} cost the same to the paisa: ${formatMoney(cost(best))}.`;
    }
    const second = result.ranked[1];
    const gap = cost(second) - cost(best);
    const opening = `By month ${horizon}, ${NAMES[best]} costs least: ${formatMoney(cost(best))} in interest and fees, ${formatMoney(gap)} less than ${NAMES[second]}.`;
    if (best === 'cash' && feesPaise > 0n) {
        return `${opening} It needs ${formatMoney(feesPaise)} in cash at the switch, which ${NAMES.financed} does not.`;
    }
    if (best === 'financed') {
        return `${opening} It adds ${formatMoney(feesPaise)} to the loan instead of taking it in cash today, and still comes out ahead by that month.`;
    }
    if (best === 'keep') {
        return `${opening} On these figures the switch does not repay its own cost by then, whether you pay the costs in cash or add them to the loan.`;
    }
    return opening;
}

export function cautionText() {
    return 'All three are treated as fixed for their whole term at the same offered rate, with the costs either paid in cash at the switch or added to the principal in full. Not modelled: a lender that charges a higher rate when the costs are financed, a variable or reset rate, insurance, a prepayment penalty, the tax treatment, and anything done with the cash you would otherwise have spent.';
}

export function statementText(result) {
    const out = [];
    const line = (k) => {
        const o = result.options[k];
        out.push(NAMES[k][0].toUpperCase() + NAMES[k].slice(1));
        out.push(`  principal ${formatMoney(o.principalPaise)} at ${o.annualPct.toFixed(2)} per cent a year over ${o.months} months`);
        out.push(`  monthly payment: ${formatMoney(o.emiPaise)}`);
        out.push(`  cash paid by month ${result.horizon}: ${formatMoney(o.cashToHorizonPaise)}${o.cashFeePaise > 0n ? ` plus ${formatMoney(o.cashFeePaise)} of costs at the switch` : ''}`);
        out.push(`  balance at month ${result.horizon}: ${formatMoney(o.balanceAtHorizonPaise)}`);
        out.push(`  cost to month ${result.horizon}: ${formatMoney(o.costToHorizonPaise)}`);
        out.push(`  interest and fees over the whole term: ${formatMoney(o.fullCostPaise)}`);
    };
    ['keep', 'cash', 'financed'].forEach(line);
    out.push('');
    out.push(verdictText(result));
    out.push('');
    out.push(cautionText());
    return out.join('\n');
}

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
    const oldMonths = whole('the months left on the current loan', values.oldMonths, 600);
    const newPct = rate('the offered yearly rate', values.newRate);
    const newMonths = whole('the months on the new loan', values.newMonths, 600);
    const feesPaise = money('the switch costs, or zero', values.fees);
    const horizon = whole('the month to compare at', values.horizon, 600);
    if (balancePaise !== null && feesPaise !== null && feesPaise >= balancePaise) {
        errors.push('switch costs smaller than the balance, since a cost at or above it is not a refinance');
    }
    return { balancePaise, oldPct, oldMonths, newPct, newMonths, feesPaise, horizon, errors };
}
