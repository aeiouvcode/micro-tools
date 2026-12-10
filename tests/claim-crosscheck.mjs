// The claim mode's engine checks. Node only, no browser: everything here is arithmetic, wording and
// byte identity. The rendered page is checked in tests/claim-page.mjs and tests/claim-layout.mjs.
//
// Run: node tests/claim-crosscheck.mjs        (checks)
//      node tests/claim-crosscheck.mjs --hash (sha256 of 200 statements, for the timezone comparison)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { settlement, statementText, claimComparison, claimVerdictText, CLAIM_MEANING, METHODS, METHOD_INFO } from '../settlement.mjs';
// The shipped engine, taken from git at run time so that the comparison is against the bytes that
// were live rather than a copy somebody left on disk.
import { execFileSync as gitShow } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const SHIPPED = '0a5fa7e';
const scratch = mkdtempSync(join(tmpdir(), 'claim-'));
const oldPath = join(scratch, 'old-settlement.mjs');
writeFileSync(oldPath, gitShow('git', ['show', `${SHIPPED}:settlement.mjs`]).toString());
const { settlement: oldSettlement, statementText: oldStatementText } = await import(oldPath);

const FORBIDDEN = ['entitled', 'entitlement', 'illegal', 'unlawful', 'must', 'shall', 'recover', 'recovery', 'section', '§', 'RBI', 'ombudsman', 'guarantee', 'sue', 'lawsuit', 'court', 'complaint', 'legal', 'lawyer', 'advocate', 'damages', 'penalty', 'owed', 'underpaid', 'cheated', 'lost', 'shortfall'];

let failures = 0;
function check(label, ok, detail) {
    if (!ok) { failures += 1; console.log(`FAIL ${label}${detail === undefined ? '' : ': ' + JSON.stringify(detail)}`); }
    else console.log(`ok   ${label}${detail === undefined ? '' : ' (' + detail + ')'}`);
}
const termsIn = (text) => FORBIDDEN.filter((term) => new RegExp(`(^|[^a-z])${term.replace('§', '\\§')}([^a-z]|$)`, 'i').test(text));

const base = (over = {}) => ({
    currency: '₹', rent: '45000', method: 'actual', lastDay: '2026-03-18', rentPaid: '45000',
    deposit: '90000', deductions: [], credits: [], hasNotice: false, noticeRequired: '', noticeGiven: '', ...over,
});

// ---------------------------------------------------------------- P1, the oracle
const oracle = JSON.parse(execFileSync('python3', ['tests/claim-oracle.py', '20261212', '5000'], { maxBuffer: 1 << 28 }).toString());
let p1Misses = 0;
for (const row of oracle) {
    for (const method of METHODS) {
        const r = settlement({ ...row.input, method });
        if (!r.ok) { p1Misses += 1; continue; }
        if (r.netMinor !== BigInt(row.nets[method])) p1Misses += 1;
    }
}
check('P1 every convention equals the Fraction oracle over 5,000 leases', p1Misses === 0, `${p1Misses} mismatches of ${oracle.length * 3}`);

// ---------------------------------------------------------------- P7, the default statement unchanged
let p7Diff = 0;
for (const row of oracle) {
    const now = statementText(settlement(row.input));
    const before = oldStatementText(oldSettlement(row.input));
    if (now !== before) p7Diff += 1;
}
check('P7 the default statement is byte-identical to the shipped one', p7Diff === 0, `${oracle.length - p7Diff} of ${oracle.length}`);

// ---------------------------------------------------------------- P2, convention naming
let p2Named = 0, p2Wrong = 0, p2Match = 0;
const thirtyCases = [];
const matchCases = [];
let seed = 987654321;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (list) => list[Math.floor(rnd() * list.length)];
// Months of 31 days and February only: a 30-day month would make actual and thirty agree, which is
// P15's case, not P2's.
const months = [1, 2, 3, 5, 7, 8, 10, 12];
for (let i = 0; i < 2000; i += 1) {
    const month = pick(months);
    const day = 1 + Math.floor(rnd() * 27);
    const year = pick([2024, 2025, 2026, 2027]);
    const rent = 5000 + Math.floor(rnd() * 195000);
    const input = base({
        rent: String(rent),
        lastDay: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        deposit: String(rent * 3),
        method: 'actual',
    });
    const stated = settlement(input);
    if (i % 2 === 0) {
        const thirty = settlement({ ...input, method: 'thirty' });
        const claim = claimComparison(input, { returned: (Number(thirty.netMinor) / 100).toFixed(2) });
        if (claim.ok && claim.others.length === 1 && claim.others[0].method === 'thirty' && /Banker's 30-day/.test(claimVerdictText(claim))) p2Named += 1;
        else p2Wrong += 1;
        thirtyCases.push(claim);
    } else {
        const claim = claimComparison(input, { returned: (Number(stated.netMinor) / 100).toFixed(2) });
        if (claim.ok && claim.statedMatch && claim.others.length === 0) p2Match += 1;
        else p2Wrong += 1;
        matchCases.push(claim);
    }
}
check('P2 a figure built from the thirty-day basis names that basis', p2Named === 1000 && p2Wrong === 0, `${p2Named} named, ${p2Wrong} wrong of 2000`);
check('P2 a figure equal to the stated net reads MATCH', p2Match === 1000, `${p2Match} of 1000`);

// ---------------------------------------------------------------- P15, two conventions agreeing
let p15Match = 0, p15Also = 0, p15Multi = 0, p15Single = 0;
const thirtyDayMonths = [4, 6, 9, 11];
for (let i = 0; i < 1000; i += 1) {
    const rent = 5000 + Math.floor(rnd() * 95000);
    const input = base({
        rent: String(rent),
        lastDay: `2026-${String(pick(thirtyDayMonths)).padStart(2, '0')}-30`,
        deposit: String(rent * 3),
        method: 'actual',
    });
    const common = settlement(input);
    const claim = claimComparison(input, { returned: (Number(common.netMinor) / 100).toFixed(2) });
    const text = claimVerdictText(claim);
    if (claim.ok && claim.statedMatch) p15Match += 1;
    if (/also matches Banker's 30-day/.test(text)) p15Also += 1;
}
for (let i = 0; i < 500; i += 1) {
    const rent = 5000 + Math.floor(rnd() * 95000);
    const input = base({
        rent: String(rent),
        lastDay: `2026-${String(pick(thirtyDayMonths)).padStart(2, '0')}-30`,
        deposit: String(rent * 3),
        method: 'annual',
    });
    const common = settlement({ ...input, method: 'actual' });
    const claim = claimComparison(input, { returned: (Number(common.netMinor) / 100).toFixed(2) });
    const text = claimVerdictText(claim);
    if (claim.ok && claim.ambiguous && /more than one basis/.test(text) && /Actual days/.test(text) && /Banker's 30-day/.test(text)) p15Multi += 1;
    if (/matches (Actual days|Banker's 30-day) on these terms\./.test(text)) p15Single += 1;
}
check('P15 where two conventions agree the stated one still reads MATCH', p15Match === 1000, `${p15Match} of 1000`);
check('P15 and the verdict says it also matches the other basis', p15Also === 1000, `${p15Also} of 1000`);
check('P15 where the stated basis is not among them, the page names more than one and picks none', p15Multi === 500 && p15Single === 0, `${p15Multi} multi, ${p15Single} single`);

// ---------------------------------------------------------------- P3, the same words at any size
const p3Input = base({ rent: '45000', deposit: '900000' });
const p3Net = Number(settlement(p3Input).netMinor);
const p3Small = claimVerdictText(claimComparison(p3Input, { returned: ((p3Net - 101) / 100).toFixed(2) }));
const p3Large = claimVerdictText(claimComparison(p3Input, { returned: ((p3Net - 10000000) / 100).toFixed(2) }));
const strip = (text) => text.replace(/\u20b9[\d,]+\.\d\d/g, '<AMOUNT>');
check('P3 a ₹1.01 difference and a ₹1,00,000 difference read in the same words', strip(p3Small) === strip(p3Large) && p3Small !== p3Large, { small: p3Small, large: p3Large });

// ---------------------------------------------------------------- P16, the over-return
let p16Above = 0, p16Terms = 0, p16Swap = 0;
const overSamples = [];
for (let i = 0; i < 500; i += 1) {
    const input = base({ rent: String(5000 + Math.floor(rnd() * 95000)), deposit: String(20000 + Math.floor(rnd() * 200000)) });
    const net = Number(settlement(input).netMinor);
    const delta = 101 + Math.floor(rnd() * 1000000);
    const over = claimComparison(input, { returned: ((net + delta) / 100).toFixed(2) });
    const under = claimComparison(input, { returned: ((net - delta) / 100).toFixed(2) });
    const overText = claimVerdictText(over);
    const underText = claimVerdictText(under);
    if (/above the figure the stated convention gives/.test(overText)) p16Above += 1;
    if (termsIn(overText).length > 0 || termsIn(claimStatementTextOf(over)).length > 0) p16Terms += 1;
    if (overText.replace(' above ', ' below ') === underText) p16Swap += 1;
    overSamples.push(overText);
}
function claimStatementTextOf(claim) {
    return statementText(claim.stated, { claim, today: '2026-12-10' }).slice(statementText(claim.stated).length);
}
check('P16 an over-return reads as above the computed figure', p16Above === 500, `${p16Above} of 500`);
check('P16 an over-return carries no forbidden term', p16Terms === 0, `${p16Terms} of 500`);
check('P16 the over sentence is the under sentence with one word changed', p16Swap === 500, `${p16Swap} of 500`);

// ---------------------------------------------------------------- P17, a return of zero
let p17Computed = 0;
for (const deposit of ['90000', '20000', '0']) {
    const input = base({ deposit, deductions: [{ label: 'Cleaning', amount: '3000' }] });
    const claim = claimComparison(input, { returned: '0' });
    if (claim.ok && claim.returnedText === '₹0.00' && claim.differenceText !== '' && claim.direction === 'below') p17Computed += 1;
}
const blank = claimComparison(base(), { returned: '' });
check('P17 a paid-back amount of zero computes a full comparison', p17Computed === 3, `${p17Computed} of 3`);
check('P17 an empty field refuses with its own error', blank.ok === false && blank.field === 'returned', blank.error);

// ---------------------------------------------------------------- P6a, the forbidden set
let p6Hits = 0;
const p6Samples = [...overSamples, ...thirtyCases.map(claimVerdictText), ...matchCases.map(claimVerdictText), CLAIM_MEANING];
for (const text of p6Samples) p6Hits += termsIn(text).length;
const control = 'You are entitled to recover this and may sue; the shortfall is owed.';
check('P6a the claim wording carries none of the 27 terms', p6Hits === 0, `${p6Hits} hits over ${p6Samples.length} texts`);
check('P6a the control sentence is flagged', termsIn(control).length >= 4, termsIn(control).join(', '));

// ---------------------------------------------------------------- P10, statement completeness
let p10Complete = 0, p10Terms = 0;
for (let i = 0; i < 200; i += 1) {
    const input = base({ rent: String(5000 + Math.floor(rnd() * 95000)), deposit: String(20000 + Math.floor(rnd() * 200000)), deductions: [{ label: 'Painting', amount: '4500' }] });
    const net = Number(settlement(input).netMinor);
    const returned = ((net - (101 + Math.floor(rnd() * 50000))) / 100).toFixed(2);
    const claim = claimComparison(input, { returned, returnedOn: '2026-04-02' });
    const full = statementText(claim.stated, { claim, today: '2026-12-10' });
    const block = full.slice(statementText(claim.stated).length);
    const parts = [
        full.includes('https://aeiouvcode.github.io/micro-tools/move-out-settlement.html'),
        block.includes('Produced on: 2026-12-10'),
        /Date it arrived: \d{1,2} [A-Z][a-z]{2} \d{4}/.test(block),
        block.includes(`Amount paid back: ${claim.returnedText}`),
        block.includes('Conventions tried:') && METHODS.every((m) => block.includes(METHOD_INFO[m].name)),
        (block.match(/\(the stated convention\)/g) || []).length === 1 && block.includes(`${METHOD_INFO[claim.stated.method].name} ${claim.stated.netText} (the stated convention)`),
        block.includes(claimVerdictText(claim)),
        claim.stated.lines.every((line) => full.includes(line.label)),
    ];
    if (parts.every(Boolean)) p10Complete += 1;
    if (termsIn(block).length > 0) p10Terms += 1;
}
check('P10 every sampled claim statement is complete', p10Complete === 200, `${p10Complete} of 200`);
check('P10 and its claim block carries none of the 27 terms', p10Terms === 0, `${p10Terms} of 200`);

// ---------------------------------------------------------------- P11, determinism, and the hash mode
const hashCases = [];
let p11Same = 0;
for (let i = 0; i < 200; i += 1) {
    const input = base({ rent: String(5000 + Math.floor(rnd() * 95000)), deposit: String(20000 + Math.floor(rnd() * 200000)) });
    const net = Number(settlement(input).netMinor);
    const returned = ((net - 50000) / 100).toFixed(2);
    const once = statementText(claimComparison(input, { returned, returnedOn: '2026-04-02' }).stated, { claim: claimComparison(input, { returned, returnedOn: '2026-04-02' }), today: '2026-12-10' });
    const twice = statementText(claimComparison(input, { returned, returnedOn: '2026-04-02' }).stated, { claim: claimComparison(input, { returned, returnedOn: '2026-04-02' }), today: '2026-12-10' });
    if (once === twice) p11Same += 1;
    hashCases.push(once);
}
if (process.argv.includes('--hash')) {
    console.log(createHash('sha256').update(hashCases.join('\n')).digest('hex'));
    process.exit(0);
}
check('P11 the same input produces the same statement twice', p11Same === 200, `${p11Same} of 200`);

if (failures > 0) { console.log(`claim-crosscheck: ${failures} check(s) failed`); process.exit(1); }
console.log('claim-crosscheck: all checks passed');
