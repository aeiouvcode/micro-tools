// Full and final settlement: salary to the last working day, leave encashment, notice, bonus,
// gratuity, then the typed TDS, recoveries and amounts already paid, turned into one statement
// someone can forward to HR.
//
// The notice arithmetic, the part-month arithmetic, the money parsing and the formatting are the
// move-out settlement page's functions, imported by name rather than restated: two pages that
// disagree in public about the same arithmetic would be worse than either being wrong alone.
//
// Rounding is inherited with the code: each line is rounded once to the paisa, half away from
// zero, and the net is the sum of the lines the reader can see. The exact net is kept beside it.

import {
    UNITS,
    parseDateInput,
    parseDecimal,
    toMinor,
    formatMoney,
    formatFraction,
    roundFraction,
    dailyRate,
    partMonthCharge,
    noticeCharge,
    formatDate,
} from './settlement.mjs';

// Section 4(3) of the Payment of Gratuity Act, 1972 caps what is payable to one employee. The
// amount is not in the Act: the sub-section says "such amount as may be notified", and S.O. 1420(E)
// of 29 March 2018 notified twenty lakh rupees. The value lives in rates.json as gratuity.ceiling,
// and tests/rates-check.mjs fails if this constant stops appearing on the page.
const GRATUITY_CEILING_MINOR = 2000000n * 100n;

export const FF_URL = 'https://aeiouvcode.github.io/micro-tools/full-and-final-settlement.html';

export const FF_BASES = ['actual', 'thirty'];

export const FF_BASIS_INFO = {
    actual: { name: 'Calendar days', convention: 'gross x days worked / days in that month' },
    thirty: { name: '30-day month', convention: 'gross x days worked / 30' },
};

export const FF_LEAVE_BASES = ['gross', 'basic'];

function ffMoney(raw, field, label) {
    const parsed = parseDecimal(raw);
    if (!parsed.ok) return { ok: false, error: parsed.error, field };
    const minor = toMinor(parsed.value);
    if (!minor.ok) return { ok: false, error: minor.error, field };
    return { ok: true, minor: minor.minor, label };
}

function ffWhole(raw, field, low, high, message) {
    const text = String(raw == null ? '' : raw).trim();
    if (!/^\d+$/.test(text)) return { ok: false, error: message, field };
    const value = Number(text);
    if (value < low || value > high) return { ok: false, error: message, field };
    return { ok: true, value };
}

/**
 * Build a full and final settlement.
 *
 * input: {
 *   currency, gross, lastDay, basis,
 *   leaveDays, leaveBasis, basic,
 *   noticeApplies, noticeRequired, noticeGiven,
 *   bonusApplies, bonusAnnual, bonusMonths,
 *   gratuityApplies, gratuityBasicDa, gratuityYears,
 *   tds, recoveries: [{label, amount}], paid: [{label, amount}]
 * }
 *
 * Signs: positive means the employer owes the employee.
 */
export function ffSettlement(input) {
    const currency = input.currency || '₹';
    const basis = input.basis || 'actual';
    if (!FF_BASES.includes(basis)) return { ok: false, error: 'Pick how a part month is worked out.', field: 'basis' };

    const gross = ffMoney(input.gross, 'gross', 'Monthly gross');
    if (!gross.ok) return gross;
    if (gross.minor <= 0n) return { ok: false, error: 'Use a gross above zero.', field: 'gross' };

    const last = parseDateInput(input.lastDay);
    if (!last.ok) return { ok: false, error: last.error, field: 'lastDay' };

    const leaveDays = ffWhole(input.leaveDays, 'leaveDays', 0, 365, 'Type leave days left as a whole number, 0 to 365.');
    if (!leaveDays.ok) return leaveDays;

    const leaveBasis = input.leaveBasis || 'gross';
    if (!FF_LEAVE_BASES.includes(leaveBasis)) return { ok: false, error: 'Pick what leave is encashed on.', field: 'leaveBasis' };

    let basicMinor = 0n;
    if (leaveBasis === 'basic' || input.gratuityApplies) {
        const basicRaw = String(input.basic == null ? '' : input.basic).trim();
        if (basicRaw === '') {
            return { ok: false, error: 'Type the monthly basic, since leave or gratuity is worked out on it.', field: 'basic' };
        }
        const basic = ffMoney(basicRaw, 'basic', 'Monthly basic');
        if (!basic.ok) return basic;
        if (basic.minor <= 0n) {
            return { ok: false, error: 'Type a monthly basic above zero.', field: 'basic' };
        }
        basicMinor = basic.minor;
    }

    const lines = [];
    const push = (line) => lines.push(line);

    // 1. Salary to the last working day. partMonthCharge runs from the 1st of the month to the
    // last day of stay and guards at one month's salary; the guard is an input check, not a cap.
    const part = partMonthCharge(basis, gross.minor, last.year, last.month, last.day);
    push({
        key: 'salary',
        label: `Salary ${formatDate(last.year, last.month, 1)} to ${formatDate(last.year, last.month, last.day)}`,
        detail: `${part.days} of ${part.length} days` + (part.capped ? '; guarded at one month, an input check and not a legal cap' : ''),
        numerator: part.numerator,
        denominator: part.denominator,
        sign: 1n,
        kind: 'computed',
        guard: part.capped,
    });

    // 2. Leave encashment: leave days times the daily basis the employer uses.
    const leaveRate = leaveBasis === 'basic'
        ? dailyRate('thirty', basicMinor, last.year, last.month)
        : dailyRate('thirty', gross.minor, last.year, last.month);
    push({
        key: 'leave',
        label: `Leave encashment, ${leaveDays.value} day${leaveDays.value === 1 ? '' : 's'}`,
        detail: leaveBasis === 'basic' ? 'basic / 30 a day' : 'gross / 30 a day',
        numerator: leaveRate.numerator * BigInt(leaveDays.value),
        denominator: leaveRate.denominator,
        sign: 1n,
        kind: 'computed',
    });

    // 3. Notice. The line is always present so the reader can see the question was asked; it
    // carries zero when the notice served covers what the contract asks for.
    let notice = null;
    if (input.noticeApplies) {
        const required = ffWhole(input.noticeRequired, 'noticeRequired', 0, 365, 'Type the notice the contract asks for, in days.');
        if (!required.ok) return required;
        const given = parseDateInput(input.noticeGiven);
        if (!given.ok) return { ok: false, error: given.error, field: 'noticeGiven' };
        if (given.dayNumber > last.dayNumber) {
            return { ok: false, error: 'The notice date is after the last working day.', field: 'noticeGiven' };
        }
        notice = noticeCharge(basis, gross.minor, required.value, given, last);
    }
    push({
        key: 'notice',
        label: notice && notice.short > 0
            ? `Notice short by ${notice.short} day${notice.short === 1 ? '' : 's'}`
            : 'Notice',
        detail: notice
            ? `${notice.served} served of ${notice.required} required` + (notice.capped ? '; recovery capped at the notice period' : '') + (notice.short === 0 ? ', nothing recovered' : '')
            : 'no notice period applies',
        numerator: notice ? notice.numerator : 0n,
        denominator: notice ? notice.denominator : 1n,
        sign: -1n,
        kind: 'computed',
        capped: notice ? notice.capped : false,
    });

    // 4. Bonus proration, only when the reader says the employer prorates.
    let bonus = null;
    if (input.bonusApplies) {
        const annual = ffMoney(input.bonusAnnual, 'bonusAnnual', 'Annual bonus');
        if (!annual.ok) return annual;
        if (annual.minor < 0n) return { ok: false, error: 'A bonus cannot be negative.', field: 'bonusAnnual' };
        const months = ffWhole(input.bonusMonths, 'bonusMonths', 0, 12, 'Type whole months served, 0 to 12.');
        if (!months.ok) return months;
        bonus = { annual: annual.minor, months: months.value };
        push({
            key: 'bonus',
            label: `Bonus, ${months.value} of 12 months`,
            detail: 'annual bonus / 12 a month',
            numerator: annual.minor * BigInt(months.value),
            denominator: 12n,
            sign: 1n,
            kind: 'computed',
        });
    }

    // 5. Gratuity, only when the reader says five years or more.
    let gratuity = null;
    if (input.gratuityApplies) {
        const years = ffWhole(input.gratuityYears, 'gratuityYears', 0, 60, 'Type whole years of service, 0 to 60.');
        if (!years.ok) return years;
        gratuity = { years: years.value, basicDa: basicMinor };
        const accruedNumerator = basicMinor * 15n * BigInt(years.value);
        const accruedMinor = roundFraction(accruedNumerator, 26n);
        push({
            key: 'gratuity',
            label: `Gratuity accrued, ${years.value} year${years.value === 1 ? '' : 's'}`,
            detail: '15/26 of basic + DA for each year',
            numerator: accruedNumerator,
            denominator: 26n,
            sign: 1n,
            kind: 'computed',
        });
        // Section 4(3) caps what is payable, not what accrues, so above the ceiling the two are
        // different numbers and the reader needs both. A truncated line would look like the tool had
        // decided the reader's length of service; an uncapped one would state an amount the statute
        // does not allow. The excess therefore comes off on its own named line.
        const ceilingMinor = GRATUITY_CEILING_MINOR;
        gratuity.accruedMinor = accruedMinor;
        gratuity.ceilingMinor = ceilingMinor;
        if (accruedMinor > ceilingMinor) {
            push({
                key: 'gratuity-ceiling',
                label: 'Less gratuity above the statutory ceiling',
                detail: `section 4(3) caps what is payable at ${formatMoney(ceilingMinor, currency)}; the excess accrues but is not payable`,
                numerator: accruedMinor - ceilingMinor,
                denominator: 1n,
                sign: -1n,
                kind: 'computed',
            });
        }
    }

    // Typed lines. TDS is never derived: it needs regime, declarations and slabs, and the
    // employer's figure governs.
    const tds = ffMoney(input.tds, 'tds', 'TDS');
    if (!tds.ok) return tds;
    if (tds.minor < 0n) return { ok: false, error: 'TDS cannot be negative.', field: 'tds' };
    if (tds.minor > 0n) {
        push({ key: 'tds', label: 'TDS deducted', detail: 'as deducted or estimated by you', numerator: tds.minor, denominator: 1n, sign: -1n, kind: 'typed' });
    }

    const readList = (items, field, sign, kind) => {
        const out = [];
        const list = Array.isArray(items) ? items : [];
        for (let index = 0; index < list.length; index += 1) {
            const row = list[index] || {};
            const label = String(row.label || '').trim();
            const amountRaw = String(row.amount == null ? '' : row.amount).trim();
            if (label === '' && amountRaw === '') continue;
            if (label === '') return { ok: false, error: `Give ${kind} ${index + 1} a name.`, field: `${field}-${index}` };
            const amount = ffMoney(amountRaw, `${field}-${index}`, label);
            if (!amount.ok) return amount;
            if (amount.minor < 0n) return { ok: false, error: 'Use a positive amount and let the tool subtract it.', field: `${field}-${index}` };
            if (amount.minor === 0n) continue;
            out.push({ label, minor: amount.minor, index });
        }
        return { ok: true, rows: out };
    };

    const recoveries = readList(input.recoveries, 'recovery', -1n, 'recovery');
    if (!recoveries.ok) return recoveries;
    for (const row of recoveries.rows) {
        push({ key: `recovery-${row.index}`, label: row.label, detail: 'recovery', numerator: row.minor, denominator: 1n, sign: -1n, kind: 'typed' });
    }

    const paid = readList(input.paid, 'paid', 1n, 'amount already paid');
    if (!paid.ok) return paid;
    for (const row of paid.rows) {
        push({ key: `paid-${row.index}`, label: row.label, detail: 'already paid', numerator: row.minor, denominator: 1n, sign: 1n, kind: 'typed' });
    }

    let netMinor = 0n;
    let exactNumerator = 0n;
    let exactDenominator = 1n;
    for (const line of lines) {
        const rounded = roundFraction(line.numerator, line.denominator);
        line.rounded = line.sign * rounded;
        line.text = formatMoney(line.rounded, currency);
        line.exactText = formatFraction(line.numerator, line.denominator, 4, currency);
        line.isExact = rounded * line.denominator === line.numerator;
        netMinor += line.rounded;
        const addNum = line.sign * line.numerator;
        exactNumerator = exactNumerator * line.denominator + addNum * exactDenominator;
        exactDenominator = exactDenominator * line.denominator;
    }
    const exactNetMinor = roundFraction(exactNumerator, exactDenominator);
    const drift = netMinor - exactNetMinor;

    return {
        ok: true,
        currency,
        basis,
        basisName: FF_BASIS_INFO[basis].name,
        convention: FF_BASIS_INFO[basis].convention,
        lines,
        netMinor,
        netText: formatMoney(netMinor, currency),
        netIsCredit: netMinor > 0n,
        netIsZero: netMinor === 0n,
        exactNetText: formatFraction(exactNumerator, exactDenominator, 4, currency),
        driftMinor: drift,
        driftText: drift === 0n ? '' : formatMoney(drift < 0n ? -drift : drift, currency),
        lastDay: last,
        lastDayText: formatDate(last.year, last.month, last.day),
        grossMinor: gross.minor,
        grossText: formatMoney(gross.minor, currency),
        salaryText: formatMoney(roundFraction(part.numerator, part.denominator), currency),
        salaryGuard: part.capped,
        notice,
        bonus,
        gratuity,
        tdsMinor: tds.minor,
    };
}

/** The statement as plain text, ready to paste into a message or an email. */
export function ffStatementText(result, options = {}) {
    if (!result.ok) return '';
    const url = options.url || FF_URL;
    const currency = result.currency;
    const width = 46;
    const rows = result.lines.map((line) => ({
        label: line.detail ? `${line.label} (${line.detail})` : line.label,
        amount: line.text,
    }));
    const labelWidth = Math.max(...rows.map((r) => r.label.length), 12);
    const amountWidth = Math.max(...rows.map((r) => r.amount.length), 10);
    const body = rows.map((r) => `${r.label.padEnd(labelWidth)}  ${r.amount.padStart(amountWidth)}`).join('\n');
    const heading = result.netIsZero
        ? 'Net: nothing either way'
        : result.netIsCredit
            ? `Net the employee should receive: ${result.netText}`
            : `Net the employee owes the employer: ${formatMoney(-result.netMinor, currency)}`;
    const direction = result.netIsZero
        ? 'The dues and the deductions come to the same figure.'
        : result.netIsCredit
            ? 'The employer owes this balance to the employee.'
            : 'The deductions are larger than the dues, so this balance is owed back to the employer.';
    const unit = UNITS[currency] ? UNITS[currency].one : 'cent';
    const rounding = result.driftMinor === 0n
        ? `Each line is rounded to the ${unit} and the lines add exactly to the net.`
        : `Each line is rounded to the ${unit} so the columns add; the exact total is ${result.exactNetText}, ${result.driftText} away.`;
    const notes = [];
    if (result.notice && result.notice.short === 0) {
        notes.push(`Notice: ${result.notice.served} days served of ${result.notice.required} required, so no shortfall is charged.`);
    }
    if (result.notice && result.notice.capped) {
        notes.push('The notice recovery is capped at the notice period the contract asks for.');
    }
    if (result.salaryGuard) {
        notes.push('The salary line is guarded at one month for a full month worked. That guard is an input check on the dates entered, not a legal cap.');
    }
    const lines = [
        `Full and final settlement, last working day ${result.lastDayText}`,
        `Monthly gross ${result.grossText}, part months by ${result.basisName.toLowerCase()} (${result.convention})`,
        '',
        body,
        ''.padEnd(width, '-'),
        `${'Net'.padEnd(labelWidth)}  ${result.netText.padStart(amountWidth)}`,
        '',
        heading,
        direction,
        rounding,
        ...notes,
        '',
        `Every figure above is arithmetic on the numbers entered at ${url}`,
    ];
    return lines.join('\n');
}
