// A blank rate is not a zero rate.
//
// Run:  node tests/ps-blankrate.mjs
//
// The section invites a reader who has the printed figure but not the rate behind it. parsePercent('') returned
// 0n, and 0n is not null, so a blank employer PF rate computed 0.00 per cent of the base, compared that with the
// printed figure, and reported "Rs 3,000.00 below the Rs 3,000.00 the payslip printed" - an accusation of an
// error the reader did not make, counted among the figures checked.
//
// Two states now, and they are different states:
//   blank rate with a printed figure  -> that figure is UNCHECKED, the verdict says so, and the line is not drawn
//   blank rate with no printed figure -> the line is absent, because nobody asked for it
// A rate that is present but unreadable is still an error, because that is the reader's typo rather than a gap.
import { checkPayslip, statementText } from '../payslip.mjs';

let failures = 0;
let cases = 0;
const check = (label, ok, detail) => {
    cases += 1;
    if (ok) { console.log(`ok   ${label}`); return; }
    failures += 1;
    console.log(`FAIL ${label}: ${JSON.stringify(detail)}`);
};

const base = {
    month: '2026-11', currency: '₹', base: '15000', pfRate: '12', pfCeiling: '15000', pfRounding: 'nearest',
    epsRate: '8.33', epsCap: '1250', esiWages: '', esiRate: '0.75', esiCeiling: '21000', esiRounding: 'up',
    empPfRate: '12', edliRate: '0.5', adminRate: '0.5', empEsiRate: '3.25', others: [],
};
const run = (extra) => checkPayslip({ ...base, ...extra });
const statement = (r) => statementText(r, { date: '13 Dec 2026', url: 'https://example.invalid/tool' });
const labelOf = (lines) => lines.map((l) => l.label);

// ---------------------------------------------------------------- the critic's case, exactly
{
    const r = run({ empPfRate: '', printed: { pf: '1800', empPf: '3000' } });
    const st = statement(r);
    check('a blank employer PF rate with the printed figure does not accuse the payslip',
        r.verdict !== 'DIFFERS' && !/below the ₹3,000\.00 the payslip printed/.test(r.verdictText) && r.kind === 'match',
        r.verdictText.slice(0, 220));
    check('it lands in the state that already existed for an unchecked figure',
        r.verdictKind === 'partial' && r.verdict === 'MATCH, WITH A FIGURE NOT CHECKED',
        { verdict: r.verdict, verdictKind: r.verdictKind });
    check('the printed figure is named as unchecked and is not counted among the figures checked',
        r.unchecked.some((u) => u.label === 'PF, employer share')
        && !r.compares.some((c) => c.label === 'PF, employer share'),
        { unchecked: r.unchecked.map((u) => u.label), compared: r.compares.map((c) => c.label) });
    check('the employer PF line keeps its place in the table, with a dash and its reason',
        labelOf(r.lines)[1] === 'PF, employer share'
        && r.lines[1].amount === null && !!r.lines[1].notChecked
        && !r.lines.some((l) => l.rate === 0n),
        { lines: labelOf(r.lines), second: r.lines[1] && { amount: String(r.lines[1].amount), notChecked: !!r.lines[1].notChecked } });
    const none = run({ empPfRate: '', printed: { empPf: '3000' } });
    check('nothing compared is not reported as agreement',
        none.compares.length === 0 && !/agree to the paisa/.test(none.verdictText) && /No figure was checked/.test(none.verdictText),
        none.verdictText.slice(0, 160));
    check('one figure agreeing reads as one figure agreeing',
        /1 of 1 agrees to the paisa/.test(r.verdictText) && !/1 of 1 agree to the paisa/.test(r.verdictText),
        r.verdictText.slice(0, 160));
    check('the statement carries the unchecked figure and the rate that would check it',
        /Not checked: PF, employer share/.test(st) && /employer PF rate/.test(st),
        st.split('\n').filter((l) => /Not checked/.test(l)));
}

// ---------------------------------------------------------------- every optional rate, the same way
for (const [field, label, printed] of [
    ['edliRate', 'EDLI', null],
    ['adminRate', 'PF admin charges', null],
    ['empEsiRate', 'ESI, employer share', null],
]) {
    const r = run({ [field]: '', esiWages: '20000', printed: { pf: '1800' } });
    check(`a blank ${field} draws no ${label} line and raises no difference`,
        !labelOf(r.lines).includes(label) && r.kind !== 'differs',
        { lines: labelOf(r.lines), kind: r.kind });
}

{
    const r = run({ esiRate: '', esiWages: '20000', printed: { esi: '150' } });
    check('a blank ESI rate with the printed ESI figure leaves it unchecked rather than wrong',
        r.unchecked.some((u) => u.label === 'ESI, your share')
        && !r.compares.some((c) => c.label === 'ESI, your share')
        && r.verdictKind === 'partial',
        { unchecked: r.unchecked.map((u) => u.label), compared: r.compares.map((c) => c.label), verdict: r.verdict });
}

{
    const r = run({ epsRate: '', printed: { pf: '1800' } });
    check('a blank EPS rate draws no EPS line and is not an error',
        r.errors.length === 0 && !labelOf(r.lines).includes('EPS out of the employer share'),
        { errors: r.errors, lines: labelOf(r.lines) });
}

// ---------------------------------------------------------------- a present but unreadable rate is still an error
{
    const r = run({ empPfRate: 'twelve', printed: { pf: '1800' } });
    check('a rate that is typed but unreadable is an error, not a silent gap',
        r.errors.some((e) => /employer PF rate does not read as a number/.test(e)), r.errors);
}

// ---------------------------------------------------------------- nothing changes when every rate is entered
{
    const r = run({ printed: { pf: '1800', empPf: '1800', total: '1800' } });
    check('with every rate entered the page is what it was: a full MATCH with nothing unchecked',
        r.verdict === 'MATCH' && r.unchecked.length === 0 && r.compares.length === 3,
        { verdict: r.verdict, unchecked: r.unchecked.length, compared: r.compares.length });
}

const EXPECTED_CASES = 12;
check(`the suite ran its cases (${cases} run, ${EXPECTED_CASES} expected)`, cases >= EXPECTED_CASES, { cases, EXPECTED_CASES });

console.log(failures === 0 ? `\nps-blankrate: ${cases} cases, all passing` : `\nps-blankrate: ${failures} of ${cases} cases failed`);
process.exit(failures === 0 ? 0 : 1);
