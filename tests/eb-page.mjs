// The electricity bill check on the rendered page: the five verdict cases, the refusals, the word
// scan, the statement, and layout at five widths with six slabs and eight other charges.
//
// Run: node tests/eb-page.mjs
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const pagePath = fileURLToPath(new URL('../electricity-bill-check.html', import.meta.url));
const html = readFileSync(pagePath);
const server = createServer((q, s) => { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); s.end(html); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();

const FORBIDDEN = ['overcharged', 'overcharge', 'cheated', 'cheat', 'shortfall', 'must', 'shall', 'illegal',
    'recover', 'penalty', 'sue', 'lawsuit', 'legal', 'entitled', 'guarantee', 'dishonest', 'stole', 'theft',
    'wrong', 'unfair', 'dispute', 'complain', 'damages', 'court', 'lawyer', 'fraud', 'error'];
let failures = 0;
const check = (label, ok, detail) => {
    if (!ok) { failures += 1; console.log(`FAIL ${label}${detail === undefined ? '' : ': ' + JSON.stringify(detail)}`); }
    else console.log(`ok   ${label}${detail === undefined ? '' : ' (' + detail + ')'}`);
};

const fill = (spec) => page.evaluate((v) => {
    const byId = (id) => document.getElementById(id);
    const fire = (el) => el.dispatchEvent(new Event('input', { bubbles: true }));
    byId('slabs').innerHTML = '';
    byId('others').innerHTML = '';
    const put = (id, val) => { const el = byId(id); el.value = val; fire(el); };
    put('month', v.month || '2026-11');
    put('currency', v.currency || '₹');
    put('provider', v.provider || '');
    put('units', v.units == null ? '350' : v.units);
    put('printed', v.printed == null ? '' : v.printed);
    put('fixed', v.fixed == null ? '' : v.fixed);
    put('multiplier', v.multiplier == null ? '' : v.multiplier);
    put('prorataDays', v.prorataDays == null ? '' : v.prorataDays);
    put('duty', v.duty == null ? '' : v.duty);
    put('dutyBase', v.dutyBase || 'energyFixed');
    for (const s of v.slabs) {
        byId('addSlab').click();
        const r = byId('slabs').lastElementChild.querySelectorAll('input');
        r[0].value = s.upTo || ''; r[1].value = s.rate || '';
    }
    for (const o of v.others || []) {
        byId('addOther').click();
        const r = byId('others').lastElementChild.querySelectorAll('input');
        r[0].value = o.name; r[1].value = o.amount;
    }
    fire(byId('month'));
}, spec);

const state = () => page.evaluate(() => ({
    verdict: document.getElementById('verdict').textContent.trim(),
    kind: document.getElementById('verdict').getAttribute('data-kind'),
    line: document.getElementById('verdictLine').textContent.trim(),
    meta: document.getElementById('verdictMeta').textContent.trim(),
    rows: document.getElementById('lines').innerText.trim(),
    statement: document.getElementById('statement').value,
    errors: ['err-month', 'err-units', 'err-printed', 'err-slabs', 'err-others', 'err-fixed', 'err-multiplier', 'err-prorataDays', 'err-duty']
        .map((id) => document.getElementById(id).textContent.trim()).filter(Boolean),
    visible: document.body.innerText,
}));

await page.setViewport({ width: 390, height: 1600 });
await page.goto(origin + '/', { waitUntil: 'load' });

const base = { month: '2026-11', units: '350', printed: '2,365.50', fixed: '150', duty: '5', dutyBase: 'energyFixed',
    slabs: [{ upTo: '100', rate: '4.50' }, { upTo: '300', rate: '6.20' }, { upTo: '', rate: '7.40' }],
    others: [{ name: 'Fuel surcharge', amount: '45' }] };

// ---------------------------------------------------------------- P3, the five verdict cases
const p3 = [];
let s = await fill(base); s = await state();
p3.push(['MATCH when the lines land on the printed total', s.verdict === 'MATCH' && s.kind === 'match' && s.meta.includes('₹2,365.50')]);

// The direction word describes where the lines sit against the printed total: a bill printed above
// the lines puts the lines below it.
s = await fill({ ...base, printed: '2,500' }); s = await state();
p3.push(['DIFFERS with the direction when the bill printed more than the lines', s.verdict === 'DIFFERS' && /below/.test(s.line) && s.kind === 'differs']);

s = await fill({ ...base, printed: '2,300' }); s = await state();
p3.push(['DIFFERS with the direction when the bill printed less than the lines', s.verdict === 'DIFFERS' && /above/.test(s.line)]);

s = await fill({ ...base, printed: '2,366.20' }); s = await state();
p3.push(['a difference inside one rupee is called rounding, not a difference', s.verdict === 'MATCH' && /rounding/i.test(s.line)]);

s = await fill({ ...base, slabs: [{ upTo: '100', rate: '' }, { upTo: '', rate: '7' }] }); s = await state();
p3.push(['a missing rate is refused with no figure', s.errors.length > 0 && s.verdict === '—' && !/₹/.test(s.statement)]);

check('P3 the five verdict cases on the rendered page', p3.every((x) => x[1]),
    `${p3.filter((x) => x[1]).length} of ${p3.length}: ${p3.filter((x) => !x[1]).map((x) => x[0]).join('; ') || 'all'}`);

// ---------------------------------------------------------------- no figure survives a refusal
await fill(base);
const before = (await state()).meta;
await fill({ ...base, units: '' });
s = await state();
check('a refusal leaves no figure from the previous render behind', s.verdict === '—' && s.meta === '' && s.statement === '' && before !== '',
    `before "${before.slice(0, 24)}", after "${s.meta}"`);

// ---------------------------------------------------------------- the word scan
s = await fill({ ...base, printed: '2,500' }); s = await state();
const hits = FORBIDDEN.filter((t) => new RegExp(`(^|[^a-z])${t}([^a-z]|$)`, 'i').test(s.visible + '\n' + s.statement));
check('P4 the page text and the statement carry none of the 27 terms', hits.length === 0, hits);

// ---------------------------------------------------------------- statement completeness
s = await fill({ ...base, provider: 'State electricity board', printed: '2,500' }); s = await state();
const need = ['November 2026', 'State electricity board', '350', '₹2,365.50', '₹2,500.00', 'DIFFERS',
    'convention this page cannot see', 'electricity-bill-check.html'];
check('P5 the statement carries the month, provider, units, both totals, the verdict, the convention note and the URL',
    need.every((n) => s.statement.includes(n)), need.filter((n) => !s.statement.includes(n)));

// ---------------------------------------------------------------- P7, layout at five widths
const wide = {
    month: '2026-11', units: '1,240', printed: '9,999', fixed: '310', duty: '7.5', dutyBase: 'energyFixed',
    multiplier: '1', prorataDays: '15',
    slabs: [{ upTo: '100', rate: '4.50' }, { upTo: '200', rate: '5.10' }, { upTo: '300', rate: '6.20' },
        { upTo: '500', rate: '7.40' }, { upTo: '800', rate: '8.10' }, { upTo: '', rate: '9.20' }],
    others: [{ name: 'Fuel surcharge', amount: '45' }, { name: 'Meter rent', amount: '30' }, { name: 'Duty arrears', amount: '120' },
        { name: 'FPPCA', amount: '88.40' }, { name: 'Street light', amount: '12' }, { name: 'Solar cess', amount: '9.50' },
        { name: 'Arrears', amount: '0' }, { name: 'Adjustment', amount: '-10' }],
};
await fill(wide);
const layout = [];
for (const width of [320, 393, 430, 431, 900]) {
    await page.setViewport({ width, height: 1800 });
    await new Promise((r) => setTimeout(r, 120));
    const m = await page.evaluate(() => {
        const doc = document.documentElement;
        const rows = document.querySelectorAll('#lines tr').length;
        const v = document.getElementById('verdict');
        const cs = getComputedStyle(v);
        const r = v.getBoundingClientRect();
        const scroller = document.querySelector('.scroll');
        return {
            scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth, rows,
            verdict: { text: v.textContent.trim(), display: cs.display, visibility: cs.visibility, w: Math.round(r.width), h: Math.round(r.height) },
            tableScroll: scroller ? { sw: scroller.scrollWidth, cw: scroller.clientWidth } : null,
            copyVisible: (() => { const b = document.getElementById('copy'); const bb = b.getBoundingClientRect(); return bb.width > 0 && bb.height > 0; })(),
        };
    });
    const ok = m.scrollWidth <= m.clientWidth + 1 && m.rows >= 12 && m.verdict.w > 0 && m.verdict.h > 0
        && m.verdict.visibility !== 'hidden' && m.copyVisible;
    layout.push([`${width}px`, ok, { sideways: m.scrollWidth > m.clientWidth + 1, rows: m.rows, verdict: m.verdict.text, copy: m.copyVisible }]);
}
check('P7 six slabs and eight other charges render at five widths with no sideways scroll', layout.every((x) => x[1]),
    layout.filter((x) => !x[1]).map((x) => `${x[0]} ${JSON.stringify(x[2])}`).join('; ') || 'all five');

await browser.close();
server.close();
console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
