// The payslip's own three figures, checked against each other, and the figures this page cannot check.
//
// Run:  node tests/ps-netpay.mjs
//
// Two properties, and neither is about a rate.
//
// First: what the payslip printed as net pay plus what it printed as total deducted is the gross it started
// from. A slip whose three figures do not add up is wrong in a way no rate can explain, so this check runs
// before any rate on the page and says so in those words.
//
// Second: a figure the reader typed that the page cannot check must say so. Silence on a typed figure reads as
// agreement with it, and the message the reader sends to payroll is where that would cost them: a message that
// says every figure agrees while the net pay was never checked is a false statement in the reader's own name.
//
// Every case that asserts a direction word has its mirror, because a single case cannot tell a computed
// direction from a hardcoded one.
import { checkPayslip, payrollMessage, statementText } from '../payslip.mjs';

let failures = 0;
let cases = 0;
const check = (label, ok, detail) => {
    cases += 1;
    if (ok) { console.log(`ok   ${label}`); return; }
    failures += 1;
    console.log(`FAIL ${label}: ${JSON.stringify(detail)}`);
};

const base = {
    month: '2026-11', currency: '₹', base: '30000', pfRate: '12', pfCeiling: '15000', pfRounding: 'nearest',
    epsRate: '8.33', epsCap: '1250', esiWages: '', esiRate: '0.75', esiCeiling: '21000', esiRounding: 'up',
    empPfRate: '12', edliRate: '0.5', adminRate: '0.5', empEsiRate: '3.25', others: [],
};
const meta = { date: '12 Dec 2026', url: 'https://example.invalid/tool' };
const run = (extra) => checkPayslip({ ...base, ...extra });
const statement = (r) => statementText(r, meta);
const message = (r) => payrollMessage(r, { monthLabel: r.info && r.info.label });

// ---------------------------------------------------------------- the figure that cannot be checked
{
    const r = run({ printed: { pf: '1800', total: '1800', net: '38200' } });
    const st = statement(r);
    check('a net pay with no gross is named as not checked rather than left silent',
        r.unchecked.length === 1 && r.unchecked[0].label === 'Net pay' && /Not checked: Net pay/.test(r.verdictText),
        r.verdictText.slice(0, 200));
    check('the gross those two figures imply is stated, not left for the reader to add',
        r.ownArithmetic != null && r.ownArithmetic.sum === 4000000n && /imply a gross of ₹40,000\.00/.test(r.verdictText + ' ' + st),
        { sum: String(r.ownArithmetic && r.ownArithmetic.sum), st: st.slice(0, 120) });
    check('the statement carries the unchecked figure, so the record does not read as agreement',
        /Not checked: Net pay/.test(st) && /those figures imply a gross of ₹40,000\.00/.test(st), st.split('\n').filter((l) => /Not checked/.test(l)));
}

{
    const r = run({ printed: { pf: '1800', total: '1800', net: '38200' } });
    check('the verdict badge does not read MATCH over a figure that was not checked',
        r.verdict !== 'MATCH' && r.verdict === 'MATCH, WITH A FIGURE NOT CHECKED' && r.verdictKind === 'partial',
        { verdict: r.verdict, verdictKind: r.verdictKind });
    const r2 = run({ gross: '40000', printed: { pf: '1800', total: '1800', net: '38200' } });
    check('and it reads MATCH again once every typed figure has been checked',
        r2.verdict === 'MATCH' && r2.verdictKind === 'match', { verdict: r2.verdict, verdictKind: r2.verdictKind });
}

// ---------------------------------------------------------------- the message cannot claim agreement
{
    const r = run({ printed: { pf: '1800', total: '1800', net: '38200' } });
    const msg = message(r);
    check('the match message names the unchecked figure instead of saying every figure agrees',
        /every figure I could check agrees/.test(msg) && /Not checked, so not agreed: Net pay/.test(msg) && !/every figure agrees/.test(msg),
        msg.split('\n')[0]);
    const r2 = run({ gross: '40000', printed: { pf: '1800', total: '1800', net: '38200' } });
    check('with nothing left unchecked the match message still says there is nothing to change',
        /Nothing to change\./.test(message(r2)) && r2.unchecked.length === 0, message(r2).split('\n')[0]);
}

// ---------------------------------------------------------------- the payslip's own arithmetic, both ways
{
    const below = run({ gross: '40000', printed: { pf: '1800', total: '1800', net: '37000' } });
    check('net pay plus total deducted below the gross is named as below, with the amount',
        below.ownArithmetic.agrees === false && below.kind === 'differs'
        && /do not agree with each other/.test(below.verdictText) && /₹1,200\.00 below the ₹40,000\.00 gross/.test(below.verdictText),
        below.verdictText.slice(0, 240));

    const above = run({ gross: '40000', printed: { pf: '1800', total: '1800', net: '38500' } });
    check('net pay plus total deducted above the gross is named as above, with the amount',
        above.ownArithmetic.agrees === false && above.kind === 'differs'
        && /₹300\.00 above the ₹40,000\.00 gross/.test(above.verdictText),
        above.verdictText.slice(0, 240));

    const agrees = run({ gross: '40000', printed: { pf: '1800', total: '1800', net: '38200' } });
    check('three figures that add up are said to agree, and the verdict is not DIFFERS',
        agrees.ownArithmetic.agrees === true && agrees.kind === 'match' && /agree with each other/.test(agrees.verdictText),
        agrees.verdictText.slice(0, 240));
}

// ---------------------------------------------------------------- the message for a slip that does not add up
{
    const r = run({ gross: '40000', printed: { pf: '1800', total: '1800', net: '37000' } });
    const msg = message(r);
    check('the message for a slip that does not add up names all three figures and asks a question',
        /₹37,000\.00/.test(msg) && /₹1,800\.00/.test(msg) && /₹40,000\.00/.test(msg) && /\?/.test(msg) && /do not add up/.test(msg),
        msg.split('\n')[2]);
    const forbidden = ['wrong', 'cheated', 'dishonest', 'theft', 'fraud', 'error', 'mistake'];
    const hits = forbidden.filter((t) => new RegExp(`(^|[^a-z])${t}([^a-z]|$)`, 'i').test(msg));
    check('the message accuses nobody: none of the accusation terms appear in it', hits.length === 0, hits);
}

// ---------------------------------------------------------------- a net pay with nothing to imply a gross from
{
    const r = run({ printed: { pf: '1800', net: '38200' } });
    check('a net pay with neither a gross nor a total says it is unchecked and implies no gross',
        r.unchecked.length === 1 && r.unchecked[0].impliedGross == null
        && /Not checked: Net pay/.test(r.verdictText) && !/imply a gross/.test(r.verdictText),
        r.verdictText.slice(0, 200));
    check('the statement does not invent a gross for it',
        /Not checked: Net pay/.test(statement(r)) && !/imply a gross/.test(statement(r)),
        statement(r).split('\n').filter((l) => /Not checked/.test(l)));
}

// ---------------------------------------------------------------- the floor
const EXPECTED_CASES = Number(process.env.EXPECTED_PS_NETPAY_CASES || 10);
check(`the suite ran its cases (${cases} run, ${EXPECTED_CASES} expected)`, cases >= EXPECTED_CASES, { cases, EXPECTED_CASES });

console.log(failures === 0 ? `\nps-netpay: ${cases} cases, all passing` : `\nps-netpay: ${failures} of ${cases} cases failed`);
process.exit(failures === 0 ? 0 : 1);
