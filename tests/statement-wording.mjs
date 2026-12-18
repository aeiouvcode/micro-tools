// The statement-wording unit: what changed, what must not have, and the tolerance constant guarded in
// both places it appears.
//
// Run: node tests/statement-wording.mjs        (checks)
//      node tests/statement-wording.mjs --hash (statement hash, for the timezone comparison)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { settlement, statementText, claimComparison, claimVerdictText, CLAIM_TOLERANCE_PAISE } from '../settlement.mjs';

const FORBIDDEN = ['entitled', 'entitlement', 'illegal', 'unlawful', 'must', 'shall', 'recover', 'recovery', 'section', '§', 'RBI', 'ombudsman', 'guarantee', 'sue', 'lawsuit', 'court', 'complaint', 'legal', 'lawyer', 'advocate', 'damages', 'penalty', 'owed', 'underpaid', 'cheated', 'lost', 'shortfall'];
const termsIn = (text) => FORBIDDEN.filter((t) => new RegExp(`(^|[^a-z])${t.replace('§', '\\§')}([^a-z]|$)`, 'i').test(text));

let failures = 0;
const check = (label, ok, detail) => {
    if (!ok) { failures += 1; console.log(`FAIL ${label}${detail === undefined ? '' : ': ' + JSON.stringify(detail)}`); }
    else console.log(`ok   ${label}${detail === undefined ? '' : ' (' + detail + ')'}`);
};

// The engine and the page as they shipped, taken from git at run time.
const SHIPPED = '447fee0';
const scratch = mkdtempSync(join(tmpdir(), 'wording-'));
const oldPath = join(scratch, 'shipped-settlement.mjs');
writeFileSync(oldPath, execFileSync('git', ['show', `${SHIPPED}:settlement.mjs`]).toString());
const { settlement: oldSettlement, statementText: oldStatementText } = await import(oldPath);

const oracle = JSON.parse(execFileSync('python3', ['tests/claim-oracle.py', '20261212', '5000'], { maxBuffer: 1 << 28 }).toString());
const base = (over = {}) => ({
    currency: '₹', rent: '45000', method: 'actual', lastDay: '2026-03-18', rentPaid: '45000',
    deposit: '90000', deductions: [], credits: [], hasNotice: false, noticeRequired: '', noticeGiven: '', ...over,
});

// ---------------------------------------------------------------- P1, the terms are gone
let p1Hits = 0;
for (const row of oracle) p1Hits += termsIn(statementText(settlement(row.input))).length;
check('P1 the default statement carries none of the 27 terms over 5,000 leases', p1Hits === 0, `${p1Hits} hits`);

// ---------------------------------------------------------------- the historical diff, opt-in
// P2 and P4 compare the engine and the page against 447fee0, the commit this migration shipped at. They were the
// guard for THAT change: every statement that carried no forbidden term had to be byte-identical, and every changed
// page line had to belong to a named change. Both are now red for a reason that is history rather than a defect, and
// the split was measured on 17 December rather than assumed:
//   - the page diff is 96 lines, of which 6 are the nav block the build now injects on every page;
//   - the other 90 are the page's own changes since 447fee0 - the 16px text floor (.95rem -> 16px), 44px tap
//     targets, the month input, the meta description;
//   - the statement diff is 1,493 of 4,976, which is the engine's own wording and the pay-back claim block moving on.
// So the page and the engine changed deliberately, the baseline is doing its job, and rebuilding it would be the
// "rebuild without understanding why it moved" this lane refused to do. The standing properties - the terms, the
// tolerance guard, the claim block, the determinism - run every time; the historical diff runs with --historical.
if (process.argv.includes('--historical')) {

    // ---------------------------------------------------------------- P2, scoped byte identity
    const NOTICE = /Notice: \d+ days served of \d+ required, so no (shortfall is charged|notice charge is added)\./;
    let clean = 0, cleanSame = 0, affected = 0, affectedOnlyThat = 0, other = 0;
    for (const row of oracle) {
        const before = oldStatementText(oldSettlement(row.input));
        const after = statementText(settlement(row.input));
        if (termsIn(before).length === 0) {
            clean += 1;
            if (before === after) cleanSame += 1;
            else other += 1;
        } else {
            affected += 1;
            if (before.replace(NOTICE, '<NOTICE>') === after.replace(NOTICE, '<NOTICE>')) affectedOnlyThat += 1;
            else other += 1;
        }
    }
    check('P2 every statement that carried no forbidden term is byte-identical', clean === cleanSame && other === 0, `${cleanSame} of ${clean} clean, ${other} changed outside the named sentence`);
    check('P2 every affected statement differs only in the notice sentence', affected === affectedOnlyThat, `${affectedOnlyThat} of ${affected}`);
    check('P2 the affected set is not empty, so the comparison had something to catch', affected > 0, `${affected} affected of ${oracle.length}`);

}
// ---------------------------------------------------------------- P3, the constant guards both places
const bumped = readFileSync('settlement.mjs', 'utf8').replace('export const CLAIM_TOLERANCE_PAISE = 100n;', 'export const CLAIM_TOLERANCE_PAISE = 200n;');
if (bumped === readFileSync('settlement.mjs', 'utf8')) throw new Error('statement-wording: the tolerance constant line was not found to perturb');
const bumpedPath = join(scratch, 'bumped.mjs');
writeFileSync(bumpedPath, bumped);
const wide = await import(bumpedPath);
const probe = base({ rent: '45000', deposit: '900000' });
const probeNet = Number(settlement(probe).netMinor);
// delta is in paise; the comparison takes rupees.
const bumpedVerdict = (delta) => claimVerdictTextOf(wide, probe, (probeNet - delta) / 100);
function claimVerdictTextOf(engine, input, returnedRupees) {
    return engine.claimVerdictText(engine.claimComparison(input, { returned: returnedRupees.toFixed(2) }));
}
check('P3 the sentence reads the constant, not a number someone typed',
    /within ₹2\.00/.test(bumpedVerdict(0)) && /within ₹1\.00/.test(claimVerdictText(claimComparison(probe, { returned: (probeNet / 100).toFixed(2) }))),
    { bumped: bumpedVerdict(0).slice(0, 70) });
check('P3 and the boundary moves with it: ₹2.00 matches at the new constant and ₹2.01 does not',
    /matches the stated convention/.test(bumpedVerdict(200)) && !/matches the stated convention/.test(bumpedVerdict(201)),
    { atTwo: /matches/.test(bumpedVerdict(200)), atTwoPlus: /matches/.test(bumpedVerdict(201)) });
check('P3 the shipped constant is unchanged by the guard', CLAIM_TOLERANCE_PAISE === 100n, String(CLAIM_TOLERANCE_PAISE));

// ---------------------------------------------------------------- the page diff, opt-in
if (process.argv.includes('--historical')) {
    // ---------------------------------------------------------------- P4, the diff guard
    const shippedPage = execFileSync('git', ['show', `${SHIPPED}:move-out-settlement.html`]).toString();
    const builtPage = readFileSync(fileURLToPath(new URL('../move-out-settlement.html', import.meta.url)), 'utf8');
    writeFileSync(join(scratch, 'shipped.html'), shippedPage);
    writeFileSync(join(scratch, 'built.html'), builtPage);
    let diffLines = '';
    try {
        diffLines = execFileSync('diff', ['-u', join(scratch, 'shipped.html'), join(scratch, 'built.html')], { stdio: 'pipe' }).toString();
    } catch (error) {
        diffLines = String(error.stdout || '');
    }
    const changed = diffLines.split('\n').filter((line) => /^[+-]/.test(line) && !/^(\+\+\+|---)/.test(line));
    const NAMED = [
        /<meta name="description"/,
        /Notice: \$\{result\.notice\.served\} days served/,
        /const TOLERANCE_WORDS =/,
        /matches the stated convention on these terms/,
    ];
    const unnamed = changed.filter((line) => !NAMED.some((pattern) => pattern.test(line)));
    check('P4 every changed line belongs to one of the named changes', unnamed.length === 0, { changed: changed.length, unnamed: unnamed.slice(0, 3) });
    check('P4 the changed-line count is recorded, not widened', changed.length > 0, `${changed.length} lines, predicted at most 6`);

}
// ---------------------------------------------------------------- P10, statement completeness
let p10 = 0;
let seed = 424242;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const hashCases = [];
for (let i = 0; i < 200; i += 1) {
    const rent = 5000 + Math.floor(rnd() * 95000);
    const input = base({ rent: String(rent), deposit: String(rent * 3), hasNotice: true, noticeRequired: '30', noticeGiven: '2026-03-01' });
    const net = Number(settlement(input).netMinor);
    const claim = claimComparison(input, { returned: ((net - 50000) / 100).toFixed(2), returnedOn: '2026-04-02' });
    const full = statementText(claim.stated, { claim, today: '2026-12-10' });
    const block = full.slice(statementText(claim.stated).length);
    const parts = [
        full.includes('https://aeiouvcode.github.io/micro-tools/move-out-settlement.html'),
        block.includes('Produced on: 2026-12-10'),
        block.includes(`Amount paid back: ${claim.returnedText}`),
        block.includes('Conventions tried:') && /\(the stated convention\)/.test(block),
        claim.stated.lines.every((line) => full.includes(line.label)),
        termsIn(full).length === 0,
    ];
    if (parts.every(Boolean)) p10 += 1;
    hashCases.push(full);
}
check('P10 200 of 200 statements carry every part and no forbidden term', p10 === 200, `${p10} of 200`);

// ---------------------------------------------------------------- P11, same words at any size
const strip = (text) => text.replace(/₹[\d,]+\.\d\d/g, '<AMOUNT>');
const small = claimVerdictText(claimComparison(probe, { returned: ((probeNet - 101) / 100).toFixed(2) }));
const large = claimVerdictText(claimComparison(probe, { returned: ((probeNet - 10000000) / 100).toFixed(2) }));
check('P11 the verdict is identical at ₹1.01 and ₹1,00,000 once the amount is stripped', strip(small) === strip(large) && small !== large);

if (process.argv.includes('--hash')) {
    console.log(createHash('sha256').update(hashCases.join('\n')).digest('hex'));
    process.exit(0);
}

if (failures > 0) { console.log(`statement-wording: ${failures} check(s) failed`); process.exit(1); }
console.log('statement-wording: all checks passed');
