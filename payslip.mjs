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

    const epsRate = parsePercent(input && input.epsRate);
    if (epsRate == null) errors.push(ERRORS.badEpsRate);
    const epsCap = String((input && input.epsCap) || '').trim() === '' ? null : parseMoney(input.epsCap);
    if (String((input && input.epsCap) || '').trim() !== '' && epsCap == null) errors.push(ERRORS.badEpsCap);

    const esiWages = String((input && input.esiWages) || '').trim() === '' ? 0n : parseMoney(input.esiWages);
    if (esiWages == null) errors.push(ERRORS.badEsiWages);
    const esiRate = parsePercent(input && input.esiRate);
    if (esiRate == null) errors.push(ERRORS.badEsiRate);
    const esiCeiling = String((input && input.esiCeiling) || '').trim() === '' ? null : parseMoney(input.esiCeiling);
    if (String((input && input.esiCeiling) || '').trim() !== '' && esiCeiling == null) errors.push(ERRORS.badEsiCeiling);
    const esiRounding = ['nearest', 'up', 'none'].includes(input && input.esiRounding) ? input.esiRounding : 'up';

    const empPfRate = parsePercent(input && input.empPfRate);
    if (empPfRate == null) errors.push(ERRORS.badEmpPfRate);
    const edliRate = parsePercent(input && input.edliRate);
    if (edliRate == null) errors.push(ERRORS.badEdliRate);
    const adminRate = parsePercent(input && input.adminRate);
    if (adminRate == null) errors.push(ERRORS.badAdminRate);
    const empEsiRate = parsePercent(input && input.empEsiRate);
    if (empEsiRate == null) errors.push(ERRORS.badEmpEsiRate);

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
    const pfEmployer = applyRate(pfBase, empPfRate, pfRounding);
    const pfEmployerAlt = alternate(pfBase, empPfRate, pfRounding);
    const edli = applyRate(pfBase, edliRate, pfRounding);
    const admin = applyRate(pfBase, adminRate, pfRounding);

    // The EPS share comes out of the employer's contribution, and its cap binds at the ceiling, so the
    // split is not the same fraction of the contribution at every wage.
    const epsRaw = applyRate(pfBase, epsRate, pfRounding);
    const eps = epsCap != null && epsRaw > epsCap ? epsCap : epsRaw;
    const epsCapped = epsCap != null && epsRaw > epsCap;

    const esiEligible = esiCeiling == null ? esiWages > 0n : esiWages > 0n && esiWages <= esiCeiling;
    const esiEmployee = esiEligible ? applyRate(esiWages, esiRate, esiRounding) : 0n;
    const esiEmployeeAlt = esiEligible ? alternate(esiWages, esiRate, esiRounding) : null;
    const esiEmployer = esiEligible ? applyRate(esiWages, empEsiRate, esiRounding) : 0n;

    const othersSum = others.reduce((s, o) => s + o.amount, 0n);
    const employeeTotal = pfEmployee + esiEmployee + othersSum;
    const employerTotal = pfEmployer + edli + admin + esiEmployer;
    const netPay = gross == null ? null : gross - employeeTotal;

    const lines = [];
    lines.push(line('PF, your share', 'employee', base, pfRate, pfRounding, pfEmployee, {
        cappedAt: pfCeiling != null && base > pfCeiling ? pfCeiling : null,
        capKind: 'ceiling',
        alt: pfEmployeeAlt,
        printed: printed.pf,
        note: pfCeiling != null && base > pfCeiling ? `the ceiling of ${formatMoney(pfCeiling, currency)} applied, not the ${formatMoney(base, currency)} base` : null,
    }));
    if (esiWages > 0n) {
        lines.push(line('ESI, your share', 'employee', esiWages, esiRate, esiRounding, esiEmployee, {
            alt: esiEmployeeAlt,
            printed: printed.esi,
            note: esiEligible ? null : `ESI does not apply above the wage ceiling of ${formatMoney(esiCeiling, currency)}`,
        }));
    }
    for (const o of others) {
        lines.push(line(o.name, 'employee', null, null, null, o.amount, { printed: null, other: true }));
    }
    lines.push(line('PF, employer share', 'employer', pfBase, empPfRate, pfRounding, pfEmployer, { printed: printed.empPf, alt: pfEmployerAlt }));
    lines.push(line('EPS out of the employer share', 'employer', pfBase, epsRate, pfRounding, eps, {
        cappedAt: epsCapped ? epsCap : null,
        capKind: 'cap',
        note: epsCapped ? `the cap of ${formatMoney(epsCap, currency)} applied, so the split stops being proportional here` : null,
    }));
    lines.push(line('EDLI', 'employer', pfBase, edliRate, pfRounding, edli, {}));
    lines.push(line('PF admin charges', 'employer', pfBase, adminRate, pfRounding, admin, {}));
    if (esiWages > 0n) lines.push(line('ESI, employer share', 'employer', esiWages, empEsiRate, esiRounding, esiEmployer, {}));

    // Each printed figure is compared on its own, and a figure that equals the other rounding rule's
    // result is named as a rounding difference rather than as a difference.
    const compares = [];
    const pushCompare = (label, computed, alt, printedValue, extra) => {
        if (printedValue == null) return;
        let status;
        if (computed === printedValue) status = 'match';
        else if (alt != null && alt === printedValue) status = 'rounding';
        else status = 'differs';
        const diff = printedValue - computed;
        compares.push({ label, computed, printed: printedValue, status, diff, magnitude: diff < 0n ? -diff : diff, ...(extra || {}) });
    };
    pushCompare('PF, your share', pfEmployee, pfEmployeeAlt, printed.pf);
    if (esiWages > 0n) pushCompare('ESI, your share', esiEmployee, esiEmployeeAlt, printed.esi);
    pushCompare('PF, employer share', pfEmployer, pfEmployerAlt, printed.empPf);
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
            ceilingNote = `The payslip's PF is what ${formatPercent(pfRate)} gives on a wage of ${formatMoney(impliedBase, currency)}, not on the ${formatMoney(pfCeiling, currency)} ceiling entered above. The ceiling for Chapter III of the Code on Social Security, 2020 became ${formatMoney(change.amountPaise, currency)} a month on 17 September 2026 by ${change.instrument}, and payrolls that still apply the ${formatMoney(change.previousPaise, currency)} ceiling are common. ${when}`;
        }
    }

    const differing = compares.filter((c) => c.status === 'differs');
    const roundingOnly = compares.filter((c) => c.status === 'rounding');
    const matchCount = compares.filter((c) => c.status === 'match').length;

    let kind;
    if (differing.length) kind = 'differs';
    else if (roundingOnly.length) kind = 'rounding';
    else kind = 'match';

    const c = currency;
    let verdictText;
    if (kind === 'match') {
        verdictText = `Every figure checked agrees with the rates, ceilings and rounding rules entered above: ${matchCount} of ${compares.length} agree to the paisa. That is agreement with your figures, not a statement that they are the ones in force.`;
    } else if (kind === 'rounding') {
        const first = roundingOnly[0];
        const dir = first.diff > 0n ? 'below' : 'above';
        verdictText = `On ${first.label} the lines come to ${formatMoney(first.computed, c)} on the rounding rule entered, which is ${formatMoney(first.magnitude, c)} ${dir} the ${formatMoney(first.printed, c)} the payslip printed. The payslip used the other rounding rule: the same rate on the same base lands on that figure when it is ${first.printed > first.computed ? 'rounded up to the next rupee' : 'rounded to the nearest rupee'}.`;
    } else {
        const total = differing.reduce((s, d) => s + d.diff, 0n);
        const first = differing[0];
        const dir = first.diff > 0n ? 'below' : 'above';
        verdictText = `On ${first.label} the lines come to ${formatMoney(first.computed, c)} on the figures entered above, which is ${formatMoney(first.magnitude, c)} ${dir} the ${formatMoney(first.printed, c)} the payslip printed, and ${differing.length} of the ${compares.length} figures checked ${differing.length === 1n ? 'does' : 'do'} not agree.`;
        if (looksLikeEmployerShare) {
            verdictText += ` The figure the payslip printed as your own PF is the employer's share on these rates (${formatMoney(pfEmployer, c)}), so the two columns may be swapped.`;
        }
        if (ceilingNote) verdictText += ` ${ceilingNote}`;
    }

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
        ceilingNote,
        ceilingTransition,
        kind,
        verdict: kind === 'match' ? VERDICTS.match : kind === 'rounding' ? VERDICTS.rounding : VERDICTS.differs,
        verdictText,
        describeLine: (l) => describeLine(l, c),
    };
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
    out.push('');
    out.push(`Verdict: ${result.verdict}. ${result.verdictText}`);
    if (result.ceilingNote && result.kind !== 'differs') out.push(result.ceilingNote);
    if (result.kind === 'differs') out.push(CONVENTION_NOTE);
    out.push(BASIS_NOTE);
    if (meta && meta.date) out.push(`Produced ${meta.date}`);
    if (meta && meta.url) out.push(meta.url);
    return out.join('\n');
}
