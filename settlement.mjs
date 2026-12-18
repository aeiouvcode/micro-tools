// Move-out settlement: the final part month, any notice shortfall, the deposit, deductions and
// credits, turned into one net figure and one statement a tenant can forward.
//
// Day counts are integer civil-date arithmetic only: no Date objects, no timezone. Every line is
// carried as an exact fraction. Each line is rounded half away from zero to the paisa and the net
// is the sum of the displayed lines, because a statement has to add up in front of a landlord; the
// exact total is kept and shown beside it. Shared by index.html and tests/settlement.test.mjs.

export const SCALE = 2;
/** lcm(28, 29, 30, 31): every month length divides it, so actual-days charges stay exact. */
export const BASIS = 377580n;
export const MAX_DECIMALS = 6;

export const METHODS = ['actual', 'thirty', 'annual'];

export const METHOD_INFO = {
    actual: {
        name: 'Actual days',
        convention: 'rent × days ÷ days in that month',
        note: 'Each month is charged by its own length, so a day in March costs less than a day in February.',
    },
    thirty: {
        name: "Banker's 30-day",
        convention: 'rent × days ÷ 30',
        note: 'Every month counts as 30 days, so a 31-day month charges slightly more than the rent for a full month.',
    },
    annual: {
        name: 'Annualized 365',
        convention: 'rent × 12 × days ÷ 365',
        note: 'One daily rate for the whole year: 1/365 of a year per day, whatever the month length.',
    },
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const UNITS = {
    '₹': { one: 'paisa', many: 'paise' },
    '$': { one: 'cent', many: 'cents' },
    '€': { one: 'cent', many: 'cents' },
    '£': { one: 'penny', many: 'pence' },
};

export const TOOL_URL = 'https://aeiouvcode.github.io/micro-tools/move-out-settlement.html';

export function isLeap(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year, month) {
    if (month === 2) return isLeap(year) ? 29 : 28;
    return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** Days since 1970-01-01, by integer arithmetic (Howard Hinnant's days_from_civil). */
export function dayNumber(year, month, day) {
    const y = month <= 2 ? year - 1 : year;
    const era = Math.floor((y >= 0 ? y : y - 399) / 400);
    const yoe = y - era * 400;
    const mp = (month + 9) % 12;
    const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
    const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
    return era * 146097 + doe - 719468;
}

export function parseDateInput(raw) {
    const text = String(raw || '').trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!match) return { ok: false, error: 'Pick a date.' };
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12) return { ok: false, error: 'That month does not exist.' };
    if (day < 1 || day > daysInMonth(year, month)) return { ok: false, error: 'That day does not exist in that month.' };
    if (year < 1900 || year > 2200) return { ok: false, error: 'Use a year between 1900 and 2200.' };
    return { ok: true, year, month, day, dayNumber: dayNumber(year, month, day) };
}

export function parseDecimal(raw) {
    const cleaned = String(raw).replace(/[\s,]/g, '').replace(/^[₹$€£]/, '');
    if (cleaned === '') return { ok: false, error: 'Type an amount.' };
    const match = /^(-?)(\d*)(?:\.(\d*))?$/.exec(cleaned);
    if (!match) return { ok: false, error: 'Use digits only, like 2400 or 2,400.50.' };
    const whole = match[2] || '';
    const fraction = match[3] || '';
    if (whole === '' && fraction === '') return { ok: false, error: 'Type an amount.' };
    if (fraction.length > MAX_DECIMALS) return { ok: false, error: `Use at most ${MAX_DECIMALS} decimals.` };
    const sign = match[1] === '-' ? -1n : 1n;
    return { ok: true, value: { digits: BigInt((whole === '' ? '0' : whole) + fraction) * sign, exp: fraction.length } };
}

export function toMinor(value, scale = SCALE) {
    if (value.exp > scale) return { ok: false, error: `Use at most ${scale} decimals here.` };
    return { ok: true, minor: value.digits * 10n ** BigInt(scale - value.exp) };
}

function group(whole, style) {
    if (style === 'plain') return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const last = whole.slice(-3);
    const rest = whole.slice(0, -3);
    return rest === '' ? last : `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last}`;
}

export function formatMoney(minor, currency, scale = SCALE) {
    const negative = minor < 0n;
    const magnitude = negative ? -minor : minor;
    const divisor = 10n ** BigInt(scale);
    const whole = (magnitude / divisor).toString();
    const fraction = (magnitude % divisor).toString().padStart(scale, '0');
    const grouping = currency === '₹' ? 'indian' : 'plain';
    return `${negative ? '−' : ''}${currency}${group(whole, grouping)}${scale === 0 ? '' : `.${fraction}`}`;
}

/** A fraction of minor units as a decimal string with `places` decimals, truncated for display. */
export function formatFraction(numerator, denominator, places = 4, currency = '₹', scale = SCALE) {
    const negative = numerator < 0n;
    const magnitude = negative ? -numerator : numerator;
    const divisor = denominator * 10n ** BigInt(scale);
    const whole = magnitude / divisor;
    const remainder = magnitude % divisor;
    const fraction = ((remainder * 10n ** BigInt(places)) / divisor).toString().padStart(places, '0');
    return `${negative ? '−' : ''}${group(whole.toString(), currency === '₹' ? 'indian' : 'plain')}.${fraction}`;
}

/** Round half away from zero, once, from an exact numerator/denominator. */
export function roundFraction(numerator, denominator) {
    const negative = numerator < 0n;
    const magnitude = negative ? -numerator : numerator;
    const rounded = (2n * magnitude + denominator) / (2n * denominator);
    return negative ? -rounded : rounded;
}

export function monthLabel(year, month) {
    return `${MONTHS[month - 1]} ${year}`;
}

export function formatDate(year, month, day) {
    return `${day} ${MONTHS[month - 1]} ${year}`;
}

/** One day's rent as an exact fraction of minor units. */
export function dailyRate(method, rentMinor, year, month) {
    if (method === 'actual') return { numerator: rentMinor, denominator: BigInt(daysInMonth(year, month)) };
    if (method === 'thirty') return { numerator: rentMinor, denominator: 30n };
    return { numerator: rentMinor * 12n, denominator: 365n };
}

/**
 * Rent for the first `days` days of a month, by convention, capped at one month's rent.
 * `days` runs from the 1st of the month to the last day of stay.
 */
export function partMonthCharge(method, rentMinor, year, month, days) {
    const length = daysInMonth(year, month);
    const rate = dailyRate(method, rentMinor, year, month);
    let numerator = rate.numerator * BigInt(days);
    let denominator = rate.denominator;
    let capped = false;
    if (numerator > rentMinor * denominator) {
        numerator = rentMinor * denominator;
        capped = true;
    }
    return { numerator, denominator, capped, length, days };
}

/**
 * The amount of rent the unserved notice days carry, capped at one month's rent.
 * Served days count the notice date and the last day of stay.
 */
export function noticeCharge(method, rentMinor, requiredDays, noticeDate, lastDate) {
    const served = lastDate.dayNumber - noticeDate.dayNumber + 1;
    const short = Math.max(0, requiredDays - served);
    if (short === 0) return { served, short: 0, required: requiredDays, numerator: 0n, denominator: 1n, capped: false };
    const rate = dailyRate(method, rentMinor, lastDate.year, lastDate.month);
    let numerator = rate.numerator * BigInt(short);
    let denominator = rate.denominator;
    let capped = false;
    if (numerator > rentMinor * denominator) {
        numerator = rentMinor * denominator;
        capped = true;
    }
    return { served, short, required: requiredDays, numerator, denominator, capped };
}

function moneyInput(raw, field, label) {
    const parsed = parseDecimal(raw);
    if (!parsed.ok) return { ok: false, error: parsed.error, field };
    const minor = toMinor(parsed.value);
    if (!minor.ok) return { ok: false, error: minor.error, field };
    return { ok: true, minor: minor.minor, label };
}

/**
 * Build a settlement.
 *
 * input: {
 *   currency, rent, lastDay, method,
 *   rentPaid,            // what was paid for the month containing lastDay, may be 0
 *   deposit,
 *   deductions: [{label, amount}],   // amounts positive
 *   credits:    [{label, amount}],
 *   hasNotice: boolean, noticeRequired: days, noticeGiven: date
 * }
 */
export function settlement(input) {
    const currency = input.currency || '₹';
    const method = input.method || 'actual';
    if (!METHODS.includes(method)) return { ok: false, error: 'Pick the convention the lease uses.', field: 'method' };

    const rent = moneyInput(input.rent, 'rent', 'Monthly rent');
    if (!rent.ok) return rent;
    if (rent.minor <= 0n) return { ok: false, error: 'Use a rent above zero.', field: 'rent' };

    const last = parseDateInput(input.lastDay);
    if (!last.ok) return { ok: false, error: last.error, field: 'lastDay' };

    const rentPaid = moneyInput(input.rentPaid, 'rentPaid', 'Rent paid for that month');
    if (!rentPaid.ok) return rentPaid;
    if (rentPaid.minor < 0n) return { ok: false, error: 'Rent paid cannot be negative.', field: 'rentPaid' };

    const deposit = moneyInput(input.deposit, 'deposit', 'Deposit');
    if (!deposit.ok) return deposit;
    if (deposit.minor < 0n) return { ok: false, error: 'A deposit cannot be negative.', field: 'deposit' };

    const lines = [];
    const push = (line) => lines.push(line);

    push({
        key: 'deposit',
        label: 'Deposit paid',
        detail: '',
        numerator: deposit.minor,
        denominator: 1n,
        sign: 1n,
    });

    const readList = (items, field, sign, kind) => {
        const out = [];
        const list = Array.isArray(items) ? items : [];
        for (let index = 0; index < list.length; index += 1) {
            const row = list[index] || {};
            const label = String(row.label || '').trim();
            const amountRaw = String(row.amount == null ? '' : row.amount).trim();
            if (label === '' && amountRaw === '') continue;
            if (label === '') return { ok: false, error: `Give ${kind} ${index + 1} a name.`, field: `${field}-${index}` };
            const amount = moneyInput(amountRaw, `${field}-${index}`, label);
            if (!amount.ok) return { ok: false, error: amount.error, field: `${field}-${index}` };
            if (amount.minor < 0n) return { ok: false, error: 'Use a positive amount and let the tool subtract it.', field: `${field}-${index}` };
            if (amount.minor === 0n) continue;
            out.push({ label, minor: amount.minor, index });
        }
        return { ok: true, rows: out };
    };

    const deductions = readList(input.deductions, 'deduction', -1n, 'deduction');
    if (!deductions.ok) return deductions;
    for (const row of deductions.rows) {
        push({ key: `deduction-${row.index}`, label: row.label, detail: 'deduction', numerator: row.minor, denominator: 1n, sign: -1n });
    }

    const part = partMonthCharge(method, rent.minor, last.year, last.month, last.day);
    const partRounded = roundFraction(part.numerator, part.denominator);
    push({
        key: 'partMonth',
        label: `Rent ${formatDate(last.year, last.month, 1)} to ${formatDate(last.year, last.month, last.day)}`,
        detail: `${part.days} of ${part.length} days${part.capped ? ', capped at one month' : ''}`,
        numerator: part.numerator,
        denominator: part.denominator,
        sign: -1n,
    });

    push({
        key: 'rentPaid',
        label: 'Rent already paid for that month',
        detail: rentPaid.minor > 0n ? '' : 'nothing paid for it',
        numerator: rentPaid.minor,
        denominator: 1n,
        sign: 1n,
    });

    let notice = null;
    if (input.hasNotice) {
        const required = Number(input.noticeRequired);
        if (!Number.isFinite(required) || required < 0 || required > 365) {
            return { ok: false, error: 'Type the notice the agreement asks for, in days.', field: 'noticeRequired' };
        }
        const given = parseDateInput(input.noticeGiven);
        if (!given.ok) return { ok: false, error: given.error, field: 'noticeGiven' };
        if (given.dayNumber > last.dayNumber) {
            return { ok: false, error: 'The notice date is after the last day of stay.', field: 'noticeGiven' };
        }
        notice = noticeCharge(method, rent.minor, Math.round(required), given, last);
        if (notice.short > 0) {
            push({
                key: 'notice',
                label: `Notice short by ${notice.short} day${notice.short === 1 ? '' : 's'}`,
                detail: `${notice.served} served of ${Math.round(required)} required${notice.capped ? ', capped at one month' : ''}`,
                numerator: notice.numerator,
                denominator: notice.denominator,
                sign: -1n,
            });
        }
    }

    const credits = readList(input.credits, 'credit', 1n, 'credit');
    if (!credits.ok) return credits;
    for (const row of credits.rows) {
        push({ key: `credit-${row.index}`, label: row.label, detail: 'credit', numerator: row.minor, denominator: 1n, sign: 1n });
    }

    // Each line rounded once, then the net is the sum of what the reader sees. The exact net is
    // kept so the page can say how far the two are apart when they are.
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
        // exact sum: exactNumerator/exactDenominator += sign * numerator/denominator
        const addNum = line.sign * line.numerator;
        exactNumerator = exactNumerator * line.denominator + addNum * exactDenominator;
        exactDenominator = exactDenominator * line.denominator;
    }
    const exactNetMinor = roundFraction(exactNumerator, exactDenominator);
    const drift = netMinor - exactNetMinor;

    return {
        ok: true,
        currency,
        method,
        methodName: METHOD_INFO[method].name,
        convention: METHOD_INFO[method].convention,
        lines,
        netMinor,
        netText: formatMoney(netMinor, currency),
        netIsCredit: netMinor > 0n,
        exactNetText: formatFraction(exactNumerator, exactDenominator, 4, currency),
        driftMinor: drift,
        driftText: drift === 0n ? '' : formatMoney(drift < 0n ? -drift : drift, currency),
        lastDay: last,
        lastDayText: formatDate(last.year, last.month, last.day),
        partMonthText: formatMoney(partRounded, currency),
        part,
        notice,
        rentMinor: rent.minor,
        rentText: formatMoney(rent.minor, currency),
        rentPaidMinor: rentPaid.minor,
        depositMinor: deposit.minor,
    };
}

/** The statement as plain text, ready to paste into a message. */
export function statementText(result, options = {}) {
    if (!result.ok) return '';
    const url = options.url || TOOL_URL;
    const currency = result.currency;
    const width = 46;
    const rows = result.lines.map((line) => {
        // Every line's basis goes into the statement, not only the part month's. The letter repeats these
        // lines, and a letter that carries a basis the statement below it does not is the two artefacts
        // disagreeing about what the evidence is. The generic class word on a deduction or a credit row is
        // left out because the row's own label already says it.
        const detail = line.detail && !['deduction', 'credit'].includes(line.detail);
        const label = detail ? `${line.label} (${line.detail})` : line.label;
        return { label, amount: line.text };
    });
    const labelWidth = Math.max(...rows.map((r) => r.label.length), 12);
    const amountWidth = Math.max(...rows.map((r) => r.amount.length), 10);
    const body = rows.map((r) => `${r.label.padEnd(labelWidth)}  ${r.amount.padStart(amountWidth)}`).join('\n');
    const heading = result.netIsCredit
        ? `Net the tenant should receive: ${result.netText}`
        : `Net the tenant still owes: ${formatMoney(-result.netMinor, currency)}`;
    const direction = result.netIsCredit
        ? 'The deposit covers everything listed, and the balance is due back to the tenant.'
        : 'The deposit does not cover everything listed, so the balance is due from the tenant.';
    const rounding = result.driftMinor === 0n
        ? 'Each line is rounded to the ' + (UNITS[currency] ? UNITS[currency].one : 'cent') + ' and the lines add exactly to the net.'
        : `Each line is rounded to the ${UNITS[currency] ? UNITS[currency].one : 'cent'} so the columns add; the exact total is ${result.exactNetText}, ${result.driftText} away.`;
    const noticeLine = result.notice && result.notice.short === 0
        ? `Notice: ${result.notice.served} days served of ${result.notice.required} required, so no notice charge is added.`
        : '';
    const lines = [
        `Move-out settlement, last day of stay ${result.lastDayText}`,
        `Rent ${result.rentText} a month, ${result.methodName.toLowerCase()} (${result.convention})`,
        '',
        body,
        ''.padEnd(width, '-'),
        `${'Net'.padEnd(labelWidth)}  ${result.netText.padStart(amountWidth)}`,
        '',
        heading,
        direction,
        rounding,
        ...(noticeLine ? [noticeLine] : []),
        '',
        `Every figure above is arithmetic on the numbers entered at ${url}`,
    ];
    const claim = options.claim ? claimStatementText(options.claim, options) : '';
    return lines.join('\n') + claim;
}

/**
 * The letter the tenant sends. The statement is the evidence; this is the thing that gets pasted into a
 * chat app, and the landlord has never seen the page, so every figure is written out in the text. IT CARRIES NO URL,
 * deliberately: the letter is the tenant's own correspondence with their landlord about their own bill, and a tool's
 * address inside it hands the other party a reason to treat it as a generated template. The statement is the tenant's
 * own record of what they were charged, so the provenance line lives there and only there. The numbers are the
 * statement's own: both read result.lines and result.netText, so the two cannot disagree without this function being
 * wrong.
 */
export function settlementMessage(result) {
    if (!result || !result.ok) return '';
    const currency = result.currency;
    const out = [];
    out.push(`Subject: the settlement for my move-out on ${result.lastDayText}`);
    out.push('');
    out.push('Hello,');
    out.push('');
    out.push(`I am writing about the settlement on my move-out, with ${result.lastDayText} as my last day of stay. The rent was ${result.rentText} a month, charged on the ${result.methodName.toLowerCase()} basis (${result.convention}). I have worked the figures out myself and would like to check them against yours.`);
    out.push('');
    out.push('The figures I have are:');
    for (const line of result.lines) {
        out.push(`- ${line.label}${line.detail ? ` (${line.detail})` : ''}: ${line.text}`);
    }
    out.push('');
    if (result.netIsCredit) {
        out.push(`That leaves ${result.netText} due back to me.`);
    } else if (result.netMinor === 0n) {
        out.push('That leaves nothing due either way.');
    } else {
        out.push(`That leaves ${formatMoney(-result.netMinor, currency)} due from me.`);
    }
    out.push('');
    out.push('Could you confirm whether this agrees with your calculation, and if a line differs, tell me which line and on what basis?');
    out.push('');
    // The letter asks the recipient to check the arithmetic, so it gives them the arithmetic: one sentence, not a bare
    // URL after the signature, which would read as a footer. Decided 18 December - see
    // ledger-runs/DECISION-2026-12-18-letter-reference.md. THIS FILE IS THE SOURCE: move-out-settlement.html is generated
    // from it by tests/build.mjs, so editing the page alone is discarded the next time anything rebuilds - which is exactly
    // what happened to the first attempt at this edit.
    out.push(`The working is at ${TOOL_URL} if you want to check any line.`);
    out.push('');
    out.push('Thank you,');
    return out.join('\n');
}

/**
 * What the page may say about the reader's rent law, and nothing more.
 *
 * TWO RULES DECIDE EVERY ENTRY, and both come from ledger-runs/RESEARCH-move-out-jurisdiction-2026-12-18.md:
 *
 * 1. A row may CITE a provision only when that provision was read in a primary copy with clean text - India Code's own
 *    document for the Act. A copy whose OCR mangles the clause ("tw'o rnonth$") is a lead, not a source, however official
 *    the domain it sits on, so Assam and Lakshadweep are absent from this table until a clean copy is read.
 * 2. A state whose Act does not address security deposits is SILENT. The page says so, and cites only what that Act does
 *    give the reader - never a cap, and never another state's section borrowed across a border.
 *
 * The letter stays law-free on purpose (see settlementMessage): this line sits on the page, where a statement about the
 * law can carry its section, its Act and the date it was checked.
 */
export const JURISDICTIONS = {
  none: {
    line: 'This page does not carry your state\'s rent law, so it claims nothing from a statute.',
    cite: '',
  },
  uttarakhand: {
    line: 'Uttarakhand Tenancy Act, 2021: deposit capped at two months\' rent (s.11(1)(a)); refunded when you hand over possession, less what you owe (s.11(2)).',
    cite: 'Act read 18 Dec 2026.',
  },
  arunachal: {
    line: 'Arunachal Pradesh Tenancy Act, 2022: deposit capped at two months\' rent (s.11(1)(a)); refunded when you hand over possession, less what you owe (s.11(2)).',
    cite: 'Act read 18 Dec 2026.',
  },
  delhi: {
    line: 'Delhi Rent Control Act, 1958: no security-deposit provision, so nothing here is claimed from a statute.',
    cite: 'Act read 18 Dec 2026.',
  },
  karnataka: {
    line: 'Karnataka Rent Act, 1999: no security-deposit provision, but s.16(2) gives you a written receipt for every payment.',
    cite: 'Act read 18 Dec 2026. Not a cap.',
  },
};

/** The page line for one state, or the not-listed line for anything unrecognised. */
export function jurisdictionLine(key) {
    const row = JURISDICTIONS[key] || JURISDICTIONS.none;
    return { line: row.line, cite: row.cite };
}

/** One rupee, the same tolerance the deposit pages use, in paise. */
export const CLAIM_TOLERANCE_PAISE = 100n;

function gap(a, b) {
    const d = a - b;
    return d < 0n ? -d : d;
}

/**
 * Compare the amount actually returned with the net each convention produces.
 *
 * input is a settlement input. options: { returned, returnedOn }.
 *
 * The point of trying every convention is that a difference between two figures is evidence about
 * a convention before it is evidence about a person: a part month counted over thirty days is not a
 * landlord taking money. Where two conventions give the same answer, the page names neither, because
 * the arithmetic cannot tell them apart.
 */
export function claimComparison(input, options = {}) {
    const stated = settlement(input);
    if (!stated.ok) return stated;
    const currency = stated.currency;

    const raw = String(options.returned == null ? '' : options.returned).trim();
    if (raw === '') return { ok: false, error: 'Type the amount you were actually paid back.', field: 'returned' };
    const returned = moneyInput(raw, 'returned', 'Amount paid back');
    if (!returned.ok) return returned;
    if (returned.minor < 0n) return { ok: false, error: 'Use a positive amount and let the page work out the direction.', field: 'returned' };

    let returnedOn = null;
    const onRaw = String(options.returnedOn == null ? '' : options.returnedOn).trim();
    if (onRaw !== '') {
        const on = parseDateInput(onRaw);
        if (!on.ok) return { ok: false, error: on.error, field: 'returnedOn' };
        if (on.dayNumber < stated.lastDay.dayNumber) return { ok: false, error: 'That date is before the last day of stay.', field: 'returnedOn' };
        returnedOn = on;
    }

    const tried = METHODS.map((method) => {
        const r = method === stated.method ? stated : settlement({ ...input, method });
        return {
            method,
            name: METHOD_INFO[method].name,
            convention: METHOD_INFO[method].convention,
            netMinor: r.netMinor,
            netText: r.netText,
            isStated: method === stated.method,
        };
    });

    const matching = tried.filter((t) => gap(t.netMinor, returned.minor) <= CLAIM_TOLERANCE_PAISE);
    const statedMatch = matching.some((t) => t.isStated);
    const others = matching.filter((t) => !t.isStated);
    // Two conventions can give the same figure: a thirty-day month is one day off from every month
    // of thirty days, and the annual basis coincides when the part month is 365/12 days rounded. So
    // the page says "more than one" instead of naming whichever happens to come first.
    const ambiguous = others.length > 1;
    const differenceMinor = returned.minor - stated.netMinor;
    const direction = differenceMinor > 0n ? 'above' : differenceMinor < 0n ? 'below' : 'equal';

    return {
        ok: true,
        currency,
        stated,
        returnedMinor: returned.minor,
        returnedText: formatMoney(returned.minor, currency),
        returnedOn,
        returnedOnText: returnedOn ? formatDate(returnedOn.year, returnedOn.month, returnedOn.day) : '',
        tried,
        matching,
        statedMatch,
        others,
        ambiguous,
        differenceMinor,
        differenceText: formatMoney(gap(returned.minor, stated.netMinor), currency),
        direction,
        isMatch: statedMatch,
        anyMatch: matching.length > 0,
    };
}

/** The words the claim block adds to the statement. No forbidden term, same wording at every size. */
export function claimStatementText(claim, options = {}) {
    if (!claim || !claim.ok) return '';
    const lines = ['', `Amount paid back: ${claim.returnedText}`];
    if (claim.returnedOnText) lines.push(`Date it arrived: ${claim.returnedOnText}`);
    // The sentence says "the stated convention", so the list has to say which one that is: a reader
    // holding three figures and a clause with no name in it cannot answer "compared to what".
    lines.push(`Conventions tried: ${claim.tried.map((t) => `${t.name} ${t.netText}${t.isStated ? ' (the stated convention)' : ''}`).join('; ')}`);
    lines.push(claimVerdictText(claim));
    lines.push(CLAIM_MEANING);
    if (options.today) lines.push(`Produced on: ${options.today}`);
    return '\n' + lines.join('\n');
}

// The sentence and the boundary read the same constant, so changing one cannot leave the other
// saying something that is no longer true.
export const TOLERANCE_WORDS = `within ${formatMoney(CLAIM_TOLERANCE_PAISE, '\u20b9')}`;

export const CLAIM_MEANING = 'A difference means the two figures were counted under different conventions, or that something not listed above was counted. Ask which convention and which days produced the figure.';

export function claimVerdictText(claim) {
    if (!claim || !claim.ok) return '';
    const names = (list) => list.map((t) => t.name).join(' and ');
    if (claim.statedMatch) {
        const also = claim.others.length === 0
            ? `The amount paid back matches the stated convention on these terms, ${TOLERANCE_WORDS}.`
            : `The amount paid back matches the stated convention on these terms, ${TOLERANCE_WORDS}, and it also matches ${names(claim.others)}, which gives the same figure for this part month.`;
        return also;
    }
    if (claim.ambiguous) {
        return `The amount paid back is consistent with more than one basis on these terms: ${names(claim.others)}. The stated convention gives a figure ${claim.differenceText} ${claim.direction === 'above' ? 'below' : 'above'} the amount paid back.`;
    }
    if (claim.others.length === 1) {
        return `The amount paid back matches ${claim.others[0].name} on these terms. The stated convention gives a figure ${claim.differenceText} ${claim.direction === 'above' ? 'below' : 'above'} the amount paid back.`;
    }
    return `The amount paid back is ${claim.differenceText} ${claim.direction} the figure the stated convention gives.`;
}
