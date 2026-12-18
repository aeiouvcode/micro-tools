// The household split engine checks. Node only, no browser: arithmetic, wording and identity.
// The rendered page is checked in tests/hh-page.mjs and tests/hh-layout.mjs.
//
// Run: node tests/hh-crosscheck.mjs
import { execFileSync } from 'node:child_process';
// The oracle path is resolved from this file, not from the working directory: the runner may be started
// from anywhere, and a relative 'tests/...' made this check fail with a stack trace whenever it was not.
const oraclePath = (name) => new URL(name, import.meta.url).pathname;

import { createHash } from 'node:crypto';
import {
    computeHousehold, statementText, householdText, formatMoney, driftSentence,
    DRIFT_TOLERANCE_PAISE, DRIFT_WORDS, ERRORS, WAITING, parseMoney,
} from '../household.mjs';

let failures = 0;
function check(label, ok, detail) {
    if (!ok) { failures += 1; console.log(`FAIL ${label}${detail === undefined ? '' : ': ' + JSON.stringify(detail)}`); }
    else console.log(`ok   ${label}${detail === undefined ? '' : ' (' + detail + ')'}`);
}

// A social tool needs no accusation vocabulary. The set is wider than the claim page's because this
// page's failure mode is a household argument, not a legal claim.
const FORBIDDEN = ['owed', 'owe', 'underpaid', 'overpaid', 'cheated', 'cheat', 'shortfall', 'must', 'shall',
    'illegal', 'recover', 'penalty', 'sue', 'lawsuit', 'legal', 'entitled', 'guarantee', 'dishonest',
    'stole', 'theft', 'mistake', 'unfair', 'dispute', 'complain', 'damages', 'court', 'lawyer'];
const termsIn = (text) => FORBIDDEN.filter((t) => new RegExp(`(^|[^a-z])${t}([^a-z]|$)`, 'i').test(text));

const oracle = JSON.parse(execFileSync('python3', [oraclePath('hh-oracle.py'), '20261210', '5000'], { maxBuffer: 1 << 28 }).toString());

// ---------------------------------------------------------------- P1, the oracle
let p1 = 0, p1Compared = 0;
for (const row of oracle) {
    const got = computeHousehold(row.input);
    if (got.errors.length) { p1 += 1; continue; }
    if (got.totalDays !== row.expected.totalDays) p1 += 1;
    for (let i = 0; i < row.expected.bills.length; i += 1) {
        const eb = row.expected.bills[i], gb = got.bills[i];
        if (gb.amount !== BigInt(eb.amount) || gb.sum !== BigInt(eb.sum) || gb.drift !== BigInt(eb.drift)) p1 += 1;
        for (let j = 0; j < eb.shares.length; j += 1) {
            p1Compared += 1;
            if (gb.shares[j].share !== BigInt(eb.shares[j][2])) p1 += 1;
            if (gb.shares[j].adjusted !== BigInt(eb.adjusted[j][2])) p1 += 1;
        }
    }
    for (let i = 0; i < row.expected.perPerson.length; i += 1) {
        if (got.perPerson[i].total !== BigInt(row.expected.perPerson[i].total)) p1 += 1;
        if (got.perPerson[i].adjustedTotal !== BigInt(row.expected.perPerson[i].adjustedTotal)) p1 += 1;
    }
    if (got.totals.drift !== BigInt(row.expected.totals.drift)) p1 += 1;
    if (got.totals.adjustedSum !== BigInt(row.expected.totals.adjustedSum)) p1 += 1;
}
check('P1 every share equals the Fraction oracle over 5,000 households', p1 === 0, `${p1} mismatches over ${p1Compared} share comparisons`);
// The remaining skips in this file are converted rather than left beside P16. A refusal inside the oracle's own corpus
// is a disagreement about validity - the oracle built this household as valid and the engine refused it - so it is
// counted and reported, not stepped over.
let refused = 0;

// ---------------------------------------------------------------- P2, the identity, stated precisely
// The test sums the lines it is handed and compares against the bill it reads from the input itself.
// It never asks the engine for the total it is checking, so a share the engine quietly adjusted to
// make a column add cannot pass this.
const billAmounts = (input) => input.bills.map((b) => parseMoney(b.amount));
let p2 = 0, p2Checked = 0, p2Closed = 0;
for (const row of oracle) {
    const got = computeHousehold(row.input);
    if (got.errors.length) { refused += 1; continue; }
    const amounts = billAmounts(row.input);
    for (let i = 0; i < amounts.length; i += 1) {
        p2Checked += 1;
        const sharesSum = got.bills[i].shares.reduce((s, x) => s + x.share, 0n);
        if (sharesSum + got.bills[i].drift !== amounts[i]) p2 += 1;
        if (got.bills[i].drift !== amounts[i] - sharesSum) p2 += 1;
        if (row.input.absorber) {
            const adjSum = got.bills[i].shares.reduce((s, x) => s + x.adjusted, 0n);
            if (adjSum !== amounts[i]) p2 += 1;
            else p2Closed += 1;
        }
    }
    const adjTotal = got.perPerson.reduce((s, p) => s + p.adjustedTotal, 0n);
    if (row.input.absorber && adjTotal !== amounts.reduce((s, x) => s + x, 0n)) p2 += 1;
}
check('P2 shares plus named drift equals the bill, and the adjusted lines equal it with an absorber', p2 === 0,
    `${p2} failures over ${p2Checked} bills, ${p2Closed} of them closed by a named absorber`);

// The perturbation: one paisa moved into a single share must break the identity. If it survives, the
// check above was reading a definition rather than an arithmetic fact.
const perturbInput = { month: '2026-02', currency: '₹', people: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], bills: [{ name: 'Rent', amount: '1000' }] };
const perturbed = computeHousehold(perturbInput);
const amount = parseMoney('1000');
const shifted = perturbed.bills[0].shares.map((s, i) => (i === 0 ? s.share + 1n : s.share));
const shiftedSum = shifted.reduce((s, x) => s + x, 0n);
check('P2 control: a one-paisa shift in one share breaks the identity', shiftedSum + perturbed.bills[0].drift !== amount,
    `sum ${shiftedSum} plus drift ${perturbed.bills[0].drift} against ${amount}`);
check('P2 control: the unshifted shares plus drift do land on the bill', perturbed.bills[0].sum + perturbed.bills[0].drift === amount);

// ---------------------------------------------------------------- P3, open or closed, never silently adjusted
let p3Open = 0, p3Absorbed = 0, p3Neither = 0;
let p3NotFinal = 0, p3NotFinalChecked = 0;
for (const row of oracle) {
    const got = computeHousehold(row.input);
    if (got.errors.length) { refused += 1; continue; }
    const text = householdText(got, {});
    const statement = statementText(got.perPerson[0], got, {});
    if (got.totals.drift !== 0n && !got.absorber) {
        p3NotFinalChecked += 1;
        if (/THIS TOTAL IS NOT FINAL/.test(statement) && /THIS TOTAL IS NOT FINAL/.test(text)) p3NotFinal += 1;
    }
    for (const b of got.bills) {
        // The tolerance is a magnitude. Comparing the signed drift against it counts every negative
        // remainder as inside the tolerance, which is how this check first reported 3,978 false
        // silences: a test that did not respect the sign of the number it was testing.
        const mag = b.drift < 0n ? -b.drift : b.drift;
        if (mag <= DRIFT_TOLERANCE_PAISE) continue;
        const closed = row.input.absorber ? b.shares.some((s) => s.adjusted !== s.share) : false;
        // Open means this bill's own drift figure is printed on this bill's line, not that the
        // household total happened to be unreconciled.
        const shown = text.includes(`Shares add to ${formatMoney(b.sum, got.currency)}, drift ${formatMoney(b.drift, got.currency)}`);
        if (closed) p3Absorbed += 1;
        else if (shown) p3Open += 1;
        else p3Neither += 1;
    }
}
check('P3 (a) no bill has a share adjusted with the drift unstated', p3Neither === 0,
    `${p3Open} shown open, ${p3Absorbed} closed by a named absorber, ${p3Neither} neither`);
check('P3 (b) an unreconciled total says so on the total line', p3NotFinal === p3NotFinalChecked,
    `${p3NotFinal} of ${p3NotFinalChecked} statements with open household drift carry the not-final line`);

// ---------------------------------------------------------------- P5, forbidden terms, with a control
const samples = [];
for (let i = 0; i < 200; i += 1) {
    const row = oracle[i];
    const got = computeHousehold(row.input);
    if (got.errors.length) { refused += 1; continue; }
    for (const p of got.perPerson) samples.push(statementText(p, got, { household: 'Flat 4B', date: '10 Dec 2026', url: 'https://example.invalid/tool' }));
    samples.push(householdText(got, { household: 'Flat 4B', date: '10 Dec 2026', url: 'https://example.invalid/tool' }));
}
const hits = samples.flatMap((s) => termsIn(s).map((t) => `${t}`));
check('P5 no forbidden term in 200 sampled statements and households', hits.length === 0, `${hits.length} hits over ${samples.length} texts`);
const control = 'You are owed the shortfall and the landlord cheated you, which is unfair and illegal.';
check('P5 control: the scan flags an accusing sentence', termsIn(control).length >= 4, termsIn(control).join(','));

// ---------------------------------------------------------------- P6, statement completeness
let p6 = 0, p6Checked = 0;
for (let i = 0; i < 200; i += 1) {
    const row = oracle[i];
    const got = computeHousehold(row.input);
    if (got.errors.length) { refused += 1; continue; }
    const person = got.perPerson[i % got.perPerson.length];
    const text = statementText(person, got, { household: 'Flat 4B', date: '10 Dec 2026', url: 'https://example.invalid/tool' });
    p6Checked += 1;
    const need = [got.info.label, person.name, `${person.days} day`, formatMoney(person.total), 'Flat 4B', '10 Dec 2026', 'https://example.invalid/tool', 'person-days'];
    for (const bill of got.bills) need.push(bill.name);
    if (got.totals.drift !== 0n) need.push(driftSentence(got.totals.drift, got.currency, got.absorber));
    if (need.some((n) => !text.includes(n))) p6 += 1;
}
check('P6 every sampled statement carries its household, month, bills, days, total, drift sentence, date and URL', p6 === 0, `${p6} of ${p6Checked} incomplete`);

// ---------------------------------------------------------------- P7, Indian grouping everywhere
const moneyCells = [];
for (let i = 0; i < 200; i += 1) {
    const row = oracle[i];
    const got = computeHousehold(row.input);
    if (got.errors.length) { refused += 1; continue; }
    for (const b of got.bills) {
        moneyCells.push(formatMoney(b.amount), formatMoney(b.sum), formatMoney(b.drift));
        for (const s of b.shares) moneyCells.push(formatMoney(s.share));
    }
    for (const p of got.perPerson) moneyCells.push(formatMoney(p.total));
}
// The minus is the house one, U+2212, which every other money page prints: the invoice, the hospital bill and the
// refinance card all render a negative as the U+2212 minus. This regex allowed only the ASCII hyphen, so when household
// moved onto the one formatter its negative cells read as ungrouped - 334 of 8223 - while the digits were grouped
// correctly and the figure was the same number in a different glyph. The assertion was narrower than the house
// convention, and the page is now the same as the other thirteen.
const badGrouping = moneyCells.filter((c) => !/^[\u2212-]?₹(\d{1,2}(,\d{2})*,\d{3}|\d{1,3})\.\d{2}$/.test(c));
check('P7 every money cell is grouped the Indian way', badGrouping.length === 0, `${badGrouping.length} of ${moneyCells.length} ungrouped`);

// ---------------------------------------------------------------- P9, determinism and identical bytes
const hashOf = () => {
    const h = createHash('sha256');
    for (let i = 0; i < 200; i += 1) {
        const row = oracle[i];
        const got = computeHousehold(row.input);
        if (got.errors.length) { refused += 1; continue; }
        for (const p of got.perPerson) h.update(statementText(p, got, { household: 'Flat 4B', date: '10 Dec 2026', url: 'https://example.invalid/tool' }));
    }
    return h.digest('hex');
};
const runTz = (tz) => execFileSync('node', [new URL('hh-hash.mjs', import.meta.url).pathname], { env: { ...process.env, TZ: tz } }).toString();
const hashes = ['UTC', 'Asia/Calcutta', 'America/Los_Angeles'].map(runTz);
check('P9 the 200-statement hash is identical under three timezones', new Set(hashes).size === 1 && hashes[0] === hashOf(), hashes.join(' '));

// ---------------------------------------------------------------- P14, the absorber control
const cBase = { month: '2026-12', currency: '₹', people: [{ name: 'Asha' }, { name: 'Bilal', from: '16' }, { name: 'Chen' }], bills: [{ name: 'Rent', amount: '1,000' }, { name: 'Electricity', amount: '1,234.57' }] };
const noAbsorber = computeHousehold(cBase);
const withAbsorber = computeHousehold({ ...cBase, absorber: 'Bilal' });
const p14 = [];
p14.push(['default shows no adjusted figure', !statementText(noAbsorber.perPerson[1], noAbsorber, {}).includes('Total with the remainder')]);
p14.push(['choosing a person leads with the adjusted total they transfer',
    statementText(withAbsorber.perPerson[1], withAbsorber, {}).includes('Total for Bilal: ' + formatMoney(withAbsorber.perPerson[1].adjustedTotal))]);
p14.push(['and the rounded share is shown underneath it as the explanation',
    /Rounded share ₹/.test(statementText(withAbsorber.perPerson[1], withAbsorber, {}))]);
p14.push(['the household total lands on the bills', withAbsorber.totals.adjustedSum === withAbsorber.totals.billed]);
p14.push(['the statement names the absorber', /Bilal/.test(driftSentence(withAbsorber.totals.drift, '₹', 'Bilal'))]);
p14.push(['changing the absorber moves only the adjusted figure', (() => {
    const other = computeHousehold({ ...cBase, absorber: 'Chen' });
    const same = other.bills.every((b, i) => b.shares.every((s, j) => s.share === withAbsorber.bills[i].shares[j].share));
    return same && other.perPerson[2].adjustedTotal !== withAbsorber.perPerson[2].adjustedTotal;
})()]);
p14.push(['a name outside the household is refused with no figure', computeHousehold({ ...cBase, absorber: 'Zoya' }).errors.includes(ERRORS.badAbsorber)]);
p14.push(['the drift sentence changes with the choice', driftSentence(2n, '₹') !== driftSentence(2n, '₹', 'Asha')]);
p14.push(['both figures appear, so the reader can see the paisa move', withAbsorber.perPerson[1].total !== withAbsorber.perPerson[1].adjustedTotal
    && statementText(withAbsorber.perPerson[1], withAbsorber, {}).includes(formatMoney(withAbsorber.perPerson[1].total))
    && statementText(withAbsorber.perPerson[1], withAbsorber, {}).includes(formatMoney(withAbsorber.perPerson[1].adjustedTotal))]);
check('P14 the absorber control does what it says', p14.every((x) => x[1]), `${p14.filter((x) => x[1]).length} of ${p14.length}: ${p14.filter((x) => !x[1]).map((x) => x[0]).join('; ') || 'all'}`);

// ---------------------------------------------------------------- P15, the closed form is exact
let p15 = 0, p15Bills = 0;
for (const row of oracle) {
    const input = { ...row.input, absorber: row.input.people[0].name };
    const got = computeHousehold(input);
    if (got.errors.length) { p15 += 1; continue; }
    const amounts = billAmounts(input);
    for (let i = 0; i < got.bills.length; i += 1) {
        p15Bills += 1;
        if (got.bills[i].shares.reduce((s, x) => s + x.adjusted, 0n) !== amounts[i]) p15 += 1;
    }
}
check('P15 with an absorber named every bill closes exactly', p15 === 0, `${p15} of ${p15Bills} bills failed`);

// ---------------------------------------------------------------- P16, the error mode
// This file used to skip every error result: ten `if (got.errors.length) continue` lines, so the
// crosscheck compared only the results that computed cleanly and NO error path in this engine had ever
// been compared by the suite that exists to compare it. This mode compares error results as part of
// the result: same input, the contract's own expected set, exact set equality in both directions, and
// no figures in an answer that refused.
const codeOf = new Map(Object.entries(ERRORS).map(([k, v]) => [v, k]));
const errorCases = JSON.parse(execFileSync('python3', [oraclePath('hh-oracle.py'), '--errors'], { maxBuffer: 1 << 28 }).toString());
let p16 = 0, p16Ran = 0;
const p16Seen = new Set();
const p16Waits = new Set();
for (const c of errorCases) {
    p16Ran += 1;
    const got = computeHousehold(c.input);
    const known = got.errors.map((m) => codeOf.get(m));
    const codes = known.map((c, i) => c || `UNKNOWN:${got.errors[i]}`);
    for (const code of known) if (code) p16Seen.add(code);
    const want = [...c.expect].sort().join(',');
    const have = [...new Set(codes)].sort().join(',');
    if (have !== want) { p16 += 1; console.log(`FAIL P16 ${c.name}: expected [${want}], got [${have}]`); }
    if (new Set(got.errors).size !== got.errors.length) { p16 += 1; console.log(`FAIL P16 ${c.name}: the same message twice in one answer`); }
    const figures = ['bills', 'perPerson', 'totals', 'totalDays', 'days', 'info', 'people'].filter((k) => got[k] !== undefined);
    if (figures.length) { p16 += 1; console.log(`FAIL P16 ${c.name}: an answer that refused carried figures: ${figures.join(',')}`); }
    // A not-ready answer is the third shape: no refusal and no figures, just what the engine is waiting for.
    if (c.waiting) {
        if (got.waiting !== c.waiting) { p16 += 1; console.log(`FAIL P16 ${c.name}: expected to be waiting for "${c.waiting}", got ${JSON.stringify(got.waiting)}`); }
        p16Waits.add(got.waiting);
        if (got.errors.length) { p16 += 1; console.log(`FAIL P16 ${c.name}: waiting was refused instead: ${got.errors.join(' ')}`); }
    } else if (got.waiting !== undefined) {
        p16 += 1; console.log(`FAIL P16 ${c.name}: an answer that should compute is waiting for "${got.waiting}"`);
    }
}
check(`P16 ${errorCases.length} error cases produce exactly the contract's set, and no figures`,
    p16 === 0, `${p16} disagreement(s) over ${p16Ran} cases`);
// Reachability: a message no case can produce is a message a reader can never see. It is a dead control
// in the copy, and it is invisible to every test that only ever reads the messages it happens to get.
// The not-ready states get the same two-sided treatment as the messages: every value the engine produces must be
// declared in WAITING, and every value declared must be produced by a case. A state nobody branches on is invisible;
// a branch for a state nobody produces is dead. Both fail here.
const waitingDeclared = Object.values(WAITING);
const waitingProduced = [...p16Waits].filter((v) => v !== undefined);
const waitingUndeclared = waitingProduced.filter((v) => !waitingDeclared.includes(v));
const waitingUnproduced = waitingDeclared.filter((v) => !waitingProduced.includes(v));
check('P16 every not-ready state is declared and every declared state is produced by a case',
    waitingUndeclared.length === 0 && waitingUnproduced.length === 0,
    waitingUndeclared.length ? `produced and undeclared: ${waitingUndeclared.join(',')}`
        : waitingUnproduced.length ? `declared and never produced: ${waitingUnproduced.join(',')}`
            : `${waitingDeclared.length} declared, ${waitingProduced.length} produced`);

// A message whose branch is a guard rather than a reachable state is declared here WITH its reason, one line
// each. Declaring is not skipping: the check requires the unreachable set to be EXACTLY this list, so a new dead
// message fails the run, and a declared one that becomes reachable fails it too.
const GUARDS = {
    zeroDays: 'the only paths that return zero days are dateOrder and dateOutside, which already carry a more specific sentence; the branch that pushes this is the division-by-zero guard',
};
const unreachable = Object.keys(ERRORS).filter((k) => !p16Seen.has(k));
const declared = Object.keys(GUARDS);
const undeclared = unreachable.filter((k) => !declared.includes(k));
const stale = declared.filter((k) => !unreachable.includes(k));
check('P16 every error message is either reached by a case or declared as an unreachable guard with its reason',
    undeclared.length === 0 && stale.length === 0,
    undeclared.length ? `unreachable and undeclared: ${undeclared.join(',')}`
        : stale.length ? `declared unreachable but a case now produces it: ${stale.join(',')}`
            : `${p16Seen.size} of ${Object.keys(ERRORS).length} reachable, ${declared.length} declared guard`);


// ---------------------------------------------------------------- the sum line agrees with its parts
let sumLine = 0, sumCases = 0;
for (let i = 0; i < 200; i += 1) {
    const got = computeHousehold(oracle[i].input);
    if (got.errors.length) { refused += 1; continue; }
    sumCases += 1;
    const parts = got.perPerson.reduce((s, p) => s + p.total, 0n);
    const text = householdText(got, {});
    const line = `Sum of everyone's rounded shares: ${formatMoney(parts, got.currency)}`;
    if (!text.includes(line)) sumLine += 1;
    if (got.totals.drift !== 0n && parts === got.totals.billed) sumLine += 1;
}
check('the shares-sum line equals the sum of the person totals, and differs from the bills when the drift is not zero',
    sumLine === 0, `${sumLine} of ${sumCases} households`);

// ---------------------------------------------------------------- the drift sentence reads the constant
const moved = DRIFT_WORDS.some('2', 'paise', 'less');
check('the drift rule and the sentence share one constant', DRIFT_TOLERANCE_PAISE === 0n && moved.length > 0,
    `tolerance ${DRIFT_TOLERANCE_PAISE}`);

check('the oracle corpus never contains a household this engine refuses', refused === 0,
    `${refused} refused input(s) skipped out of the oracle's 5,000`);

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
