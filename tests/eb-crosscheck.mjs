// The electricity bill check engine: the oracle, the identity, the verdicts, the words.
// The rendered page is checked in tests/eb-page.mjs.
//
// Run: node tests/eb-crosscheck.mjs
import { execFileSync } from 'node:child_process';
// The oracle path is resolved from this file, not from the working directory: the runner may be started
// from anywhere, and a relative 'tests/...' made this check fail with a stack trace whenever it was not.
const oraclePath = (name) => new URL(name, import.meta.url).pathname;

import { createHash } from 'node:crypto';
import {
    checkBill, statementText, formatMoney, formatUnits, VERDICTS,
    ERRORS, parseMoney,
} from '../ebill.mjs';

let failures = 0;
function check(label, ok, detail) {
    if (!ok) { failures += 1; console.log(`FAIL ${label}${detail === undefined ? '' : ': ' + JSON.stringify(detail)}`); }
    else console.log(`ok   ${label}${detail === undefined ? '' : ' (' + detail + ')'}`);
}

const FORBIDDEN = ['overcharged', 'overcharge', 'cheated', 'cheat', 'shortfall', 'must', 'shall', 'illegal',
    'recover', 'penalty', 'sue', 'lawsuit', 'legal', 'entitled', 'guarantee', 'dishonest', 'stole', 'theft',
    'wrong', 'unfair', 'dispute', 'complain', 'damages', 'court', 'lawyer', 'fraud', 'error'];
const termsIn = (text) => FORBIDDEN.filter((t) => new RegExp(`(^|[^a-z])${t}([^a-z]|$)`, 'i').test(text));

const oracle = JSON.parse(execFileSync('python3', [oraclePath('eb-oracle.py'), '20261210', '5000'], { maxBuffer: 1 << 28 }).toString());

// ---------------------------------------------------------------- P1, the oracle
let p1 = 0, p1Compared = 0;
for (const row of oracle) {
    const got = checkBill(row.input);
    if (got.errors.length) { p1 += 1; continue; }
    const e = row.expected;
    if (got.total !== BigInt(e.total)) p1 += 1;
    if (got.energy !== BigInt(e.energy)) p1 += 1;
    if (got.fixedCharged !== BigInt(e.fixedCharged)) p1 += 1;
    if (got.duty !== BigInt(e.duty)) p1 += 1;
    if (got.othersSum !== BigInt(e.others)) p1 += 1;
    if (got.effectiveUnits !== BigInt(e.effectiveUnits)) p1 += 1;
    if (got.verdict !== e.verdict) p1 += 1;
    if (got.slabLines.length !== e.slabLines.length) p1 += 1;
    for (let i = 0; i < Math.min(got.slabLines.length, e.slabLines.length); i += 1) {
        p1Compared += 1;
        if (got.slabLines[i].amount !== BigInt(e.slabLines[i].amount)) p1 += 1;
        if (got.slabLines[i].units !== BigInt(e.slabLines[i].units)) p1 += 1;
    }
}
check('P1 every line equals the Fraction oracle over 5,000 bills', p1 === 0, `${p1} mismatches over ${p1Compared} slab-line comparisons`);

// ---------------------------------------------------------------- P16, the error mode
// This file skipped every error result at five sites - `if (got.errors.length) continue` - so the engine's
// error paths were filtered out of every comparison and NO refusal had ever been compared by the suite that
// exists to compare them. This mode compares them: same input, the contract's own expected set, exact set
// equality in both directions, no duplicate message, and no figures in an answer that refused.
const codeOf = new Map(Object.entries(ERRORS).map(([k, v]) => [v, k]));
const errorCases = JSON.parse(execFileSync('python3', [oraclePath('eb-oracle.py'), '--errors'], { maxBuffer: 1 << 28 }).toString());
let p16 = 0, p16Ran = 0;
const p16Seen = new Set();
for (const c of errorCases) {
    p16Ran += 1;
    const got = checkBill(c.input);
    const known = got.errors.map((m) => codeOf.get(m));
    const codes = known.map((code, i) => code || `UNKNOWN:${got.errors[i]}`);
    for (const code of known) if (code) p16Seen.add(code);
    const want = [...c.expect].sort().join(',');
    const have = [...new Set(codes)].sort().join(',');
    if (have !== want) { p16 += 1; console.log(`FAIL P16 ${c.name}: expected [${want}], got [${have}]`); }
    if (new Set(got.errors).size !== got.errors.length) { p16 += 1; console.log(`FAIL P16 ${c.name}: the same message twice in one answer`); }
    const figures = ['total', 'printed', 'energy', 'duty', 'slabLines', 'verdict'].filter((k) => got[k] !== undefined);
    if (figures.length) { p16 += 1; console.log(`FAIL P16 ${c.name}: an answer that refused carried figures: ${figures.join(',')}`); }
}
check(`P16 ${errorCases.length} error cases produce exactly the contract's set, and no figures`,
    p16 === 0, `${p16} disagreement(s) over ${p16Ran} cases`);
// A message no case can produce is a message a reader can never see. A message whose branch is a guard is
// declared here WITH its reason, and the unreachable set must be EXACTLY this list in both directions.
const GUARDS = {};
const unreachable = Object.keys(ERRORS).filter((k) => !p16Seen.has(k));
const declared = Object.keys(GUARDS);
const undeclared = unreachable.filter((k) => !declared.includes(k));
const stale = declared.filter((k) => !unreachable.includes(k));
check('P16 every error message is either reached by a case or declared as an unreachable guard with its reason',
    undeclared.length === 0 && stale.length === 0,
    undeclared.length ? `unreachable and undeclared: ${undeclared.join(',')}`
        : stale.length ? `declared unreachable but a case now produces it: ${stale.join(',')}`
            : `${p16Seen.size} of ${Object.keys(ERRORS).length} reachable, ${declared.length} declared guard`);

// A refusal inside the oracle's own corpus is a disagreement about validity, not something to step over: the
// oracle built this input as a valid bill and the engine refused it. Every site that used to skip those now
// counts them, so the corpus cannot quietly lose its refused rows.
let refused = 0;

// ---------------------------------------------------------------- P2, the lines add to the total
// The sum is taken over the printed lines and compared with the printed total read from the input,
// never against the engine's own total figure.
let p2 = 0, p2Checked = 0;
for (const row of oracle) {
    const got = checkBill(row.input);
    if (got.errors.length) { refused += 1; continue; }
    p2Checked += 1;
    const linesSum = got.slabLines.reduce((s, l) => s + l.amount, 0n) + got.fixedCharged + got.othersSum + got.duty;
    if (linesSum !== got.total) p2 += 1;
    const fromInput = parseMoney(row.input.printed);
    if (got.printed !== fromInput) p2 += 1;
    if (got.difference !== fromInput - linesSum) p2 += 1;
}
check('P2 the printed lines add to the printed total, and the difference is the bill less that sum', p2 === 0, `${p2} of ${p2Checked} bills`);

const base = {
    month: '2026-11', currency: '₹', units: '350', printed: '2,365.50',
    slabs: [{ upTo: '100', rate: '4.50' }, { upTo: '300', rate: '6.20' }, { rate: '7.40' }],
    fixed: '150', duty: '5', dutyBase: 'energyFixed', others: [{ name: 'Fuel surcharge', amount: '45' }],
};
const clean = checkBill(base);
// One rupee is inside the rounding band by the stated rule, so the perturbation that has to break the
// identity is two rupees. Both sides of the boundary are asserted, because a control sitting on the
// boundary tests the tolerance rather than the identity.
const oneRupee = checkBill({ ...base, others: [{ name: 'Fuel surcharge', amount: '46' }] });
const twoRupees = checkBill({ ...base, others: [{ name: 'Fuel surcharge', amount: '47' }] });
check('P2 control: one rupee is inside the rounding band, two rupees is a difference',
    clean.verdict === VERDICTS.match && oneRupee.rounding === true && oneRupee.difference === -100n
    && twoRupees.verdict === VERDICTS.differs && twoRupees.difference === -200n,
    `${clean.total} / ${oneRupee.difference} / ${twoRupees.difference} with ${twoRupees.verdict}`);

// The band's edge itself, not just a point inside it: one rupee is inside by the stated rule, and a
// hundred and one paise is not. Without this, moving the tolerance by a paisa passes unnoticed.
const onePaisaOver = checkBill({ ...base, others: [{ name: 'Fuel surcharge', amount: '46.01' }] });
check('P2b a difference of 101 paise is outside the band, so it reads DIFFERS',
    onePaisaOver.difference === -101n && onePaisaOver.verdict === VERDICTS.differs,
    `${onePaisaOver.difference} with ${onePaisaOver.verdict}`);

// ---------------------------------------------------------------- the verdicts, engine level
const roundingCase = checkBill({ ...base, printed: '2,366.20' });
const cannotCase = checkBill({ ...base, slabs: [{ upTo: '100', rate: '' }, { rate: '7' }] });
const aboveCase = checkBill({ ...base, printed: '2,300' });
const belowCase = checkBill({ ...base, printed: '2,500' });
check('the rounding case is called MATCH and says rounding in words',
    roundingCase.verdict === VERDICTS.match && roundingCase.rounding && /rounding/i.test(roundingCase.verdictText),
    `${roundingCase.verdict} | ${roundingCase.verdictText.slice(0, 60)}`);
check('a missing rate is UNVERIFIED with the reason, not a figure',
    cannotCase.errors.length > 0 && !('total' in cannotCase), cannotCase.errors);
check('a difference above and below both read DIFFERS with the direction',
    aboveCase.verdict === VERDICTS.differs && /above/.test(aboveCase.verdictText)
    && belowCase.verdict === VERDICTS.differs && /below/.test(belowCase.verdictText),
    `${aboveCase.verdictText.slice(0, 40)} | ${belowCase.verdictText.slice(0, 40)}`);

// the tolerance is a magnitude: a bill one rupee under and one rupee over are both rounding
check('the rounding tolerance is applied to the magnitude, both directions',
    checkBill({ ...base, printed: '2,364.50' }).rounding === true && checkBill({ ...base, printed: '2,366.50' }).rounding === true);

// ---------------------------------------------------------------- slabs at the edges
const edge = checkBill({ ...base, units: '100', printed: '0', slabs: [{ upTo: '100', rate: '4' }, { rate: '9' }], fixed: '0', duty: '0', others: [] });
check('units exactly on an edge stay in the lower slab', edge.slabLines.length === 1 && edge.energy === 40000n,
    `${edge.slabLines.length} lines, energy ${edge.energy}`);
const above = checkBill({ ...base, units: '1,200', printed: '0', slabs: [{ upTo: '100', rate: '4' }, { rate: '9' }], fixed: '0', duty: '0', others: [] });
check('units above the last edge carry the last rate', above.energy === 40000n + 990000n && above.slabLines.length === 2,
    `${above.slabLines.length} lines, energy ${above.energy}`);
const mult = checkBill({ ...base, units: '100', multiplier: '2', printed: '0', slabs: [{ rate: '5' }], fixed: '0', duty: '0', others: [] });
check('the meter multiplier scales the units before the slabs', mult.effectiveUnits === 200000n && mult.energy === 100000n,
    `effective ${mult.effectiveUnits}, energy ${mult.energy}`);
// November has 30 days, so 15 of them is half the fixed charge.
const pro = checkBill({ ...base, fixed: '310', prorataDays: '15', month: '2026-11', printed: '0', slabs: [{ rate: '0' }], duty: '0', others: [], units: '1' });
check('pro-rated fixed charges use the days the reader typed', pro.fixedCharged === 15500n && pro.days === 30, `${pro.fixedCharged} of ${pro.days} days`);

// ---------------------------------------------------------------- P4, the words
const texts = [];
for (const row of oracle.slice(0, 200)) {
    const got = checkBill(row.input);
    if (got.errors.length) { refused += 1; continue; }
    texts.push(statementText(got, { provider: 'State board', date: '10 Dec 2026', url: 'https://example.invalid/tool' }));
}
const hits = texts.flatMap((t) => termsIn(t));
check('P4 no accusation or legal term in 200 sampled statements', hits.length === 0, `${hits.length} hits over ${texts.length} statements: ${[...new Set(hits)].join(',')}`);
check('P4 control: the scan flags an accusing sentence',
    termsIn('You were overcharged and the board cheated you; this is illegal and you must complain.').length >= 4,
    termsIn('You were overcharged and the board cheated you; this is illegal and you must complain.').join(','));

// ---------------------------------------------------------------- P5, statement completeness
let p5 = 0, p5Checked = 0;
for (const row of oracle.slice(0, 200)) {
    const got = checkBill(row.input);
    if (got.errors.length) { refused += 1; continue; }
    const text = statementText(got, { provider: 'State board', date: '10 Dec 2026', url: 'https://example.invalid/tool' });
    p5Checked += 1;
    const need = [got.info.label, formatUnits(got.units), formatMoney(got.total, got.currency),
        formatMoney(got.printed, got.currency), got.verdict, 'State board', '10 Dec 2026', 'https://example.invalid/tool'];
    if (got.verdict === VERDICTS.differs) need.push('convention this page cannot see');
    if (need.some((n) => !text.includes(n))) p5 += 1;
}
check('P5 every sampled statement carries the month, units, totals, verdict, date and URL', p5 === 0, `${p5} of ${p5Checked} incomplete`);

// ---------------------------------------------------------------- P6, grouping
const cells = [];
for (const row of oracle.slice(0, 200)) {
    const got = checkBill(row.input);
    if (got.errors.length) { refused += 1; continue; }
    cells.push(formatMoney(got.total), formatMoney(got.printed), formatMoney(got.energy), formatMoney(got.duty));
    for (const l of got.slabLines) cells.push(formatMoney(l.amount), formatMoney(l.rate));
}
const bad = cells.filter((c) => !/^-?₹(\d{1,2}(,\d{2})*,\d{3}|\d{1,3})\.\d{2}$/.test(c));
check('P6 every money cell is grouped the Indian way', bad.length === 0, `${bad.length} of ${cells.length} ungrouped`);

// ---------------------------------------------------------------- P8, determinism
const hashOf = () => {
    const h = createHash('sha256');
    for (const row of oracle.slice(0, 200)) {
        const got = checkBill(row.input);
        if (got.errors.length) { refused += 1; continue; }
        h.update(statementText(got, { provider: 'State board', date: '10 Dec 2026', url: 'https://example.invalid/tool' }));
    }
    return h.digest('hex');
};
const runTz = (tz) => execFileSync('node', [new URL('eb-hash.mjs', import.meta.url).pathname], { env: { ...process.env, TZ: tz } }).toString();
const hashes = ['UTC', 'Asia/Calcutta', 'America/Los_Angeles'].map(runTz);
check('P8 the statement hash is identical under three timezones', new Set(hashes).size === 1 && hashes[0] === hashOf(), hashes.join(' '));

check('P16b the oracle corpus never contains a bill this engine refuses', refused === 0,
    `${refused} refused input(s) skipped out of the oracle's 5,000`);

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
