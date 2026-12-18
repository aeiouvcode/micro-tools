// Household split: one month's shared bills, split by person-days, into one statement per person.
//
// Every figure is an exact fraction of paise held in BigInt. Each share is rounded half away from
// zero to the paisa, and the difference between the bill and the sum of the rounded shares is named
// as drift: no person's share is ever adjusted to make a column add up. That rule and the sentence
// that explains it read the same constant, DRIFT_TOLERANCE_PAISE, so they cannot say different things.

export const SCALE = 2;
export const MAX_PEOPLE = 8;
export const MAX_BILLS = 8;

/** Bills whose drift is at or under this many paise are called settled in the sentence. */
export const DRIFT_TOLERANCE_PAISE = 0n;

export const DRIFT_WORDS = {
    none: 'The rounded shares add back to the bill exactly.',
    // `dir` is the direction of the rounding: the rounded shares come to a figure that is `less` or
    // `more` than the bill. The sentence states the direction because a remainder that goes the other
    // way is the commoner case and reading it backwards is the error a reader would act on.
    some: (n, word, dir) =>
        `The rounded shares come to ${n} ${word} ${dir} than the bill: that difference is shown as drift rather than taken from anyone's share.`,
    covered: (name, n, word, dir) =>
        dir === 'less'
            ? `The rounded shares come to ${n} ${word} less than the bill; ${name}'s total is raised by that ${n} ${word} so the column lands on the bill.`
            : `The rounded shares come to ${n} ${word} more than the bill; ${name}'s total is reduced by that ${n} ${word} so the column lands on the bill.`,
    // With no absorber the total is honest and unfinished at the same time, and the statement says so
    // on the total line itself rather than in a note underneath.
    open: (n, word, dir) =>
        `THIS TOTAL IS NOT FINAL: the rounded shares come to ${n} ${word} ${dir} than the bills and no one has been named to cover the difference.`,
};

/** "1 paisa", "2 paise": the unit word belongs to the count, so it agrees with it. */
export function unitWord(n, currency) {
    const u = UNITS[currency] || { one: 'paisa', many: 'paise' };
    return n === 1n ? u.one : u.many;
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The not-ready states the engine can name. An unfinished form is not a refusal, so it comes back as one of
 * these rather than as a message: a value nobody branches on is invisible and a branch for a value nobody
 * produces is dead, so the set is declared here and the check requires it to match what is actually produced. */
export const WAITING = {
    people: 'people',
    bills: 'bills',
};

export const UNITS = {
    '₹': { one: 'paisa', many: 'paise' },
    '$': { one: 'cent', many: 'cents' },
    '€': { one: 'cent', many: 'cents' },
    '£': { one: 'penny', many: 'pence' },
};

export const ERRORS = {
    noName: 'Every person needs a name.',
    dupName: 'Two people have the same name. Give each person a different name.',
    dateOutside: 'A date falls outside the month. Check the join and leave dates.',
    dateOrder: 'Someone leaves before they join. Check that person\'s dates.',
    zeroDays: 'Someone has no days in this month. Check their dates.',
    billNoName: 'Every bill needs a name.',
    billNegative: 'A bill amount cannot be negative.',
    billBad: 'A bill amount does not read as a number.',
    badMonth: 'Pick a month to split.',
    badCurrency: 'Pick a currency.',
    badAbsorber: 'The person covering the remainder is not in this household.',
};

export function isLeap(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year, month) {
    if (month === 2) return isLeap(year) ? 29 : 28;
    return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

export function monthInfo(value) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(value || '').trim());
    if (!m) return null;
    const year = Number(m[1]);
    const month = Number(m[2]);
    if (month < 1 || month > 12 || year < 1900 || year > 2200) return null;
    return { year, month, days: daysInMonth(year, month), label: `${MONTH_NAMES[month - 1]} ${year}` };
}

/** Reads "1,234.5" as 123450 paise. Returns null when it does not read as a number. */
export function parseMoney(text) {
    const s = String(text == null ? '' : text).replace(/[,\s]/g, '');
    if (!/^\d*(\.\d{0,6})?$/.test(s) || s === '' || s === '.') return null;
    const [whole, frac = ''] = s.split('.');
    const fracPadded = (frac + '000000').slice(0, 6);
    const head = BigInt(whole || '0') * 100n;
    const tail = BigInt(fracPadded.slice(0, 2) || '0');
    const beyond = BigInt(fracPadded.slice(2) || '0');
    const value = head + tail + (beyond > 500000n ? 1n : 0n);
    return value;
}

/** Half away from zero, for the non-negative values this page handles. */
export function divRound(num, den) {
    if (den === 0n) return 0n;
    const q = num / den;
    const r = num % den;
    if (r === 0n) return q;
    return r * 2n >= den ? q + 1n : q;
}

/** Indian grouping: 123456789 -> "12,34,567.89". */
// The formatter lives in money.mjs, which each builder inlines into the page it writes.
import { formatMoney } from './money.mjs';

export { formatMoney };

export function formatDays(n) {
    return n === 1 ? '1 day' : `${n} days`;
}

/** Inclusive day count for one person inside a month of `days`. */
export function personDays(person, days, errors) {
    const from = person.from == null || person.from === '' ? 1 : Number(person.from);
    const to = person.to == null || person.to === '' ? days : Number(person.to);
    if (!Number.isInteger(from) || !Number.isInteger(to)) {
        errors.push(ERRORS.dateOutside);
        return 0;
    }
    if (from < 1 || to > days) {
        errors.push(ERRORS.dateOutside);
        return 0;
    }
    if (to < from) {
        errors.push(ERRORS.dateOrder);
        return 0;
    }
    return to - from + 1;
}

/**
 * Splits every bill by person-days. Returns either {errors:[...]} with no figures at all, or a
 * result whose shares, sums and drift are all displayed figures.
 */
export function computeHousehold(input) {
    const errors = [];
    const info = monthInfo(input && input.month);
    if (!info) errors.push(ERRORS.badMonth);
    const currency = input && input.currency ? String(input.currency) : '₹';
    if (!UNITS[currency]) errors.push(ERRORS.badCurrency);

    const peopleIn = (input && Array.isArray(input.people) ? input.people : []).slice(0, MAX_PEOPLE);
    // An empty household is a form the reader has not finished, not a mistake they made. Saying so HERE, before
    // any message is pushed, removes the class rather than the symptom: there is no empty-household error to drop,
    // so a caller cannot surface one and a future caller cannot forget to. The page keeps its own waiting text;
    // this only means the engine no longer computes a refusal nobody asked for.
    if (peopleIn.length === 0) return { errors: [], waiting: WAITING.people };
    const names = [];
    for (const p of peopleIn) {
        const name = String((p && p.name) || '').trim();
        if (!name) { errors.push(ERRORS.noName); continue; }
        if (names.some((n) => n.toLowerCase() === name.toLowerCase())) errors.push(ERRORS.dupName);
        names.push(name);
    }

    const absorber = input && input.absorber ? String(input.absorber).trim() : '';
    if (absorber && !names.some((n) => n.toLowerCase() === absorber.toLowerCase())) errors.push(ERRORS.badAbsorber);
    const isAbsorber = (name) => absorber !== '' && name.toLowerCase() === absorber.toLowerCase();

    const billsIn = (input && Array.isArray(input.bills) ? input.bills : []).slice(0, MAX_BILLS);
    // The same shape as the empty household, for the same reason: the page short-circuits on an empty bill
    // list before it ever calls this, so a refusal computed here was a message no reader could see either.
    if (billsIn.length === 0) return { errors: [], waiting: WAITING.bills };
    const bills = [];
    for (const b of billsIn) {
        const name = String((b && b.name) || '').trim();
        if (!name) errors.push(ERRORS.billNoName);
        const amount = parseMoney(b && b.amount);
        // parseMoney reads digits only, so a minus sign never got as far as the negative branch and a
        // reader who typed -250 was told the amount "does not read as a number". The sign is read here,
        // before the number is, so the sentence written for a negative amount can actually be seen.
        const rawAmount = String((b && b.amount) == null ? '' : b.amount).trim();
        if (/^[-\u2212]/.test(rawAmount)) errors.push(ERRORS.billNegative);
        else if (amount == null) errors.push(ERRORS.billBad);
        else if (amount < 0n) errors.push(ERRORS.billNegative);
        bills.push({ name, amount: amount == null ? 0n : amount });
    }

    let days = 0;
    const people = [];
    if (info) {
        days = info.days;
        for (const p of peopleIn) {
            const name = String((p && p.name) || '').trim();
            const d = personDays(p, days, errors);
            if (d === 0 && !errors.includes(ERRORS.dateOrder) && !errors.includes(ERRORS.dateOutside)) errors.push(ERRORS.zeroDays);
            people.push({ name, days: d });
        }
    }

    if (errors.length) return { errors: [...new Set(errors)] };

    const totalDays = people.reduce((s, p) => s + p.days, 0);
    if (totalDays === 0) return { errors: [ERRORS.zeroDays] };

    const splitBills = bills.map((b) => {
        const shares = people.map((p) => ({
            name: p.name,
            days: p.days,
            share: divRound(b.amount * BigInt(p.days), BigInt(totalDays)),
        }));
        const sum = shares.reduce((s, x) => s + x.share, 0n);
        const drift = b.amount - sum;
        // A named absorber covers each bill's remainder, so their line is the bill less everyone
        // else's rounded share. Their own rounded share stays visible beside it.
        const others = shares.filter((s) => !isAbsorber(s.name)).reduce((s, x) => s + x.share, 0n);
        for (const s of shares) s.adjusted = isAbsorber(s.name) ? b.amount - others : s.share;
        return { name: b.name, amount: b.amount, shares, sum, drift, covered: absorber !== '' && drift !== 0n };
    });

    const perPerson = people.map((p) => {
        const lines = splitBills.map((b) => {
            const mine = b.shares.find((s) => s.name === p.name);
            return { bill: b.name, share: mine.share, adjusted: mine.adjusted };
        });
        const total = lines.reduce((s, l) => s + l.share, 0n);
        const adjustedTotal = lines.reduce((s, l) => s + l.adjusted, 0n);
        return { name: p.name, days: p.days, lines, total, adjustedTotal, absorbs: isAbsorber(p.name) };
    });

    const billed = splitBills.reduce((s, b) => s + b.amount, 0n);
    const sharesSum = perPerson.reduce((s, p) => s + p.total, 0n);
    const drift = billed - sharesSum;
    const adjustedSum = perPerson.reduce((s, p) => s + p.adjustedTotal, 0n);

    return {
        errors: [],
        info,
        currency,
        days,
        people,
        totalDays,
        bills: splitBills,
        perPerson,
        absorber,
        totals: { billed, sharesSum, drift, adjustedSum },
    };
}

/** The sentence that explains the drift, read from the same constant the arithmetic uses. */
export function driftSentence(driftPaise, currency = '₹', absorber = '') {
    const abs = driftPaise < 0n ? -driftPaise : driftPaise;
    if (abs <= DRIFT_TOLERANCE_PAISE) return DRIFT_WORDS.none;
    const word = unitWord(abs, currency);
    const dir = driftPaise > 0n ? 'less' : 'more';
    if (absorber) return DRIFT_WORDS.covered(absorber, abs.toString(), word, dir);
    return DRIFT_WORDS.some(abs.toString(), word, dir);
}

/** Says, on the total line, that a total with open drift is not yet a figure to transfer. */
export function unreconciledSentence(driftPaise, currency = '₹') {
    const abs = driftPaise < 0n ? -driftPaise : driftPaise;
    if (abs <= DRIFT_TOLERANCE_PAISE) return DRIFT_WORDS.none;
    return DRIFT_WORDS.open(abs.toString(), unitWord(abs, currency), driftPaise > 0n ? 'less' : 'more');
}

/** One person's statement, plain text, ready to paste into a group chat. */
export function statementText(person, result, meta) {
    const currency = result.currency;
    const out = [];
    out.push(`Household split for ${result.info.label}`);
    if (meta && meta.household) out.push(`Household: ${meta.household}`);
    out.push(`Person: ${person.name} (${formatDays(person.days)} of ${result.days})`);
    out.push('');
    for (const line of person.lines) out.push(`${line.bill}: ${formatMoney(line.share, currency)}`);
    out.push('');
    // The person covering the remainder is the one who has to send money, so their statement leads
    // with the figure they transfer and explains the rounded share underneath it.
    const covers = person.absorbs && result.totals.drift !== 0n;
    out.push(`Total for ${person.name}: ${formatMoney(covers ? person.adjustedTotal : person.total, currency)}`);
    if (covers) {
        const mag = result.totals.drift < 0n ? -result.totals.drift : result.totals.drift;
        out.push(`Rounded share ${formatMoney(person.total, currency)}, adjusted by the ${mag.toString()} ${unitWord(mag, currency)} remainder ${person.name} covers.`);
    }
    if (result.totals.drift !== 0n && !result.absorber) out.push(unreconciledSentence(result.totals.drift, currency));
    out.push(`Bills for the month: ${formatMoney(result.totals.billed, currency)}`);
    out.push(`Sum of everyone's rounded shares: ${formatMoney(result.totals.sharesSum, currency)}`);
    if (result.totals.drift !== 0n) {
        out.push(`Drift, named rather than absorbed: ${formatMoney(result.totals.drift, currency)}`);
    }
    out.push(driftSentence(result.totals.drift, currency, result.absorber));
    out.push('');
    out.push(`Split by person-days: each bill is shared in proportion to the days each person was in the household.`);
    if (meta && meta.date) out.push(`Produced ${meta.date}`);
    if (meta && meta.url) out.push(meta.url);
    return out.join('\n');
}

/** The whole household in one block, for the person who pays the bills. */
export function householdText(result, meta) {
    const currency = result.currency;
    const out = [];
    out.push(`Household split for ${result.info.label}`);
    if (meta && meta.household) out.push(`Household: ${meta.household}`);
    out.push('');
    for (const b of result.bills) {
        out.push(`${b.name}: ${formatMoney(b.amount, currency)}`);
        for (const s of b.shares) out.push(`  ${s.name}, ${formatDays(s.days)}: ${formatMoney(s.share, currency)}`);
        out.push(`  Shares add to ${formatMoney(b.sum, currency)}, drift ${formatMoney(b.drift, currency)}`);
    }
    out.push('');
    for (const p of result.perPerson) {
        out.push(`${p.name}, ${formatDays(p.days)}: ${formatMoney(p.total, currency)}`);
        if (p.absorbs && result.totals.drift !== 0n) out.push(`  covers the remainder: ${formatMoney(p.adjustedTotal, currency)}`);
    }
    out.push('');
    out.push(`Bills for the month: ${formatMoney(result.totals.billed, currency)}`);
    out.push(`Sum of everyone's rounded shares: ${formatMoney(result.totals.sharesSum, currency)}`);
    out.push(result.absorber
        ? `Remainder, covered by ${result.absorber}: ${formatMoney(result.totals.drift, currency)}`
        : `Remainder, shown open: ${formatMoney(result.totals.drift, currency)}`);
    if (result.absorber && result.totals.drift !== 0n) out.push(`Sum with ${result.absorber} covering the remainder: ${formatMoney(result.totals.adjustedSum, currency)}`);
    if (!result.absorber && result.totals.drift !== 0n) out.push(unreconciledSentence(result.totals.drift, currency));
    out.push(driftSentence(result.totals.drift, currency, result.absorber));
    if (meta && meta.date) out.push(`Produced ${meta.date}`);
    if (meta && meta.url) out.push(meta.url);
    return out.join('\n');
}
