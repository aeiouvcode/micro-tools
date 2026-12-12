// Payslip deduction check: recompute the PF and ESI lines on the rates, ceilings and rounding rules the
// reader types from their own payslip, compare each against what the payslip printed, and print a
// statement that carries its own basis.
//
// The page ships no statutory rate table. Rates, ceilings and the EPS cap change by notification, and a
// page carrying last year's numbers would be confidently wrong in the one place the reader cannot check
// it. The statement therefore prints every figure it was given beside the arithmetic it drives, and a
// MATCH means agreement with those figures, never a claim that they are the ones in force.
//
// Every figure is exact: money in paise, rates in hundredths of a percent, both BigInt.

export const MAX_OTHERS = 8;

// The PF wage ceiling moved to 25,000 a month with effect from 17 September 2026, by S.O. 5109(E) of that
// date, in supersession of S.O. 2702(E) dated 29 May 2026, made under clause (89) of section 2 of the Code on
// Social Security, 2020 for the purposes of Chapter III. tests/rates-drift.mjs checks this constant against
// rates.json, so the page and the rate file cannot drift apart on the figure or the date.
export const CEILING_CHANGE = {
    amountPaise: 2500000n,
    previousPaise: 1500000n,
    year: 2026,
    month: 9,
    day: 17,
    instrument: 'S.O. 5109(E) dated 17 September 2026',
};

export const VERDICTS = {
    match: 'MATCH',
    rounding: 'MATCH, ON THE OTHER ROUNDING RULE',
    differs: 'DIFFERS',
    cannot: 'UNVERIFIED',
    // A difference the ceiling explains is a question for payroll, not a finding against the payslip. The page's
    // own introduction promises that payslip is named as that rather than reported as incorrect, and a badge
    // reading DIFFERS over a paragraph saying so is the qualification failing to reach the line read first.
    ceiling: 'ASK PAYROLL ABOUT THE CEILING',
    // A figure the reader typed that could not be checked is not agreement. A badge reading MATCH over an
    // unchecked figure is the same defect as a stale verdict: the headline says more than the arithmetic does.
    partial: 'MATCH, WITH A FIGURE NOT CHECKED',
};

export const ROUNDINGS = {
    nearest: 'rounded to the nearest rupee',
    up: 'rounded up to the next rupee',
    none: 'left exact to the paisa',
};

export const ROUNDING_CHOICE = {
    nearest: 'Nearest rupee',
    up: 'Up to the next rupee',
    none: 'Exact, no rounding',
};

export const BASIS_NOTE =
    'This statement is arithmetic on the rates, ceilings and rounding rules printed above, which are the ones entered from the payslip or the notification it cites. It is not a statement that those figures are the ones in force.';

export const CONVENTION_NOTE =
    'A difference can come from a convention this page cannot see: a wage base that includes an allowance not treated as basic, arrears or a mid-year change of rate, a ceiling applied to a different wage, an employer line printed in the employee column, or a rounding rule other than the one entered. The page states arithmetic on the figures it was given.';

export const ERRORS = {
    badMonth: 'Pick the month the payslip covers.',
    badBase: 'Type the wage base the PF is worked on: basic plus DA, not gross.',
    badGross: 'Type the gross wages, which the net pay is checked against.',
    badPrinted: 'Type at least one figure the payslip printed, or there is nothing to check.',
    badPfRate: 'The PF rate does not read as a number.',
    badPfCeiling: 'The PF wage ceiling does not read as a number.',
    badEpsRate: 'The EPS rate does not read as a number.',
    badEpsCap: 'The EPS cap does not read as a number.',
    badEsiRate: 'The ESI rate does not read as a number.',
    badEsiCeiling: 'The ESI wage ceiling does not read as a number.',
    badEsiWages: 'The ESI wages do not read as a number.',
    badEmpPfRate: 'The employer PF rate does not read as a number.',
    badEdliRate: 'The EDLI rate does not read as a number.',
    badAdminRate: 'The PF admin rate does not read as a number.',
    badEmpEsiRate: 'The employer ESI rate does not read as a number.',
    badOther: 'An other deduction needs a name and an amount.',
    badOtherAmount: 'An other deduction does not read as an amount.',
    noPfRate: 'Type the PF rate your payslip uses.',
};

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function daysInMonth(year, month) {
    if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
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

/** Reads "5" or "8.33" percent as hundredths of a percent: 500, 833. */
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

export function divCeil(num, den) {
    if (den === 0n) return 0n;
    const q = num / den;
    return num % den === 0n ? q : q + 1n;
}

export function formatMoney(paise, currency = '₹') {
    const neg = paise < 0n;
    const abs = neg ? -paise : paise;
    const whole = (abs / 100n).toString();
    const frac = (abs % 100n).toString().padStart(2, '0');
    let grouped;
    if (whole.length <= 3) grouped = whole;
    else {
        const last3 = whole.slice(-3);
        let rest = whole.slice(0, -3);
        const parts = [];
        while (rest.length > 2) {
            parts.unshift(rest.slice(-2));
            rest = rest.slice(0, -2);
        }
        if (rest) parts.unshift(rest);
        grouped = parts.join(',') + ',' + last3;
    }
    return `${neg ? '-' : ''}${currency}${grouped}.${frac}`;
}

export function formatPercent(hundredths) {
    return `${(Number(hundredths) / 100).toFixed(2)}%`;
}

/**
 * A rate applied to a base, with the rounding rule named. `base` and `rate` are both BigInt: paise and
 * hundredths of a percent. The exact product is base * rate / 10000 paise; the rule decides whether that
 * lands on the paisa or on a rupee.
 */
export function applyRate(base, rate, rule) {
    const numerator = base * rate; // paise * hundredths of a percent
    if (rule === 'none') return divRound(numerator, 10000n);
    const rupees = rule === 'up' ? divCeil(numerator, 1000000n) : divRound(numerator, 1000000n);
    return rupees * 100n;
}

/** The same line under the other rupee rule, so a difference caused by rounding can be named as such. */
export function alternate(base, rate, rule) {
    if (rule === 'nearest') return applyRate(base, rate, 'up');
    if (rule === 'up') return applyRate(base, rate, 'nearest');
    return null;
}

/**
 * Where the employer's twelve per cent goes, as figures rather than as a paragraph: the pension share taken
 * out of the employer's contribution, the balance that reaches the provident fund, and the two totals a
 * reader can compare with their passbook. This is the arithmetic behind the question the Livemint explainer
 * asked, so it is a function: the worked example on the page is rendered from it at build time, on the rates
 * in rates.json, and a test recomputes it. A paragraph with the numbers typed into it would drift from both.
 */
export function epsSplit(input) {
    const i = input || {};
    const wages = i.wages;
    const ceiling = i.ceiling == null ? null : i.ceiling;
    const rounding = ['nearest', 'up', 'none'].includes(i.rounding) ? i.rounding : 'nearest';
    const pfWages = ceiling != null && wages > ceiling ? ceiling : wages;
    const yourShare = applyRate(pfWages, i.employeeRate, rounding);
    const employerShare = applyRate(pfWages, i.employerRate, rounding);
    const epsRaw = applyRate(pfWages, i.epsRate, rounding);
    const eps = i.epsCap != null && epsRaw > i.epsCap ? i.epsCap : epsRaw;
    // The product before the rounding rule touches it, exact to the paisa, so the example can say what the
    // rate gives and then what the rupee rule does to it instead of printing the rounded figure twice.
    const epsExact = divRound(pfWages * i.epsRate, 10000n);
    const employerEpf = employerShare - eps;
    // What the same rate gives on the wages actually paid with no ceiling: the figure a payslip shows when the
    // ceiling has not been applied, which is the error this example exists to make visible.
    const uncappedYourShare = ceiling != null && wages > ceiling ? applyRate(wages, i.employeeRate, rounding) : null;
    return {
        wages, ceiling, pfWages, rounding,
        yourShare, employerShare, eps, epsRaw, epsExact, capped: epsRaw > eps, employerEpf,
        toEpfAccount: yourShare + employerEpf, uncappedYourShare,
    };
}

function line(label, kind, base, rate, rule, amount, extra) {
    return { label, kind, base, rate, rule, amount, ...(extra || {}) };
}

function describeLine(l, currency) {
    const rule = l.rule ? `, ${ROUNDINGS[l.rule]}` : '';
    const cap = l.cappedAt != null
        ? (l.capKind === 'ceiling' ? ` limited to the ${formatMoney(l.cappedAt, currency)} ceiling` : `, capped at ${formatMoney(l.cappedAt, currency)}`)
        : '';
    return `${formatPercent(l.rate)} of ${formatMoney(l.base, currency)}${cap}${rule}`;
}

/**
 * The sentence for the payslip's own three figures, which involve no rate at all. Null when the payslip did
 * not print both a total deducted and a net pay, because then there is nothing to add up.
 */
function describeOwnArithmetic(own, c) {
    if (!own) return null;
    if (own.agrees === true) {
        return `The payslip's own figures agree with each other: the net pay of ${formatMoney(own.net, c)} plus the total deducted of ${formatMoney(own.total, c)} is the ${formatMoney(own.gross, c)} gross.`;
    }
    if (own.agrees === false) {
        const diff = own.gross - own.sum;
        const magnitude = diff < 0n ? -diff : diff;
        const dir = diff > 0n ? 'below' : 'above';
        return `The payslip's own figures do not agree with each other: the net pay of ${formatMoney(own.net, c)} plus the total deducted of ${formatMoney(own.total, c)} is ${formatMoney(own.sum, c)}, which is ${formatMoney(magnitude, c)} ${dir} the ${formatMoney(own.gross, c)} gross. That disagreement is between the payslip's own figures, before any rate on this page is applied.`;
    }
    // Said once, here, and the reason lives in the unchecked line: the implied gross is the net pay plus the
    // deductions, so it cannot check the net pay, and saying that twice reads as padding rather than as care.
    return `The payslip's own figures imply a gross of ${formatMoney(own.sum, c)}: its net pay plus the total deducted.`;
}

/**
 * The whole check. Returns {errors:[...]} with no figures at all, or a result whose lines, totals and
 * verdict are all displayed figures.
 */
export function checkPayslip(input) {
    const errors = [];
    const info = monthInfo(input && input.month);
    if (!info) errors.push(ERRORS.badMonth);
    const currency = input && input.currency ? String(input.currency) : '₹';

    const base = parseMoney(input && input.base);
    if (base == null || base <= 0n) errors.push(ERRORS.badBase);

    const gross = String((input && input.gross) || '').trim() === '' ? null : parseMoney(input.gross);
    if (String((input && input.gross) || '').trim() !== '' && gross == null) errors.push(ERRORS.badGross);

    const pfRate = parsePercent(input && input.pfRate);
    if (pfRate == null || pfRate <= 0n) errors.push(ERRORS.noPfRate);
    const pfCeiling = String((input && input.pfCeiling) || '').trim() === '' ? null : parseMoney(input.pfCeiling);
    if (String((input && input.pfCeiling) || '').trim() !== '' && pfCeiling == null) errors.push(ERRORS.badPfCeiling);
    const pfRounding = ['nearest', 'up', 'none'].includes(input && input.pfRounding) ? input.pfRounding : 'nearest';

    // A blank rate is not a zero rate. The reader may have the printed figure without the rate that produced it,
    // and a page that reads blank as 0 per cent computes a figure nobody claimed and then calls the payslip wrong
    // against it. Blank means absent: the line is not computed, and a printed figure that needed it is unchecked.
    const optionalRate = (raw) => {
        const text = String(raw == null ? '' : raw).trim();
        if (text === '') return { present: false, value: null };
        return { present: true, value: parsePercent(text) };
    };
    const epsIn = optionalRate(input && input.epsRate);
    const epsRate = epsIn.value;
    if (epsIn.present && epsRate == null) errors.push(ERRORS.badEpsRate);
    const epsCap = String((input && input.epsCap) || '').trim() === '' ? null : parseMoney(input.epsCap);
    if (String((input && input.epsCap) || '').trim() !== '' && epsCap == null) errors.push(ERRORS.badEpsCap);

    const esiWages = String((input && input.esiWages) || '').trim() === '' ? 0n : parseMoney(input.esiWages);
    if (esiWages == null) errors.push(ERRORS.badEsiWages);
    const esiRateIn = optionalRate(input && input.esiRate);
    const esiRate = esiRateIn.value;
    if (esiRateIn.present && esiRate == null) errors.push(ERRORS.badEsiRate);
    const esiCeiling = String((input && input.esiCeiling) || '').trim() === '' ? null : parseMoney(input.esiCeiling);
    if (String((input && input.esiCeiling) || '').trim() !== '' && esiCeiling == null) errors.push(ERRORS.badEsiCeiling);
    const esiRounding = ['nearest', 'up', 'none'].includes(input && input.esiRounding) ? input.esiRounding : 'up';

    const empPfIn = optionalRate(input && input.empPfRate);
    const empPfRate = empPfIn.value;
    if (empPfIn.present && empPfRate == null) errors.push(ERRORS.badEmpPfRate);
    const edliIn = optionalRate(input && input.edliRate);
    const edliRate = edliIn.value;
    if (edliIn.present && edliRate == null) errors.push(ERRORS.badEdliRate);
    const adminIn = optionalRate(input && input.adminRate);
    const adminRate = adminIn.value;
    if (adminIn.present && adminRate == null) errors.push(ERRORS.badAdminRate);
    const empEsiIn = optionalRate(input && input.empEsiRate);
    const empEsiRate = empEsiIn.value;
    if (empEsiIn.present && empEsiRate == null) errors.push(ERRORS.badEmpEsiRate);

    const othersIn = (input && Array.isArray(input.others) ? input.others : []).slice(0, MAX_OTHERS);
    const others = [];
    for (const o of othersIn) {
        const name = String((o && o.name) || '').trim();
        const amount = parseMoney(o && o.amount);
        if (!name) { errors.push(ERRORS.badOther); continue; }
        if (amount == null) { errors.push(ERRORS.badOtherAmount); continue; }
        others.push({ name, amount });
    }

    const printedIn = (input && input.printed) || {};
    const readPrinted = (v) => (String(v == null ? '' : v).trim() === '' ? null : parseMoney(v));
    const printed = {
        pf: readPrinted(printedIn.pf),
        esi: readPrinted(printedIn.esi),
        empPf: readPrinted(printedIn.empPf),
        total: readPrinted(printedIn.total),
        net: readPrinted(printedIn.net),
    };
    for (const key of ['pf', 'esi', 'empPf', 'total', 'net']) {
        const raw = String(printedIn[key] == null ? '' : printedIn[key]).trim();
        if (raw !== '' && printed[key] == null) errors.push(ERRORS.badPrinted);
    }
    if (Object.values(printed).every((v) => v == null)) errors.push(ERRORS.badPrinted);

    if (errors.length) return { errors: [...new Set(errors)] };

    // PF works on basic + DA up to the ceiling the payslip uses; above it the contribution stops rising.
    const pfBase = pfCeiling != null && base > pfCeiling ? pfCeiling : base;
    const pfEmployee = applyRate(pfBase, pfRate, pfRounding);
    const pfEmployeeAlt = alternate(pfBase, pfRate, pfRounding);
    // A rate that was not entered produces no figure at all rather than a figure of zero: the difference between
    // "nobody told me the rate" and "the rate is nothing" is the difference between an unchecked figure and an
    // accusation.
    const pfEmployer = empPfIn.present ? applyRate(pfBase, empPfRate, pfRounding) : null;
    const pfEmployerAlt = empPfIn.present ? alternate(pfBase, empPfRate, pfRounding) : null;
    const edli = edliIn.present ? applyRate(pfBase, edliRate, pfRounding) : null;
    const admin = adminIn.present ? applyRate(pfBase, adminRate, pfRounding) : null;

    // The EPS share comes out of the employer's contribution, and its cap binds at the ceiling, so the
    // split is not the same fraction of the contribution at every wage.
    const epsRaw = epsIn.present ? applyRate(pfBase, epsRate, pfRounding) : null;
    const eps = epsRaw == null ? null : (epsCap != null && epsRaw > epsCap ? epsCap : epsRaw);
    const epsCapped = epsRaw != null && epsCap != null && epsRaw > epsCap;

    const esiEligible = esiCeiling == null ? esiWages > 0n : esiWages > 0n && esiWages <= esiCeiling;
    const esiEmployee = !esiEligible ? 0n : (esiRateIn.present ? applyRate(esiWages, esiRate, esiRounding) : null);
    const esiEmployeeAlt = esiEmployee == null || !esiEligible ? null : alternate(esiWages, esiRate, esiRounding);
    const esiEmployer = !esiEligible ? 0n : (empEsiIn.present ? applyRate(esiWages, empEsiRate, esiRounding) : null);

    const othersSum = others.reduce((s, o) => s + o.amount, 0n);
    const employeeTotal = pfEmployee + (esiEmployee || 0n) + othersSum;
    const employerTotal = (pfEmployer || 0n) + (edli || 0n) + (admin || 0n) + (esiEmployer || 0n);
    const netPay = gross == null ? null : gross - employeeTotal;

    const lines = [];
    lines.push(line('PF, your share', 'employee', base, pfRate, pfRounding, pfEmployee, {
        cappedAt: pfCeiling != null && base > pfCeiling ? pfCeiling : null,
        capKind: 'ceiling',
        alt: pfEmployeeAlt,
        printed: printed.pf,
        note: pfCeiling != null && base > pfCeiling ? `the ceiling of ${formatMoney(pfCeiling, currency)} applied, not the ${formatMoney(base, currency)} base` : null,
    }));
    if (esiWages > 0n && esiEmployee == null && printed.esi != null) {
        lines.push(line('ESI, your share', 'employee', null, null, null, null, { printed: printed.esi, notChecked: 'the ESI rate is not entered, so this figure cannot be recomputed' }));
    }
    if (esiWages > 0n && esiEmployee != null) {
        lines.push(line('ESI, your share', 'employee', esiWages, esiRate, esiRounding, esiEmployee, {
            alt: esiEmployeeAlt,
            printed: printed.esi,
            note: esiEligible ? null : `ESI does not apply above the wage ceiling of ${formatMoney(esiCeiling, currency)}`,
        }));
    }
    for (const o of others) {
        lines.push(line(o.name, 'employee', null, null, null, o.amount, { printed: null, other: true }));
    }
    // A line whose rate was not entered keeps its position in the table rather than being dropped and listed as a
    // footnote after the total: the employer lines below it are derived from it, so the reader has to meet it in
    // the order the arithmetic runs.
    if (pfEmployer != null) lines.push(line('PF, employer share', 'employer', pfBase, empPfRate, pfRounding, pfEmployer, { printed: printed.empPf, alt: pfEmployerAlt }));
    else if (printed.empPf != null) lines.push(line('PF, employer share', 'employer', null, null, null, null, { printed: printed.empPf, notChecked: 'the employer PF rate is not entered, so this figure cannot be recomputed' }));
    if (eps != null) lines.push(line('EPS out of the employer share', 'employer', pfBase, epsRate, pfRounding, eps, {
        cappedAt: epsCapped ? epsCap : null,
        capKind: 'cap',
        note: epsCapped ? `the cap of ${formatMoney(epsCap, currency)} applied, so the split stops being proportional here` : null,
    }));
    if (edli != null) lines.push(line('EDLI', 'employer', pfBase, edliRate, pfRounding, edli, {}));
    if (admin != null) lines.push(line('PF admin charges', 'employer', pfBase, adminRate, pfRounding, admin, {}));
    if (esiWages > 0n && esiEmployer != null) lines.push(line('ESI, employer share', 'employer', esiWages, empEsiRate, esiRounding, esiEmployer, {}));

    // Each printed figure is compared on its own, and a figure that equals the other rounding rule's
    // result is named as a rounding difference rather than as a difference.
    const compares = [];
    const pushCompare = (label, computed, alt, printedValue, extra) => {
        if (printedValue == null) return;
        // A printed figure with nothing computed to compare it against is not a difference: it is a figure the
        // page could not check, and the unchecked list says why. Subtracting from a null here is how this page
        // threw part way through a repaint and left the previous verdict standing.
        if (computed == null) return;
        let status;
        if (computed === printedValue) status = 'match';
        else if (alt != null && alt === printedValue) status = 'rounding';
        else status = 'differs';
        const diff = printedValue - computed;
        compares.push({ label, computed, printed: printedValue, status, diff, magnitude: diff < 0n ? -diff : diff, ...(extra || {}) });
    };
    pushCompare('PF, your share', pfEmployee, pfEmployeeAlt, printed.pf, { base: pfBase, rule: pfRounding });
    if (esiWages > 0n && esiEmployee != null) pushCompare('ESI, your share', esiEmployee, esiEmployeeAlt, printed.esi, { base: esiWages, rule: esiRounding });
    pushCompare('PF, employer share', pfEmployer, pfEmployerAlt, printed.empPf, { base: pfBase, rule: pfRounding });
    pushCompare('Total deductions from your pay', employeeTotal, null, printed.total);
    pushCompare('Net pay', netPay, null, printed.net);

    // A payslip that prints the employer's share in the employee's column is a real and common error, and
    // it is named as that rather than left as a bare difference.
    const looksLikeEmployerShare = printed.pf != null && pfEmployee !== printed.pf && pfEmployer === printed.pf;

    // A ceiling that moved part way through a year leaves a whole population mid-transition: an employer that
    // has not applied it, and a payslip that is simply older than it. The difference on its own cannot tell
    // those apart, so the payslip's own month decides the sentence and the page refuses to call either of them
    // an error. The wage the payslip actually applied the rate to is back-solved from the payslip's figure,
    // so the sentence names the wage that was used rather than assuming which ceiling it was.
    let ceilingNote = null;
    let ceilingTransition = null;
    if (printed.pf != null && pfCeiling != null && pfRate > 0n && printed.pf !== pfEmployee) {
        const impliedBase = divRound(printed.pf * 10000n, pfRate); // paise the payslip applied the rate to
        const wholeThousands = impliedBase % 100000n;
        const nearRound = wholeThousands < 5000n || 100000n - wholeThousands < 5000n;
        if (impliedBase < pfBase && nearRound) {
            const change = CEILING_CHANGE;
            const after = info.year > change.year || (info.year === change.year && info.month > change.month);
            const sameMonth = info.year === change.year && info.month === change.month;
            const when = after
                ? 'That date is before the month this payslip covers, so the payslip has applied the older ceiling. Which ceiling your payroll owes for that month is a question for payroll, and this is that question rather than an arithmetic error.'
                : sameMonth
                    ? 'That date falls inside the month this payslip covers, so check which days the payslip covers before treating the difference as an error.'
                    : 'That date is after the month this payslip covers, so the older ceiling is the one that applied to it and this is not an error.';
            ceilingTransition = { impliedWage: impliedBase, enteredCeiling: pfCeiling, month: info.label };
            // The figure is not stated as the one in force: rates.json records that payrolls still apply the
            // older ceiling and that no reconciling instrument has been seen, so the page names both and lets
            // the payslip's own month decide which one it was checked against.
            ceilingNote = `The payslip's PF is what ${formatPercent(pfRate)} gives on a wage of ${formatMoney(impliedBase, currency)}, not on the ${formatMoney(pfCeiling, currency)} ceiling in force. The ceiling for Chapter III of the Code on Social Security, 2020 became ${formatMoney(change.amountPaise, currency)} a month on 17 September 2026 by ${change.instrument}, and payrolls that still apply the ${formatMoney(change.previousPaise, currency)} ceiling are common. ${when}`;
        }
    }

    // The payslip's own arithmetic, which needs no rate at all: what it printed as net pay plus what it
    // printed as total deducted is the gross it started from. A payslip whose three figures do not agree is
    // wrong in a way no rate can explain, and this is the one check a reader can run before they know any
    // rate on this page.
    const ownArithmetic = printed.total != null && printed.net != null
        ? (() => {
            const sum = printed.net + printed.total;
            return { net: printed.net, total: printed.total, sum, gross, agrees: gross == null ? null : gross === sum };
        })()
        : null;

    // A figure the reader typed that this page cannot check has to say so. Silence on a typed figure reads as
    // agreement with it, and agreement is the one thing a checker must never imply.
    const unchecked = [];
    // A printed figure whose rate was never entered is not a difference: it is a figure this page could not
    // check, and it says which rate would check it. This is the case the section invites, because a reader with
    // the printed figure in front of them may not know the rate behind it.
    if (printed.empPf != null && !empPfIn.present) {
        unchecked.push({ label: 'PF, employer share', why: 'the employer PF rate is not entered, so the figure cannot be recomputed', fix: 'the employer PF rate the payslip uses' });
    }
    if (printed.esi != null && esiWages > 0n && esiEligible && !esiRateIn.present) {
        unchecked.push({ label: 'ESI, your share', why: 'the ESI rate is not entered, so the figure cannot be recomputed', fix: 'the ESI rate the payslip uses' });
    }
    if (printed.net != null && gross == null) {
        unchecked.push({
            label: 'Net pay',
            why: 'net pay is the gross less the deductions, and the only gross these figures give is the net pay plus the deductions again, which restates the figure rather than checking it',
            fix: 'the gross wages the payslip prints',
            impliedGross: printed.total != null ? printed.net + printed.total : null,
        });
    }

    const differing = compares.filter((c) => c.status === 'differs');
    const roundingOnly = compares.filter((c) => c.status === 'rounding');
    const matchCount = compares.filter((c) => c.status === 'match').length;

    const ownDisagrees = ownArithmetic != null && ownArithmetic.agrees === false;

    let kind;
    if (differing.length || ownDisagrees) kind = 'differs';
    else if (roundingOnly.length) kind = 'rounding';
    else kind = 'match';

    const c = currency;
    const ownSentence = describeOwnArithmetic(ownArithmetic, c);
    const uncheckedSentence = unchecked.length
        ? `Not checked: ${unchecked.map((u) => `${u.label} (${u.why})`).join('; ')}. Type ${unchecked[0].fix} and it is checked too.`
        : null;
    let verdictText;
    if (kind === 'match') {
        // Nothing compared is not agreement. A page that says "0 of 0 agree" has checked nothing and said so in
        // the grammar of a pass.
        verdictText = compares.length === 0
            ? 'No figure was checked: nothing entered here could be compared with a rate, so this says nothing about the payslip either way.'
            : `Every figure checked agrees with the rates, ceilings and rounding rules entered above: ${matchCount} of ${compares.length} ${matchCount === 1 ? 'agrees' : 'agree'} to the paisa. That is agreement with your figures, not a statement that they are the ones in force.`;
    } else if (kind === 'rounding') {
        const first = roundingOnly[0];
        const dir = first.diff > 0n ? 'below' : 'above';
        verdictText = `${first.label} comes to ${formatMoney(first.computed, c)} on the rounding rule entered, which is ${formatMoney(first.magnitude, c)} ${dir} the ${formatMoney(first.printed, c)} the payslip printed. The payslip used the other rounding rule: the same rate on the same base lands on that figure when it is ${first.printed > first.computed ? 'rounded up to the next rupee' : 'rounded to the nearest rupee'}.`;
    } else if (!differing.length) {
        // Only the payslip's own figures disagree. No rate on this page is involved in that, and the sentence
        // has already said which way and by how much.
        verdictText = ownSentence;
    } else {
        const first = differing[0];
        const dir = first.diff > 0n ? 'below' : 'above';
        // One cause, not one line. The employer's PF, EPS, EDLI and admin charges all move off the same base, so a
        // payslip that applies a different base moves four lines for one reason; counting lines would tell the
        // reader four things are wrong when one thing is.
        const rateLines = differing.filter((d) => d.base != null);
        const causes = [...new Set(rateLines.map((d) => `${String(d.base)}|${d.rule || ''}`))];
        const causeCount = causes.length || differing.length;
        verdictText = `${first.label} comes to ${formatMoney(first.computed, c)} on the figures entered above, which is ${formatMoney(first.magnitude, c)} ${dir} the ${formatMoney(first.printed, c)} the payslip printed.`;
        verdictText += causeCount === 1 && differing.length > 1
            ? ` ${differing.length - 1 === 1 ? 'One other figure' : `The other ${differing.length - 1} figures`} ${differing.length - 1 === 1 ? 'that does' : 'that do'} not agree ${differing.length - 1 === 1 ? 'follows' : 'follow'} from the same cause, because ${differing.length - 1 === 1 ? 'it is' : 'they are'} computed on the same ${formatMoney(first.base, c)} base: one difference with ${differing.length} consequences rather than ${differing.length} findings.`
            // One figure is not "1 of the 1": when there is a single figure checked the sentence names it without
            // the ratio, because a ratio of one to one is a worse way of saying one.
            : compares.length === 1
                ? ` The 1 figure checked does not agree.`
                : ` ${differing.length} of the ${compares.length} figures checked ${differing.length === 1 ? 'does' : 'do'} not agree${causeCount > 1 ? `, from ${causeCount} different causes` : ''}.`;
        if (looksLikeEmployerShare) {
            verdictText += ` The figure the payslip printed as your own PF is the employer's share on these rates (${formatMoney(pfEmployer, c)}), so the two columns may be swapped.`;
        }
        if (ceilingNote) verdictText += ` ${ceilingNote}`;
        if (ownDisagrees && ownSentence) verdictText += ` ${ownSentence}`;
    }
    if (ownSentence && kind !== 'differs') verdictText += ` ${ownSentence}`;
    if (uncheckedSentence) verdictText += ` ${uncheckedSentence}`;

    return {
        errors: [],
        info,
        currency,
        employer: String((input && input.employer) || '').trim(),
        base,
        pfBase,
        pfCeiling,
        pfRate,
        pfRounding,
        epsRate,
        epsCap,
        eps,
        epsCapped,
        esiWages,
        esiRate,
        esiCeiling,
        esiRounding,
        esiEligible,
        empPfRate,
        edliRate,
        adminRate,
        empEsiRate,
        gross,
        others,
        othersSum,
        lines,
        pfEmployee,
        pfEmployer,
        esiEmployee,
        esiEmployer,
        employeeTotal,
        employerTotal,
        netPay,
        printed,
        compares,
        differing,
        roundingOnly,
        matchCount,
        looksLikeEmployerShare,
        ownArithmetic,
        ownSentence,
        unchecked,
        ceilingNote,
        ceilingTransition,
        kind,
        verdictKind: ceilingTransition != null && kind === 'differs' ? 'ceiling' : (kind !== 'differs' && unchecked.length ? 'partial' : kind),
        verdict: ceilingTransition != null && kind === 'differs'
            ? VERDICTS.ceiling
            : kind !== 'differs' && unchecked.length
                ? VERDICTS.partial
                : kind === 'match' ? VERDICTS.match : kind === 'rounding' ? VERDICTS.rounding : VERDICTS.differs,
        verdictText,
        describeLine: (l) => describeLine(l, c),
    };
}

/**
 * The message to send, as opposed to the statement to keep. One document, one figure the payslip applied,
 * one figure the rule gives, the difference in rupees, the instrument by name and date, and a question the
 * payroll team can answer. Plain words and no accusation: the reader may have the basis wrong, and the page
 * has already said what it cannot see, so the message asks rather than asserts.
 *
 * When the page could not settle a reading, the message says what is unclear and asks the question that
 * would settle it. A checker that asserts an error it cannot prove costs the reader the argument.
 */
export function payrollMessage(result, meta) {
    const m = meta || {};
    const c = result.currency || '₹';
    const month = m.monthLabel || (result.info && result.info.label) || 'this month';
    const employer = String(m.employer || result.employer || '').trim();
    const of = employer ? ` from ${employer}` : '';
    const out = [];
    out.push(`Subject: my payslip for ${month}`);
    out.push('');
    out.push('Hello,');
    out.push('');

    if (result.errors && result.errors.length) {
        // No figures at all: say what stopped the check and ask for the one thing that would settle it.
        out.push(`I am going through my payslip for ${month}${of} and I could not work one thing out myself: ${result.errors[0]}`);
        out.push('');
        out.push('Could you tell me which wage base and which rounding rule payroll applied for that month? That would let me check the figures against the right ones.');
        out.push('');
        out.push('Thank you,');
        return out.join('\n');
    }

    const first = result.differing[0] || result.roundingOnly[0] || null;
    const pfLine = result.lines.find((l) => l.label === 'PF, your share') || null;

    if (result.kind === 'match') {
        // The unchecked sentence comes from each figure's own reason. Hardcoding one reason here is how the message
        // came to tell a reader their employer PF rate was missing because of the gross wages.
        const notChecked = (result.unchecked || []).map((u) => `${u.label} (${u.why})`);
        out.push(`I checked the deductions on my payslip for ${month}${of} against the rates, ceilings and rounding rules I believe apply, and every figure I could check agrees.${notChecked.length ? ` Not checked, so not agreed: ${notChecked.join('; ')}.` : ' Nothing to change.'}`);
        out.push('');
        // The closing question follows what is actually open, the same rule the difference cases follow: a reader
        // with a blank rate needs the rate, not a question about a rounding rule they already entered.
        out.push(notChecked.length
            ? `Could you confirm ${result.unchecked[0].fix}, so I can check that figure too?`
            : 'Could you confirm the rounding rule payroll applies to PF, so I know I am checking against the same one next month?');
        out.push('');
        out.push('Thank you,');
        return out.join('\n');
    }

    if (result.kind === 'rounding' && first) {
        const other = first.printed > first.computed ? 'rounded up to the next rupee' : 'rounded to the nearest rupee';
        out.push(`I checked the deductions on my payslip for ${month}${of}. On ${first.label.toLowerCase()} the payslip shows ${formatMoney(first.printed, c)}, and the same rate on the same base gives ${formatMoney(first.computed, c)} on the rounding rule I assumed.`);
        out.push('');
        out.push(`The gap is ${formatMoney(first.magnitude, c)} and it looks like a rounding rule rather than an amount: the figure the payslip shows is what the same base gives when it is ${other}.`);
        out.push('');
        out.push('Could you confirm which rounding rule payroll applies to PF, so I can check against the same one?');
        out.push('');
        out.push('Thank you,');
        return out.join('\n');
    }

    // The payslip's own figures failing to add up needs no rate, so it comes before the rate cases: it is the
    // one thing the reader can take to payroll without knowing which rate applies to them.
    if (result.ownArithmetic && result.ownArithmetic.agrees === false) {
        const oa = result.ownArithmetic;
        const diff = oa.gross - oa.sum;
        const magnitude = diff < 0n ? -diff : diff;
        out.push(`I am checking my payslip for ${month}${of}. The figures on it do not add up: the net pay of ${formatMoney(oa.net, c)} plus the total deducted of ${formatMoney(oa.total, c)} is ${formatMoney(oa.sum, c)}, and the gross shown is ${formatMoney(oa.gross, c)}, a difference of ${formatMoney(magnitude, c)}.`);
        out.push('');
        out.push('Could you tell me which of the three figures is the one to correct, or whether there is an earning or a deduction that is on the slip but not in the total?');
        out.push('');
        out.push('Thank you,');
        return out.join('\n');
    }

    // The ceiling case first among the rate cases, because it is the one where a difference is most likely to be
    // legitimate and the message can name the rule, the date and both figures.
    if (result.ceilingTransition) {
        const t = result.ceilingTransition;
        const change = CEILING_CHANGE;
        const applied = pfLine && pfLine.printed != null ? pfLine.printed : 0n;
        const required = pfLine ? pfLine.amount : 0n;
        const gap = applied - required;
        out.push(`I am checking the PF deduction on my payslip for ${month}${of}. The payslip deducts ${formatMoney(applied, c)} as my share, which is ${formatPercent(result.pfRate)} of ${formatMoney(t.impliedWage, c)}.`);
        out.push('');
        out.push(`The wage ceiling for Chapter III of the Code on Social Security, 2020 is ${formatMoney(change.amountPaise, c)} a month from 17 September 2026, by ${change.instrument}. On the ${formatMoney(result.pfBase, c)} wage base on this payslip that comes to ${formatMoney(required, c)}, a difference of ${formatMoney(gap < 0n ? -gap : gap, c)} for the month.`);
        out.push('');
        out.push(`I may be applying the change to the wrong month, and I know payrolls differ on this. Could you confirm which ceiling payroll applied for ${month}, and whether the ${formatMoney(change.amountPaise, c)} ceiling applies to my payslip?`);
        out.push('');
        out.push('Thank you,');
        return out.join('\n');
    }

    if (first) {
        // The compare record carries the two figures; the base and the rate live on the line it came from, so
        // the sentence reads "12.00% of Rs 30,000.00" rather than a percentage of nothing.
        const sourceLine = result.lines.find((l) => l.label === first.label) || null;
        const basis = sourceLine && sourceLine.base != null && sourceLine.rate != null
            ? `${formatPercent(sourceLine.rate)} of ${formatMoney(sourceLine.base, c)}`
            : 'the wage base and rate I believe apply';
        out.push(`I am checking the deductions on my payslip for ${month}${of}. On ${first.label} the payslip shows ${formatMoney(first.printed, c)}; on ${basis} I make it ${formatMoney(first.computed, c)}, a difference of ${formatMoney(first.magnitude, c)}.`);
        out.push('');
        out.push('I may have the basis wrong. Could you tell me which wage base and which rounding rule payroll applied for that month, so I can check my figures against the right ones?');
        out.push('');
        out.push('Thank you,');
        return out.join('\n');
    }

    out.push(`I am checking the deductions on my payslip for ${month}${of} and have not found a difference on the figures I could check.`);
    out.push('');
    out.push('Could you confirm the wage base and rounding rule payroll applied, so I can check against the same ones?');
    out.push('');
    out.push('Thank you,');
    return out.join('\n');
}

/** The basis block: every figure the reader entered, printed beside the arithmetic it drives. */
export function basisLines(result) {
    const c = result.currency;
    const out = [];
    out.push('The basis entered:');
    out.push(`  Wage base for PF (basic + DA): ${formatMoney(result.base, c)}`);
    out.push(`  PF rate: ${formatPercent(result.pfRate)}; PF wage ceiling: ${result.pfCeiling == null ? 'none entered' : formatMoney(result.pfCeiling, c)}; rounding: ${ROUNDINGS[result.pfRounding]}`);
    out.push(`  EPS rate: ${formatPercent(result.epsRate)}; EPS cap: ${result.epsCap == null ? 'none entered' : formatMoney(result.epsCap, c)}`);
    out.push(`  ESI wages: ${formatMoney(result.esiWages, c)}; ESI rate: ${formatPercent(result.esiRate)}; ESI wage ceiling: ${result.esiCeiling == null ? 'none entered' : formatMoney(result.esiCeiling, c)}; rounding: ${ROUNDINGS[result.esiRounding]}`);
    out.push(`  Employer PF rate: ${formatPercent(result.empPfRate)}; EDLI: ${formatPercent(result.edliRate)}; PF admin: ${formatPercent(result.adminRate)}; employer ESI rate: ${formatPercent(result.empEsiRate)}`);
    if (result.gross != null) out.push(`  Gross wages: ${formatMoney(result.gross, c)}`);
    return out;
}

/** The check as text, ready to send to payroll. */
export function statementText(result, meta) {
    const c = result.currency;
    const out = [];
    out.push(`Payslip deduction check for ${result.info.label}`);
    if (result.employer) out.push(`Employer: ${result.employer}`);
    out.push('');
    out.push(...basisLines(result));
    out.push('');
    out.push('The lines on that basis:');
    for (const l of result.lines) {
        const which = l.kind === 'employer' ? 'employer' : 'your pay';
        if (l.notChecked) {
            out.push(`  ${l.label} (${which}): not checked, ${l.notChecked}${l.printed == null ? '' : `; the payslip printed ${formatMoney(l.printed, c)}`}`);
            continue;
        }
        const working = l.other ? 'entered from the payslip' : describeLine(l, c);
        const printed = l.printed == null ? '' : `; the payslip printed ${formatMoney(l.printed, c)}`;
        const note = l.note ? ` (${l.note})` : '';
        out.push(`  ${l.label} (${which}): ${working} = ${formatMoney(l.amount, c)}${note}${printed}`);
    }
    out.push('');
    out.push(`Total deducted from your pay: ${formatMoney(result.employeeTotal, c)}`);
    if (result.netPay != null) out.push(`Net pay on those figures: ${formatMoney(result.netPay, c)}`);
    const printedPairs = [];
    if (result.printed.total != null) printedPairs.push(`total deductions ${formatMoney(result.printed.total, c)}`);
    if (result.printed.net != null) printedPairs.push(`net pay ${formatMoney(result.printed.net, c)}`);
    if (printedPairs.length) out.push(`The payslip printed: ${printedPairs.join(', ')}`);
    if (result.ownArithmetic) {
        const own = result.ownArithmetic;
        const against = own.gross == null ? ' (no gross entered, so this is not compared with one)' : `, against the ${formatMoney(own.gross, c)} gross`;
        out.push(`The payslip's own figures: net pay ${formatMoney(own.net, c)} plus total deducted ${formatMoney(own.total, c)} = ${formatMoney(own.sum, c)}${against}`);
    }
    for (const u of result.unchecked || []) {
        out.push(`Not checked: ${u.label} (${u.why})${u.impliedGross != null ? `; those figures imply a gross of ${formatMoney(u.impliedGross, c)}` : ''}`);
    }
    out.push('');
    out.push(`Verdict: ${result.verdict}. ${result.verdictText}`);
    if (result.ceilingNote && result.kind !== 'differs') out.push(result.ceilingNote);
    if (result.kind === 'differs') out.push(CONVENTION_NOTE);
    out.push(BASIS_NOTE);
    if (meta && meta.date) out.push(`Produced ${meta.date}`);
    if (meta && meta.url) out.push(meta.url);
    return out.join('\n');
}
