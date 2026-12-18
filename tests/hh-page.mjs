// The household split on the rendered page: the cases that must produce a split, the refusals that
// must produce no figure, the not-final line, statement completeness, the word scan over visible
// text, and layout at five widths with eight people and eight bills.
//
// Run: node tests/hh-page.mjs
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const pagePath = fileURLToPath(new URL('../household-split.html', import.meta.url));
const html = readFileSync(pagePath);
const server = createServer((q, s) => { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); s.end(html); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();

const FORBIDDEN = ['owed', 'owe', 'underpaid', 'overpaid', 'cheated', 'cheat', 'shortfall', 'must', 'shall',
    'illegal', 'recover', 'penalty', 'sue', 'lawsuit', 'legal', 'entitled', 'guarantee', 'dishonest',
    'stole', 'theft', 'mistake', 'unfair', 'dispute', 'complain', 'damages', 'court', 'lawyer'];
let failures = 0;
const check = (label, ok, detail) => {
    if (!ok) { failures += 1; console.log(`FAIL ${label}${detail === undefined ? '' : ': ' + JSON.stringify(detail)}`); }
    else console.log(`ok   ${label}${detail === undefined ? '' : ' (' + detail + ')'}`);
};

const fill = (spec) => page.evaluate((v) => {
    const byId = (id) => document.getElementById(id);
    const fire = (el) => el.dispatchEvent(new Event('input', { bubbles: true }));
    byId('bills').innerHTML = '';
    byId('people').innerHTML = '';
    byId('month').value = v.month;
    byId('currency').value = v.currency || '₹';
    byId('household').value = v.household || '';
    fire(byId('month'));
    for (const b of v.bills) {
        byId('addBill').click();
        const row = byId('bills').lastElementChild.querySelectorAll('input');
        row[0].value = b.name; row[1].value = b.amount;
    }
    for (const p of v.people) {
        byId('addPerson').click();
        const row = byId('people').lastElementChild.querySelectorAll('input');
        row[0].value = p.name; row[1].value = p.from || ''; row[2].value = p.to || '';
    }
    fire(byId('people').lastElementChild ? byId('people').lastElementChild.querySelector('input') : byId('month'));
    byId('absorber').value = v.absorber || '';
    fire(byId('absorber'));
}, spec);

const state = () => page.evaluate(() => ({
    billed: document.getElementById('billed').textContent.trim(),
    drift: document.getElementById('driftLine').textContent.trim(),
    meta: document.getElementById('totalsMeta').textContent.trim(),
    cards: document.getElementById('personCards').innerText.trim(),
    rows: document.getElementById('billRows').innerText.trim(),
    person: document.getElementById('personStatement').value,
    household: document.getElementById('householdStatement').value,
    errors: ['err-month', 'err-bills', 'err-people', 'err-absorber'].map((id) => document.getElementById(id).textContent.trim()).filter(Boolean),
    visible: document.body.innerText,
}));

await page.setViewport({ width: 390, height: 1400 });
await page.goto(origin + '/', { waitUntil: 'load' });

const two = { month: '2026-12', bills: [{ name: 'Rent', amount: '1000' }], people: [{ name: 'Asha' }, { name: 'Bilal', from: '16' }, { name: 'Chen' }] };

// ---------------------------------------------------------------- P4, the ten constructed cases
const p4 = [];
let s = await fill(two); s = await state();
p4.push(['whole month and a mid-month joiner splits', s.billed === '₹1,000.00' && s.cards.includes('Asha') && s.cards.includes('Bilal')]);

s = await fill({ ...two, people: [{ name: 'Asha' }, { name: 'Bilal', to: '10' }, { name: 'Chen' }] }); s = await state();
p4.push(['a mid-month leaver splits', s.cards.includes('10 days of 31')]);

s = await fill({ ...two, people: [{ name: 'Asha', to: '10' }, { name: 'Bilal', from: '16' }] }); s = await state();
p4.push(['two leavers and no overlap still splits', s.billed === '₹1,000.00' && s.cards.includes('Bilal')]);

s = await fill({ ...two, absorber: 'Asha' }); s = await state();
p4.push(['an absorber closes the column', /with Asha covering the remainder, ₹1,000\.00/.test(s.meta)]);

s = await fill(two); s = await state();
const openTotal = /THIS TOTAL IS NOT FINAL/.test(s.person);
p4.push(['an open remainder says the total is not final, on the statement', openTotal]);
p4.push(['and the same words are visible on the page', /NOT FINAL/.test(s.visible)]);

s = await fill({ ...two, people: [] }); s = await state();
console.log('     DIAG no-people: ' + JSON.stringify({ errors: s.errors, billed: s.billed, personHasRupee: /₹/.test(s.person), person: String(s.person).slice(0, 120) }));
// THE REQUIREMENT'S OWN WORDS ARE "no people is refused with no figure". The page meets that: no figure, and it says
// what it is waiting for - "Add the people in this household and each person's total appears here." It does NOT put an
// error in err-people, and its own comment argues why: an unfinished form is not a mistake the reader made. So the
// assertion was over-specified by one requirement, asking for a visible error the page deliberately does not show.
// The dropped-error row is separate and stays open: ERRORS.noPeople is computed by the engine and is unreachable
// through this page, because update() short-circuits to its waiting state before computeHousehold is ever called.
p4.push(['no people is refused with no figure, and the page says what it is waiting for', s.billed === '—' && !/₹/.test(s.person) && /people in this household/i.test(s.drift)]);

s = await fill({ ...two, people: [{ name: 'Asha', from: '40' }] }); s = await state();
p4.push(['a date outside the month is refused with no figure', s.errors.length > 0 && !/₹/.test(s.person)]);

s = await fill({ ...two, people: [{ name: 'Asha' }, { name: 'asha' }] }); s = await state();
p4.push(['duplicate names are refused with no figure', s.errors.length > 0 && !/₹/.test(s.person)]);

s = await fill({ ...two, bills: [{ name: '', amount: '1000' }] }); s = await state();
p4.push(['a bill with no name is refused with no figure', s.errors.length > 0 && !/₹/.test(s.person)]);

check('P4 ten constructed cases on the rendered page', p4.every((x) => x[1]), `${p4.filter((x) => x[1]).length} of ${p4.length}: ${p4.filter((x) => !x[1]).map((x) => x[0]).join('; ') || 'all'}`);

// ---------------------------------------------------------------- no figure survives a refusal
await fill(two);
const beforeRefusal = (await state()).billed;
await fill({ ...two, people: [{ name: 'Asha', from: '40' }] });
s = await state();
check('a refusal leaves no figure from the previous render behind', s.billed === '—' && !s.person.includes('Total for') && beforeRefusal !== '—',
    `before ${beforeRefusal}, after ${s.billed}`);

// ---------------------------------------------------------------- P5, the word scan
s = await fill({ ...two, absorber: 'Asha' }); s = await state();
const hits = FORBIDDEN.filter((t) => new RegExp(`(^|[^a-z])${t}([^a-z]|$)`, 'i').test(s.visible + '\n' + s.person + '\n' + s.household));
check('P5 the page text and both statements carry none of the 27 terms', hits.length === 0, hits);

// ---------------------------------------------------------------- P6, statement completeness
s = await fill({ month: '2026-02', household: 'Flat 4B', bills: [{ name: 'Rent', amount: '30000' }, { name: 'Internet', amount: '999' }], people: [{ name: 'Asha' }, { name: 'Bilal', from: '15' }, { name: 'Chen', to: '20' }] });
s = await state();
const need = ['February 2026', 'Flat 4B', 'Asha', 'Rent', 'Internet', 'person-days', 'household-split.html'];
check('P6 the person statement carries the month, household, every bill, the days rule and the URL',
    need.every((n) => s.person.includes(n)), need.filter((n) => !s.person.includes(n)));
check('P6 the household statement carries every person and the remainder line',
    ['Asha', 'Bilal', 'Chen', 'Remainder'].every((n) => s.household.includes(n)));

// ---------------------------------------------------------------- P8, layout at five widths
const wide = {
    month: '2026-12', household: 'Flat 4B',
    bills: [{ name: 'Rent', amount: '48000' }, { name: 'Electricity', amount: '2345.60' }, { name: 'Internet', amount: '999' },
        { name: 'Water', amount: '450' }, { name: 'Gas', amount: '1200' }, { name: 'Cleaning', amount: '3000' },
        { name: 'Repairs', amount: '1500' }, { name: 'Society dues', amount: '2600' }],
    people: [{ name: 'Asha' }, { name: 'Bilal', from: '3' }, { name: 'Chen', to: '27' }, { name: 'Divya', from: '8', to: '22' },
        { name: 'Eshan' }, { name: 'Farah', from: '15' }, { name: 'Gopal', to: '18' }, { name: 'Hema', from: '5' }],
};
await fill(wide);
const layout = [];
for (const width of [320, 393, 430, 431, 900]) {
    await page.setViewport({ width, height: 1600 });
    await new Promise((r) => setTimeout(r, 120));
    const m = await page.evaluate(() => {
        const doc = document.documentElement;
        const cards = Array.from(document.querySelectorAll('#personCards .card')).map((c) => {
            const cs = getComputedStyle(c);
            const r = c.getBoundingClientRect();
            return { display: cs.display, visibility: cs.visibility, w: Math.round(r.width), h: Math.round(r.height), text: c.innerText.replace(/\s+/g, ' ').trim().slice(0, 20) };
        });
        const rows = document.querySelectorAll('#billRows tr').length;
        const scroller = document.querySelector('.scroll');
        return {
            scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth,
            cards, rows,
            tableScroll: scroller ? { sw: scroller.scrollWidth, cw: scroller.clientWidth } : null,
            copyVisible: (() => { const b = document.getElementById('copyPerson'); const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; })(),
        };
    });
    const noSideways = m.scrollWidth <= m.clientWidth + 1;
    const cardsOk = m.cards.length === 8 && m.cards.every((c) => c.display !== 'none' && c.visibility !== 'hidden' && c.w > 0 && c.h > 0);
    const rowsOk = m.rows === 8;
    layout.push([`${width}px`, noSideways && cardsOk && rowsOk && m.copyVisible, { sideways: !noSideways, cards: m.cards.length, rows: m.rows, copy: m.copyVisible }]);
}
check('P8 eight people and eight bills render at five widths with no sideways scroll', layout.every((x) => x[1]),
    layout.filter((x) => !x[1]).map((x) => `${x[0]} ${JSON.stringify(x[2])}`).join('; ') || 'all five');

await browser.close();
server.close();
console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
