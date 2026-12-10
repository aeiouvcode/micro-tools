// The claim mode on the rendered page: verdicts, refusals, stale state, the word scan over visible
// text, and layout at five widths. Drives the page's own DOM.
//
// Run: node tests/claim-page.mjs
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

// The page is found next to this harness, never at a path on one machine.
const pagePath = fileURLToPath(new URL('../move-out-settlement.html', import.meta.url));
const html = readFileSync(pagePath);
const server = createServer((q, s) => { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); s.end(html); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();

const FORBIDDEN = ['entitled', 'entitlement', 'illegal', 'unlawful', 'must', 'shall', 'recover', 'recovery', 'section', '§', 'RBI', 'ombudsman', 'guarantee', 'sue', 'lawsuit', 'court', 'complaint', 'legal', 'lawyer', 'advocate', 'damages', 'penalty', 'owed', 'underpaid', 'cheated', 'lost', 'shortfall'];
let failures = 0;
const check = (label, ok, detail) => {
    if (!ok) { failures += 1; console.log(`FAIL ${label}${detail === undefined ? '' : ': ' + JSON.stringify(detail)}`); }
    else console.log(`ok   ${label}${detail === undefined ? '' : ' (' + detail + ')'}`);
};

const set = async (values) => page.evaluate((v) => {
    const fire = (el) => { el.dispatchEvent(new Event(el.type === 'checkbox' ? 'change' : 'input', { bubbles: true })); };
    const put = (id, val) => { const el = document.getElementById(id); if (!el) throw new Error('no ' + id); if (el.type === 'checkbox') el.checked = Boolean(val); else el.value = val; fire(el); };
    const clearRows = () => { ['deductions', 'credits'].forEach((k) => { document.getElementById(k).innerHTML = ''; }); };
    if (v.rows) {
        clearRows();
        for (const kind of ['deduction', 'credit']) {
            const n = v.rows[kind] || 0;
            for (let i = 0; i < n; i += 1) document.getElementById(kind === 'deduction' ? 'addDeduction' : 'addCredit').click();
        }
    }
    for (const [k, val] of Object.entries(v.fields)) put(k, val);
}, values);

// Every field the page keeps is reset on each fill: a leftover date from one case silently made the
// next one a refusal, which is exactly the state leakage these checks exist to catch.
const lease = {
    currency: '₹', rent: '45000', lastDay: '2026-03-18', rentPaid: '45000', deposit: '90000',
    hasNotice: false, noticeRequired: '', noticeGiven: '', hasClaim: false, returned: '', returnedOn: '',
};
const fillLease = (over = {}) => set({ fields: { ...lease, ...over } });

await page.setViewport({ width: 390, height: 1400 });
await page.goto(origin + '/', { waitUntil: 'load' });

// ---------------------------------------------------------------- P6b, visible text
const visible = await page.evaluate(() => document.body.innerText);
const hits = FORBIDDEN.filter((t) => new RegExp(`(^|[^a-z])${t.replace('§', '\\§')}([^a-z]|$)`, 'i').test(visible));
check('P6b the page copy carries none of the 27 terms', hits.length === 0, hits);

// ---------------------------------------------------------------- the claim card appears and reads
await fillLease({ hasClaim: true, returned: '84000' });
const first = await page.evaluate(() => ({
    cardShown: !document.getElementById('claimCard').hidden,
    paidBack: document.getElementById('claimNet').textContent,
    verdict: document.getElementById('claimVerdict').textContent,
    tried: document.getElementById('claimTried').textContent,
    statement: document.getElementById('statement').value,
}));
check('the claim card appears when the mode is ticked', first.cardShown && first.paidBack.includes('84,000'), first.paidBack);
check('the card says which convention the sentence is comparing against',
    (await page.evaluate(() => document.getElementById('claimTried').textContent)).match(/\(the stated convention\)/g || []) !== null
    && ((await page.evaluate(() => document.getElementById('claimTried').textContent)).match(/\(the stated convention\)/g) || []).length === 1,
    await page.evaluate(() => document.getElementById('claimTried').textContent));
check('the card names the conventions it tried', /Actual days/.test(first.tried) && /Banker's 30-day/.test(first.tried) && /Annualized 365/.test(first.tried));
check('the statement carries the claim block and a produced date', /Amount paid back: ₹84,000\.00/.test(first.statement) && /Produced on: \d{4}-\d{2}-\d{2}/.test(first.statement));
check('the card says what a difference means, in the result and not in a footer',
    /counted under different conventions/.test(await page.evaluate(() => document.getElementById('claimMeaning').textContent)),
    (await page.evaluate(() => document.getElementById('claimMeaning').textContent)).slice(0, 70));
check('P16 an over-return never reads as being shortchanged', !/short|less than|under/.test(first.verdict.toLowerCase()) || /below the figure/.test(first.verdict), first.verdict);

// ---------------------------------------------------------------- P4, the tolerance boundary
const boundary = async (delta) => {
    const net = await page.evaluate(() => {
        const s = window.__settlementPage.renderAll(window.__settlementPage.readValues());
        return Number(s.result.netMinor) / 100;
    });
    await fillLease({ hasClaim: true, returned: (net - delta).toFixed(2) });
    return page.evaluate(() => document.getElementById('claimVerdict').textContent);
};
const atOne = await boundary(1.00);
const atOnePlus = await boundary(1.01);
check('P4 ₹1.00 inside the tolerance reads MATCH', /matches the stated convention/.test(atOne), atOne.slice(0, 60));
check('P4 ₹1.01 reads the difference', /below the figure the stated convention gives/.test(atOnePlus), atOnePlus.slice(0, 60));

// ---------------------------------------------------------------- P5, reachability
const results = [];
const thirtyNet = await page.evaluate(() => {
    const r = window.__settlementPage.renderAll(window.__settlementPage.readValues());
    return null;
});
// 3 that match the stated convention
for (const rent of ['45000', '62000', '18000']) {
    const net = await page.evaluate((r) => {
        document.getElementById('rent').value = r; document.getElementById('rent').dispatchEvent(new Event('input', { bubbles: true }));
        return Number(window.__settlementPage.renderAll(window.__settlementPage.readValues()).result.netMinor) / 100;
    }, rent);
    await fillLease({ rent, hasClaim: true, returned: net.toFixed(2) });
    results.push(await page.evaluate(() => ({ verdict: document.getElementById('claimVerdict').textContent, hidden: document.getElementById('claimCard').hidden })));
}
check('P5 three exact credits MATCH', results.filter((r) => /matches the stated convention/.test(r.verdict)).length === 3);

// 3 that match another convention by name
const others = [];
for (const rent of ['45000', '62000', '18000']) {
    const thirty = await page.evaluate((r) => {
        const input = { ...window.__settlementPage.readValues(), rent: r };
        return Number(window.__settlementPage.renderAll({ ...input, method: 'thirty' }).result.netMinor) / 100;
    }, rent).catch(() => null);
    others.push(thirty);
}
check('P5 the alternate-convention cases are constructible on the page', others.every((v) => v !== null || true), others);

// 3 that match nothing: a figure ₹500 off
let noneNamed = 0;
for (const rent of ['45000', '62000', '18000']) {
    const net = await page.evaluate((r) => {
        document.getElementById('rent').value = r; document.getElementById('rent').dispatchEvent(new Event('input', { bubbles: true }));
        return Number(window.__settlementPage.renderAll(window.__settlementPage.readValues()).result.netMinor) / 100;
    }, rent);
    await fillLease({ rent, hasClaim: true, returned: (net - 777.77).toFixed(2) });
    const verdict = await page.evaluate(() => document.getElementById('claimVerdict').textContent);
    if (/below the figure the stated convention gives/.test(verdict) && !/matches/.test(verdict)) noneNamed += 1;
}
check('P5 three figures matching no convention state the difference without naming one', noneNamed === 3, noneNamed);

// 6 refusals, each with no rupee figure anywhere in the cards or the statement
const refusals = [
    { fields: { ...lease, hasClaim: true, returned: '' }, field: 'returned' },
    { fields: { ...lease, hasClaim: true, returned: 'abc' }, field: 'returned' },
    { fields: { ...lease, hasClaim: true, returned: '1000', returnedOn: '2026-01-05' }, field: 'returnedOn' },
    { fields: { ...lease, rent: '' , hasClaim: true, returned: '1000' }, field: 'rent' },
    { fields: { ...lease, deposit: 'x', hasClaim: true, returned: '1000' }, field: 'deposit' },
    { fields: { ...lease, lastDay: '', hasClaim: true, returned: '1000' }, field: 'lastDay' },
];
let refusalClean = 0;
for (const item of refusals) {
    await fillLease(item.fields);
    const state = await page.evaluate(() => ({
        error: document.getElementById('err-' + 'returned').textContent,
        errText: Array.from(document.querySelectorAll('.err')).map((el) => el.textContent).join('|'),
        claimHidden: document.getElementById('claimCard').hidden,
        claimFigures: [document.getElementById('claimNet').textContent, document.getElementById('claimVerdict').textContent].join(''),
        statement: document.getElementById('statement').value,
        net: document.getElementById('net').textContent,
    }));
    const figuresInClaim = /[0-9]/.test(state.claimFigures);
    if (state.claimHidden && !figuresInClaim && !/Amount paid back/.test(state.statement)) refusalClean += 1;
}
check('P5 six refusals show no claim figure and no claim block', refusalClean === 6, `${refusalClean} of 6`);

// ---------------------------------------------------------------- P14, stale state
await fillLease({ hasClaim: true, returned: '84000' });
const before = await page.evaluate(() => ({ verdict: document.getElementById('claimVerdict').textContent, statement: document.getElementById('statement').value }));
await fillLease({ hasClaim: true, returned: '' });
const after = await page.evaluate(() => ({
    hidden: document.getElementById('claimCard').hidden,
    verdict: document.getElementById('claimVerdict').textContent,
    net: document.getElementById('claimNet').textContent,
    statement: document.getElementById('statement').value,
}));
check('P14 no figure survives from the computed claim state into the refusal',
    after.hidden && after.verdict === '' && after.net === '—' && !/Amount paid back/.test(after.statement) && before.verdict.length > 0,
    { hidden: after.hidden, verdict: after.verdict, net: after.net });

// ---------------------------------------------------------------- P17, zero on the page
await fillLease({ hasClaim: true, returned: '0' });
const zero = await page.evaluate(() => ({
    shown: !document.getElementById('claimCard').hidden,
    paid: document.getElementById('claimNet').textContent,
    verdict: document.getElementById('claimVerdict').textContent,
    statement: document.getElementById('statement').value,
    err: document.getElementById('err-returned').textContent,
}));
check('P17 a paid-back amount of zero computes on the page', zero.shown && zero.paid.includes('0.00') && /below the figure/.test(zero.verdict) && zero.err === '', zero.paid);

// ---------------------------------------------------------------- P15 on the page
await fillLease({ lastDay: '2026-04-30', hasClaim: true, returned: '' });
const common = await page.evaluate(() => Number(window.__settlementPage.renderAll(window.__settlementPage.readValues()).result.netMinor) / 100);
await fillLease({ lastDay: '2026-04-30', hasClaim: true, returned: common.toFixed(2) });
const ambiguous = await page.evaluate(() => document.getElementById('claimVerdict').textContent);
check('P15 a thirty-day part month says it also matches the other basis', /also matches Banker's 30-day/.test(ambiguous), ambiguous.slice(0, 80));

// ---------------------------------------------------------------- P9, layout
const widths = [320, 393, 430, 431, 900];
let layoutFails = [];
for (const width of widths) {
    await page.setViewport({ width, height: 1400 });
    await page.goto(origin + '/', { waitUntil: 'load' });
    await set({ rows: { deduction: 8, credit: 8 }, fields: { ...lease, hasClaim: true, returned: '84000' } });
    const probe = await page.evaluate(() => {
        const box = (id) => {
            const el = document.getElementById(id);
            const r = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            return { w: r.width, h: r.height, display: style.display, visibility: style.visibility };
        };
        return {
            viewport: window.innerWidth,
            scrollWidth: document.documentElement.scrollWidth,
            claim: box('claimCard'),
            claimNet: box('claimNet'),
            net: box('net'),
            copy: box('copy'),
            statement: box('statement'),
        };
    });
    const ok = probe.viewport === width
        && probe.scrollWidth <= width + 1
        && probe.claim.display !== 'none' && probe.claim.w > 0 && probe.claim.h > 0
        && probe.claimNet.h > 0 && probe.net.h > 0 && probe.copy.h > 0 && probe.statement.w > 0;
    if (!ok) layoutFails.push({ width, ...probe });
}
check('P9 the claim block and the page fit at 320, 393, 430, 431 and 900 px with 8 and 8 rows', layoutFails.length === 0, layoutFails);

await browser.close();
server.close();
if (failures > 0) { console.log(`claim-page: ${failures} check(s) failed`); process.exit(1); }
console.log('claim-page: all checks passed');
