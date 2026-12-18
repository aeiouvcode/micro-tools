// Electricity bill check: telescope the slabs the reader typed, add the fixed and other charges,
// apply the duty on the base the reader states, and compare the result with the amount the bill
// printed. The page knows no state's tariff: every rate on it comes from the reader's own bill or
// their state's order, because a tariff order changes and a page carrying yesterday's table would be
// confidently wrong.
//
// Every figure is exact: money in paise, units in thousandths of a unit, both BigInt.

export const SCALE = 2;
export const UNIT_SCALE = 1000n;
export const MAX_SLABS = 6;
export const MAX_OTHER = 8;

/** A difference inside this many paise is the bill's rounding to the rupee, not a difference. */
export const ROUNDING_TOLERANCE_PAISE = 100n;

export const UNITS = {
    '₹': { one: 'paisa', many: 'paise' },
    '$': { one: 'cent', many: 'cents' },
    '€': { one: 'cent', many: 'cents' },
    '£': { one: 'penny', many: 'pence' },
};

export const VERDICTS = {
    match: 'MATCH',
    differs: 'DIFFERS',
    cannot: 'UNVERIFIED',
};

// Every verdict sentence names the figure it is talking about before it compares it. "The lines come to
// 2,365.50 below the amount the bill printed, 2,391.00" can be read as the lines coming to 2,365.50
// below that amount, which is a different number from the same sentence; the comparison is closed in
// one clause so there is only one reading.
export const VERDICT_WORDS = {
    match: (printed) => `The lines add to ${printed}, the amount the bill printed.`,
    rounding: (lines, by, printed) =>
        `The lines come to ${lines}, which is ${by} away from the ${printed} the bill printed. A difference inside one rupee is the bill's rounding to the rupee, not a difference in the charge.`,
    differs: (lines, by, direction, printed) =>
        `The lines come to ${lines}, which is ${by} ${direction} the ${printed} the bill printed. That is larger than the bill's rounding, so something on this bill follows a convention this page cannot see.`,
    cannot: (reason) => `This bill cannot be checked yet: ${reason}`,
};

export const CONVENTION_NOTE =
    'A difference can come from a convention this page cannot see: average billing when the meter was not read, a duty base different from the one typed, a slab edge typed differently, or a fixed charge the bill applies for part of the month. The page states arithmetic; the board states the tariff.';

export const ERRORS = {
    badMonth: 'Pick the month the bill covers.',
    badUnits: 'Type the units the bill charged for.',
    badPrinted: 'Type the total the bill printed.',
    noSlabs: 'Add at least one slab with a rate.',
    badSlab: 'A slab needs an upper limit and a rate, except the last one, which needs only a rate.',
    slabOrder: 'Slab upper limits have to increase down the list.',
    badRate: 'A rate does not read as a number.',
    badFixed: 'The fixed charge does not read as a number.',
    badDuty: 'The duty percentage does not read as a number.',
    badOther: 'An other charge needs a name and an amount.',
    badMultiplier: 'The meter multiplier does not read as a number.',
    badDays: 'The pro-rated days have to be between 1 and the days in the month.',
};

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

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
    return head + tail + (beyond > 500000n ? 1n : 0n);
}

/** Reads "-1,234.5" as -123450 paise, for an other charge that is a credit. */
export function parseSignedMoney(text) {
    const raw = String(text == null ? '' : text).replace(/[,\s]/g, '');
    if (raw.startsWith('-')) {
        const inner = parseMoney(raw.slice(1));
        return inner == null ? null : -inner;
    }
    return parseMoney(raw);
}

/** Reads "1,234.567" units as 1234567 thousandths. Returns null when it does not read. */
export function parseUnits(text) {
    const s = String(text == null ? '' : text).replace(/[,\s]/g, '');
    if (!/^\d*(\.\d{0,6})?$/.test(s) || s === '' || s === '.') return null;
    const [whole, frac = ''] = s.split('.');
    const fracPadded = (frac + '000000').slice(0, 6);
    const head = BigInt(whole || '0') * UNIT_SCALE;
    const tail = BigInt(fracPadded.slice(0, 3) || '0');
    const beyond = BigInt(fracPadded.slice(3) || '0');
    return head + tail + (beyond > 500n ? 1n : 0n);
}

/** Reads "5" or "5.25" percent as hundredths of a percent. */
export function parsePercent(text) {
    const s = String(text == null ? '' : text).replace(/[,\s%]/g, '');
    if (s === '') return 0n;
    if (!/^\d*(\.\d{0,4})?$/.test(s) || s === '.') return null;
    const [whole, frac = ''] = s.split('.');
    const fracPadded = (frac + '0000').slice(0, 4);
    return BigInt(whole || '0') * 100n + BigInt(fracPadded.slice(0, 2) || '0');
}

export function divRound(num, den) {
    if (den === 0n) return 0n;
    const q = num / den;
    const r = num % den;
    if (r === 0n) return q;
    return r * 2n >= den ? q + 1n : q;
}

// The formatter lives in money.mjs, which each builder inlines into the page it writes.
import { formatMoney } from './money.mjs';

export { formatMoney };

export function formatUnits(thousandths) {
    const whole = thousandths / UNIT_SCALE;
    const frac = (thousandths % UNIT_SCALE).toString().padStart(3, '0').replace(/0+$/, '');
    return frac ? `${whole}.${frac}` : `${whole}`;
}

/**
 * Telescopes the slabs over `units`. Slabs are [{ upTo: thousandths|null, rate: paise }], in order,
 * and the last one continues above the last edge. Returns one line per slab that carries units.
 */
export function telescope(units, slabs) {
    const lines = [];
    let from = 0n;
    for (let i = 0; i < slabs.length; i += 1) {
        const slab = slabs[i];
        const isLast = i === slabs.length - 1;
        const to = slab.upTo == null ? units : (slab.upTo < units ? slab.upTo : units);
        const inSlab = to > from ? to - from : 0n;
        if (inSlab > 0n) {
            const amount = divRound(inSlab * slab.rate, UNIT_SCALE);
            lines.push({ from, to, units: inSlab, rate: slab.rate, amount });
        }
        if (slab.upTo != null) from = slab.upTo > from ? slab.upTo : from;
        if (from >= units) break;
        if (isLast) break;
    }
    return lines;
}

/**
 * The whole check. Returns {errors:[...]} with no figures at all, or a result whose lines, totals and
 * verdict are all displayed figures.
 */
export function checkBill(input) {
    const errors = [];
    const info = monthInfo(input && input.month);
    if (!info) errors.push(ERRORS.badMonth);
    const currency = input && input.currency ? String(input.currency) : '₹';
    if (!UNITS[currency]) errors.push(ERRORS.badMonth);

    const units = parseUnits(input && input.units);
    if (units == null || units <= 0n) errors.push(ERRORS.badUnits);
    const printed = parseMoney(input && input.printed);
    if (printed == null) errors.push(ERRORS.badPrinted);

    const multiplier = input && String(input.multiplier || '').trim() !== '' ? parseUnits(input.multiplier) : UNIT_SCALE;
    if (multiplier == null || multiplier <= 0n) errors.push(ERRORS.badMultiplier);

    const slabsIn = (input && Array.isArray(input.slabs) ? input.slabs : []).slice(0, MAX_SLABS);
    const slabs = [];
    let lastEdge = 0n;
    for (let i = 0; i < slabsIn.length; i += 1) {
        const raw = slabsIn[i] || {};
        const rate = parseMoney(raw.rate);
        if (rate == null) { errors.push(ERRORS.badRate); continue; }
        const isLast = i === slabsIn.length - 1;
        let upTo = null;
        if (String(raw.upTo == null ? '' : raw.upTo).trim() !== '') {
            upTo = parseUnits(raw.upTo);
            if (upTo == null) { errors.push(ERRORS.badSlab); continue; }
        } else if (!isLast) {
            errors.push(ERRORS.badSlab);
            continue;
        }
        if (upTo != null) {
            if (upTo <= lastEdge) errors.push(ERRORS.slabOrder);
            lastEdge = upTo;
        }
        slabs.push({ upTo, rate });
    }
    if (slabs.length === 0) errors.push(ERRORS.noSlabs);

    const fixed = String((input && input.fixed) || '').trim() === '' ? 0n : parseMoney(input.fixed);
    if (fixed == null || fixed < 0n) errors.push(ERRORS.badFixed);
    const dutyPct = parsePercent(input && input.duty);
    if (dutyPct == null || dutyPct < 0n) errors.push(ERRORS.badDuty);
    const dutyBase = input && input.dutyBase === 'energyFixed' ? 'energyFixed' : 'energy';

    const othersIn = (input && Array.isArray(input.others) ? input.others : []).slice(0, MAX_OTHER);
    const others = [];
    for (const o of othersIn) {
        const name = String((o && o.name) || '').trim();
        const amount = parseSignedMoney(o && o.amount);
        if (!name || amount == null) { errors.push(ERRORS.badOther); continue; }
        others.push({ name, amount });
    }

    let days = 0;
    let prorataDays = 0;
    if (info) {
        days = info.days;
        const raw = String((input && input.prorataDays) || '').trim();
        if (raw !== '') {
            const n = Number(raw);
            if (!Number.isInteger(n) || n < 1 || n > days) errors.push(ERRORS.badDays);
            else prorataDays = n;
        }
    }

    if (errors.length) return { errors: [...new Set(errors)] };

    const effectiveUnits = divRound(units * multiplier, UNIT_SCALE);
    const slabLines = telescope(effectiveUnits, slabs);
    const energy = slabLines.reduce((s, l) => s + l.amount, 0n);
    const fixedCharged = prorataDays ? divRound(fixed * BigInt(prorataDays), BigInt(days)) : fixed;
    const othersSum = others.reduce((s, o) => s + o.amount, 0n);
    const dutyBaseAmount = dutyBase === 'energyFixed' ? energy + fixedCharged : energy;
    const duty = divRound(dutyBaseAmount * dutyPct, 10000n);
    const total = energy + fixedCharged + othersSum + duty;

    const difference = printed - total;
    const magnitude = difference < 0n ? -difference : difference;
    let verdict;
    let verdictText;
    if (magnitude === 0n) {
        verdict = VERDICTS.match;
        verdictText = VERDICT_WORDS.match(formatMoney(printed, currency));
    } else if (magnitude <= ROUNDING_TOLERANCE_PAISE) {
        verdict = VERDICTS.match;
        verdictText = VERDICT_WORDS.rounding(formatMoney(total, currency), formatMoney(magnitude, currency), formatMoney(printed, currency));
    } else {
        verdict = VERDICTS.differs;
        verdictText = VERDICT_WORDS.differs(formatMoney(total, currency), formatMoney(magnitude, currency),
            difference > 0n ? 'below' : 'above', formatMoney(printed, currency));
    }

    return {
        errors: [],
        info,
        currency,
        units,
        effectiveUnits,
        multiplier,
        slabs,
        slabLines,
        energy,
        fixed,
        fixedCharged,
        prorataDays,
        days,
        others,
        othersSum,
        dutyBase,
        dutyBaseAmount,
        dutyPct,
        duty,
        total,
        printed,
        difference,
        magnitude,
        verdict,
        verdictText,
        rounding: magnitude !== 0n && magnitude <= ROUNDING_TOLERANCE_PAISE,
    };
}

/** The bill check as text, ready to send to the board or the landlord. */
/**
 * The letter to the board. The statement is the evidence; this is the message a reader sends, and the
 * board has not seen the page, so both figures are written out in it and nothing points back at the page.
 * The figures are the statement's own strings - same fields, same formatters - so the two cannot disagree
 * without this function being wrong. See electricity-letter-PRE-REGISTRATION.md.
 */
export function ebillMessage(result) {
    if (!result || (result.errors && result.errors.length) || result.total == null) return '';
    const c = result.currency;
    const out = [];
    out.push(`Subject: the charges on my electricity bill for ${result.info.label}`);
    out.push('');
    out.push('Hello,');
    out.push('');
    out.push(`I am checking the charges on my electricity bill for ${result.info.label}. The bill prints ${formatMoney(result.printed, c)}, and working the units through the slab rates I have, with the fixed charges and the duty, the lines come to ${formatMoney(result.total, c)}.`);
    out.push('');
    if (result.verdict === VERDICTS.differs) {
        out.push(`That is ${formatMoney(result.magnitude, c)} ${result.difference > 0n ? 'below' : 'above'} the figure the bill prints, which is more than a rupee.`);
        out.push('');
        out.push('Could you tell me which convention on this bill I am not applying - average billing, a duty base other than the one I have used, a slab edge, or a fixed charge for part of the month?');
    } else if (result.rounding) {
        out.push(`That is ${formatMoney(result.magnitude, c)} away from the printed figure, which is the bill's rounding to the rupee rather than a difference in the charge.`);
        out.push('');
        out.push('Could you confirm that this bill is rounded to the rupee, so I can read the next one the same way?');
    } else {
        out.push('The two figures agree, so the arithmetic on this bill adds up against the rates I have.');
        out.push('');
        out.push('Could you confirm the slab rates and the duty base that applied to this bill, so I can check the next one against the same basis?');
    }
    out.push('');
    // The letter asks the recipient to confirm the figures, so it gives them the working. One sentence rather
    // than a bare URL after the signature, which would read as a footer. Decided 18 December for the move-out
    // letter (ledger-runs/DECISION-2026-12-18-letter-reference.md) and applied to every page whose letter asks for
    // confirmation: a tool that asks someone to confirm a number and will not show them the number is the same
    // defect on one page or seven. THIS FILE IS THE SOURCE - the page is generated from it by tests/build-*.mjs.
    out.push('');
    out.push(`The working is at https://aeiouvcode.github.io/micro-tools/electricity-bill-check.html if you want to check any line.`);
    out.push('Thank you,');
    return out.join('\n');
}

export function statementText(result, meta) {
    const c = result.currency;
    const out = [];
    out.push(`Electricity bill check for ${result.info.label}`);
    if (meta && meta.provider) out.push(`Bill from: ${meta.provider}`);
    out.push(`Units charged: ${formatUnits(result.units)}${result.multiplier !== UNIT_SCALE ? ` (meter multiplier ${formatUnits(result.multiplier)})` : ''}`);
    out.push('');
    for (const l of result.slabLines) {
        out.push(`${formatUnits(l.from)}-${formatUnits(l.to)} units at ${formatMoney(l.rate, c)}: ${formatMoney(l.amount, c)}`);
    }
    out.push(`Fixed charges: ${formatMoney(result.fixedCharged, c)}${result.prorataDays ? ` (${result.prorataDays} of ${result.days} days)` : ''}`);
    for (const o of result.others) out.push(`${o.name}: ${formatMoney(o.amount, c)}`);
    out.push(`Duty at ${(Number(result.dutyPct) / 100).toFixed(2)} percent on ${result.dutyBase === 'energyFixed' ? 'energy and fixed charges' : 'energy'}: ${formatMoney(result.duty, c)}`);
    out.push('');
    out.push(`The lines add to: ${formatMoney(result.total, c)}`);
    out.push(`The bill printed: ${formatMoney(result.printed, c)}`);
    out.push(`Verdict: ${result.verdict}. ${result.verdictText}`);
    if (result.verdict === VERDICTS.differs) out.push(CONVENTION_NOTE);
    if (meta && meta.date) out.push(`Produced ${meta.date}`);
    if (meta && meta.url) out.push(meta.url);
    return out.join('\n');
}
