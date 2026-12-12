// The payslip deduction check on the rendered page: the six verdict cases, the totals check with its
// one-rupee perturbation, the refusals, the word scan with its control, the statement and its basis,
// digit grouping, and layout at five widths with eight deduction lines.
//
// Run: node tests/ps-page.mjs
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const pagePath = fileURLToPath(new URL('../payslip-deduction-check.html', import.meta.url));
const html = readFileSync(pagePath);
const server = createServer((q, s) => { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); s.end(html); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
// A throw inside the repaint leaves the previous verdict, table and statement on screen, so a state that
// throws looks exactly like a state that rendered. The page must not throw in any state this suite
// exercises: that is the general form of the defect the net-pay check found, and it is cheap to assert here
// because every case already runs through the same page.
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));

const FORBIDDEN = ['overcharged', 'overcharge', 'cheated', 'cheat', 'shortfall', 'must', 'shall', 'illegal',
    'recover', 'penalty', 'sue', 'lawsuit', 'legal', 'entitled', 'guarantee', 'dishonest', 'stole', 'theft',
    'wrong', 'unfair', 'dispute', 'complain', 'damages', 'court', 'lawyer', 'fraud', 'error'];
const CLAIMS = ['correct', 'correctly', 'accurate', 'right', 'legal', 'law', 'compliant', 'guarantee', 'entitled'];

let failures = 0;
const check = (label, ok, detail) => {
    if (!ok) { failures += 1; console.log(`FAIL ${label}${detail === undefined ? '' : ': ' + JSON.stringify(detail)}`); }
    else console.log(`ok   ${label}${detail === undefined ? '' : ' (' + detail + ')'}`);
};

const fill = (spec) => page.evaluate((v) => {
    const byId = (id) => document.getElementById(id);
    const fire = (el) => el.dispatchEvent(new Event('input', { bubbles: true }));
    byId('others').innerHTML = '';
    const put = (id, val) => { const el = byId(id); el.value = val == null ? '' : val; fire(el); };
    put('month', v.month || '2026-11');
    put('currency', v.currency || '₹');
    put('employer', v.employer || '');
    put('gross', v.gross == null ? '40000' : v.gross);
    put('base', v.base == null ? '30000' : v.base);
    put('pfRate', v.pfRate == null ? '12' : v.pfRate);
    put('pfCeiling', v.pfCeiling == null ? '15000' : v.pfCeiling);
    put('pfRounding', v.pfRounding || 'nearest');
    put('epsRate', v.epsRate == null ? '8.33' : v.epsRate);
    put('epsCap', v.epsCap == null ? '1250' : v.epsCap);
    put('esiWages', v.esiWages == null ? '' : v.esiWages);
    put('esiRate', v.esiRate == null ? '0.75' : v.esiRate);
    put('esiCeiling', v.esiCeiling == null ? '21000' : v.esiCeiling);
    put('esiRounding', v.esiRounding || 'up');
    put('empPfRate', v.empPfRate == null ? '12' : v.empPfRate);
    put('edliRate', v.edliRate == null ? '0.5' : v.edliRate);
    put('adminRate', v.adminRate == null ? '0.5' : v.adminRate);
    put('empEsiRate', v.empEsiRate == null ? '3.25' : v.empEsiRate);
    put('printedPf', v.printedPf == null ? '' : v.printedPf);
    put('printedEsi', v.printedEsi == null ? '' : v.printedEsi);
    put('printedEmpPf', v.printedEmpPf == null ? '' : v.printedEmpPf);
    put('printedTotal', v.printedTotal == null ? '' : v.printedTotal);
    put('printedNet', v.printedNet == null ? '' : v.printedNet);
    for (const o of v.others || []) {
        byId('addOther').click();
        const r = byId('others').lastElementChild.querySelectorAll('input');
        r[0].value = o.name; r[1].value = o.amount;
    }
    fire(byId('printedPf'));
}, spec);

const state = () => page.evaluate(() => ({
    verdict: document.getElementById('verdict').textContent.trim(),
    kind: document.getElementById('verdict').getAttribute('data-kind'),
    line: document.getElementById('verdictLine').textContent.trim(),
    meta: document.getElementById('verdictMeta').textContent.trim(),
    rows: document.getElementById('lines').innerText.trim(),
    statement: document.getElementById('statement').value,
    message: document.getElementById('message').value,
    errors: ['err-month', 'err-base', 'err-gross', 'err-pfRate', 'err-pfCeiling', 'err-epsRate', 'err-epsCap',
        'err-esiRate', 'err-esiCeiling', 'err-esiWages', 'err-empPfRate', 'err-edliRate', 'err-adminRate',
        'err-empEsiRate', 'err-others', 'err-printedPf', 'err-printedEsi', 'err-printedEmpPf', 'err-printedTotal', 'err-printedNet']
        .map((id) => document.getElementById(id).textContent.trim()).filter(Boolean),
    visible: document.body.innerText,
    amounts: Array.from(document.querySelectorAll('#lines td:last-child')).map((td) => td.innerText.trim()),
}));

await page.setViewport({ width: 390, height: 1600 });
await page.goto(origin + '/', { waitUntil: 'load' });

// The base case: 12% of a 15,000 ceiling is 1,800 exactly, ESI not applicable above its ceiling, no others.
const base = { month: '2026-11', base: '30000', gross: '40000', pfRate: '12', pfCeiling: '15000', pfRounding: 'nearest',
    esiWages: '30000', esiRate: '0.75', esiCeiling: '21000', esiRounding: 'up', printedPf: '1800' };

// ---------------------------------------------------------------- P3, the six verdict cases
const p3 = [];
let s = await fill(base); s = await state();
p3.push(['MATCH when every figure agrees with the entered rates', s.verdict === 'MATCH' && s.kind === 'match']);

s = await fill({ ...base, printedPf: '1900' }); s = await state();
p3.push(['DIFFERS with the direction when the payslip printed more than the lines', s.verdict === 'DIFFERS' && /below/.test(s.line) && s.kind === 'differs']);

s = await fill({ ...base, printedPf: '1700' }); s = await state();
p3.push(['DIFFERS with the direction when the payslip printed less than the lines', s.verdict === 'DIFFERS' && /above/.test(s.line)]);

s = await fill({ ...base, esiWages: '25000', printedEsi: '188' }); s = await state();
p3.push(['ESI above its ceiling is zero and says so', /ESI, your share[\s\S]*?₹0\.00/.test(s.rows) && /does not apply above the wage ceiling/.test(s.rows)]);

s = await fill({ ...base, base: '12345', pfCeiling: '', printedPf: '1482' }); s = await state();
p3.push(['a figure that equals the other rounding rule is called rounding', s.kind === 'rounding' && /rounding/i.test(s.line)]);

s = await fill({ ...base, pfRate: '' }); s = await state();
p3.push(['a missing rate is refused with no figure', s.errors.length > 0 && s.verdict === 'UNVERIFIED' && !/₹/.test(s.statement)]);

check('P3 the six verdict cases on the rendered page', p3.every((x) => x[1]),
    `${p3.filter((x) => x[1]).length} of ${p3.length}${p3.some((x) => !x[1]) ? ': ' + p3.filter((x) => !x[1]).map((x) => x[0]).join('; ') : ''}`);

// ---------------------------------------------------------------- a refusal leaves nothing behind
await fill(base);
const before = (await state()).meta;
await fill({ ...base, base: '' });
s = await state();
check('a refusal leaves no figure from the previous render behind',
    s.verdict === 'UNVERIFIED' && s.meta === '' && s.statement === '' && before !== '',
    `before "${before.slice(0, 30)}", after "${s.meta}"`);

// ---------------------------------------------------------------- P2, the totals check
s = await fill({ ...base, esiWages: '20000', others: [{ name: 'Professional tax', amount: '200' }], printedPf: '1800', printedEsi: '150', printedTotal: '2150', printedNet: '37850' }); s = await state();
const p2match = s.kind === 'match' && s.statement.includes('₹2,150.00') && s.statement.includes('₹37,850.00');
s = await fill({ ...base, esiWages: '20000', others: [{ name: 'Professional tax', amount: '200' }], printedPf: '1800', printedEsi: '150', printedTotal: '2151', printedNet: '37850' }); s = await state();
const p2breaks = s.kind === 'differs' && /₹1\.00/.test(s.line) && /total deductions from your pay/.test(s.line.toLowerCase());
check('P2 the lines add to the printed total, and a one-rupee shift breaks it', p2match && p2breaks, { p2match, p2breaks });

// ------------------------------------------- P15, P16, P17: the payslip's own figures, on the page
// A net pay typed with no gross used to throw inside the repaint and leave the previous verdict standing, which
// on this page means a reader could see MATCH over a figure that was never checked. These three checks are the
// page's answer to that: the figure is named as unchecked, and the gross it implies is stated.
// The named guard: typing a figure whose check needs another must not raise an uncaught error. P22 catches a
// throw anywhere in the run; this one names the move that used to throw, so a regression reads as itself.
const errorsBeforeNet = pageErrors.length;
s = await fill({ ...base, gross: '', printedTotal: '1800', printedNet: '38200' }); s = await state();
check('a printed net pay with no gross raises no uncaught error on the page',
    pageErrors.length === errorsBeforeNet, pageErrors.slice(errorsBeforeNet));

const p15 = {
    row: /not checked: net pay is the gross less the deductions/.test(s.rows),
    noNetRow: !/Net pay on those figures/.test(s.rows),
    statement: /Not checked: Net pay/.test(s.statement) && /imply a gross of ₹40,000\.00/.test(s.statement),
    message: /every figure I could check agrees/.test(s.message) && /Not checked, so not agreed: Net pay/.test(s.message) && !/every figure agrees/.test(s.message),
    verdict: s.kind === 'partial' && /MATCH, WITH A FIGURE NOT CHECKED/.test(s.verdict) && /Not checked: Net pay/.test(s.line),
};
check('P15 a typed net pay with no gross is named as unchecked, and the gross it implies is stated',
    Object.values(p15).every(Boolean), p15);

// The amber badge, as numbers rather than as an impression. Contrast is arithmetic on the colours the
// browser actually computed, not on the stylesheet: opacity, a filter or a composited background all change
// what a reader sees, and none of them show up in the CSS.
// Both widths, because a badge that fits at one and wraps at the other is a different reading.
for (const badgeWidth of [390, 1280]) {
await page.setViewport({ width: badgeWidth, height: 1600 });
await new Promise((r) => setTimeout(r, 120));
const badgeColours = await page.evaluate(() => {
  const v = document.getElementById('verdict');
  const cs = getComputedStyle(v);
  const card = getComputedStyle(v.closest('.card'));
  return { text: cs.color, border: cs.borderTopColor, bg: cs.backgroundColor, cardBg: card.backgroundColor, kind: v.getAttribute('data-kind') };
});
const lum = (colour) => {
  const [r, g, b] = (colour.match(/[\d.]+/g) || []).slice(0, 3).map((n) => {
    const c = Number(n) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
};
const badgeText = ratio(badgeColours.text, badgeColours.bg);
const badgeOnCard = ratio(badgeColours.text, badgeColours.cardBg);
const badgeBorder = ratio(badgeColours.border, badgeColours.cardBg);
check(`P23 the amber badge at ${badgeWidth}px is legible by arithmetic: text on its own fill ${badgeText}:1, text on the card ${badgeOnCard}:1, border on the card ${badgeBorder}:1`,
    badgeColours.kind === 'partial' && badgeText >= 4.5 && badgeOnCard >= 4.5 && badgeBorder >= 3,
    badgeColours);
}
await page.setViewport({ width: 390, height: 1600 });

s = await fill({ ...base, printedTotal: '1800', printedNet: '37000' }); s = await state();
const p16below = /does not agree with the ₹40,000\.00 gross/.test(s.rows) && /do not agree with each other/.test(s.line)
    && /₹1,200\.00 below/.test(s.line) && s.kind === 'differs';
s = await fill({ ...base, printedTotal: '1800', printedNet: '38500' }); s = await state();
const p16above = /₹300\.00 above/.test(s.line) && s.kind === 'differs';
s = await fill({ ...base, printedTotal: '1800', printedNet: '38200' }); s = await state();
const p16ok = /agrees with the ₹40,000\.00 gross/.test(s.rows) && /agree with each other/.test(s.line) && s.kind === 'match';
check('P16 the payslip\'s own three figures are added up, and both directions are named',
    p16below && p16above && p16ok, { p16below, p16above, p16ok });

// ---------------------------------------------------------------- P4, the word scan with its control
s = await fill({ ...base, printedPf: '1900' }); s = await state();
const hits = FORBIDDEN.filter((t) => new RegExp(`(^|[^a-z])${t}([^a-z]|$)`, 'i').test(s.visible + '\n' + s.statement));
const control = 'The payslip was wrong and the employer cheated.';
const controlHit = FORBIDDEN.some((t) => new RegExp(`(^|[^a-z])${t}([^a-z]|$)`, 'i').test(control));
check(`P4 the page text and the statement carry none of the ${FORBIDDEN.length} terms, and the scan catches a control`,
    hits.length === 0 && controlHit, { hits, controlHit });

// ---------------------------------------------------------------- P5 and P13, the statement and its basis
s = await fill({ ...base, employer: 'Northwind Payroll', esiWages: '20000', printedPf: '1900', printedEsi: '150', printedTotal: '2050' }); s = await state();
const need = ['November 2026', 'Northwind Payroll', 'The basis entered:', 'PF rate: 12.00%', 'PF wage ceiling: ₹15,000.00',
    'EPS rate: 8.33%', 'EPS cap: ₹1,250.00', 'ESI rate: 0.75%', 'ESI wage ceiling: ₹21,000.00', 'rounded to the nearest rupee',
    'rounded up to the next rupee', 'Total deducted from your pay', 'The payslip printed', 'DIFFERS', 'payslip-deduction-check.html', 'Produced '];
check('P5 the statement carries the month, employer, basis, both totals, the verdict, the date and the URL',
    need.every((n) => s.statement.includes(n)), need.filter((n) => !s.statement.includes(n)));

// P13: every computed line prints the base and the rate it was computed from, beside its amount.
const basisRows = s.rows.split('\n').filter((l) => /of ₹/.test(l));
const capState = (await fill({ ...base, pfCeiling: '', printedPf: '2500' }), await state());
// ---- P14 a printed figure that differs says which side it is on --------------------------------
// The copy promises the direction, so the row states it rather than leaving two numbers to compare.
{
  await fill({ ...base, printedPf: '1900' });
  const high = await state();
  check('P14 a printed PF above the computed one says higher', /Payslip printed \u20b91,900\.00, higher/.test(high.rows), high.rows.split('\n').filter((l) => /Payslip printed/.test(l)).slice(0, 2));
  await fill({ ...base, printedPf: '1700' });
  const low = await state();
  check('P14 a printed PF below the computed one says lower', /Payslip printed \u20b91,700\.00, lower/.test(low.rows), low.rows.split('\n').filter((l) => /Payslip printed/.test(l)).slice(0, 2));
}

check('P13 every computed line prints its base and rate beside its amount, and the statement prints every entered rate',
    basisRows.length >= 6 && /12\.00% of ₹30,000\.00 limited to the ₹15,000\.00 ceiling/.test(s.rows)
    && /0\.75% of ₹20,000\.00, rounded up to the next rupee/.test(s.rows)
    && /8\.33% of ₹30,000\.00, capped at ₹1,250\.00/.test(capState.rows),
    { basisRows: basisRows.length, capRow: /8\.33% of ₹30,000\.00, capped at ₹1,250\.00/.test(capState.rows) });

// ---------------------------------------------------------------- P14, the verdict wording
const vMatch = (await fill(base), await state());
const vRound = (await fill({ ...base, base: '12345', pfCeiling: '', printedPf: '1482' }), await state());
const vDiff = (await fill({ ...base, printedPf: '1900' }), await state());
const texts = [vMatch.line, vRound.line, vDiff.line];
const claimHits = CLAIMS.filter((t) => texts.some((x) => new RegExp(`(^|[^a-z])${t}([^a-z]|$)`, 'i').test(x)));
check('P14 no verdict text claims correctness or legality, and every MATCH names the entered figures as what it agreed with',
    claimHits.length === 0 && /entered above/.test(vMatch.line) && /not a statement that they are the ones in force/.test(vMatch.line)
    && /entered above/.test(vDiff.line), { claimHits, match: vMatch.line.slice(0, 120) });

// ---------------------------------------------------------------- P6, Indian digit grouping
const grouping = await page.evaluate(() => {
    const bad = [];
    for (const td of document.querySelectorAll('#lines td:last-child')) {
        const t = td.innerText.trim();
        if (!/^₹/.test(t)) continue;
        if (!/^₹-?(\d{1,2}(,\d{2})*,\d{3}|\d{1,3})(\.\d{2})?$/.test(t)) bad.push(t);
    }
    return bad;
});
const bigGrouping = await (async () => {
    const st = await fill({ ...base, base: '1234567', gross: '1500000', pfCeiling: '', printedPf: '148148' });
    const s2 = await state();
    return s2.rows.includes('₹1,48,148.00');
})();
check('P6 every money cell is grouped the Indian way, including a seven-figure base', grouping.length === 0 && bigGrouping, { bad: grouping, bigGrouping });

// ---------------------------------------------------------------- P24, the ESI ceiling is grounded
// The critic found the ESI ceiling carried as a placeholder rather than a citation. It is the one statutory
// number on the page that was not read from a source, so the page now states the ceiling, names the note it
// came from, and carries the second ceiling that note holds for a person with disability.
s = await state();
const ceilingNote = s.visible.replace(/\s+/g, ' ');
check('P24 the ESI ceiling names its source and the second ceiling the note holds',
    /21,000 a month/.test(ceilingNote) && /25,000 where the employee is a person with disability/.test(ceilingNote)
    && /ESIC's own note on the scheme as on 1 January 2026/.test(ceilingNote),
    ceilingNote.slice(ceilingNote.indexOf('Above the ceiling'), ceilingNote.indexOf('Above the ceiling') + 260));

// ---------------------------------------------------------------- P25, the rounding conventions
// The critic found the defaults right and the conventions unstated, so a payslip that rounds PF up would be
// marked MATCH against a rule the page never said was the statutory one. The page now states EPFO's own rule,
// and says plainly that ESIC's note states none for ESI rather than inventing one.
s = await state();
const conventions = s.visible.replace(/\s+/g, ' ');
check('P25 the rounding conventions are stated, and the one with no source is not invented',
    /rounded to the nearest rupee/.test(conventions) && /EPFO/.test(conventions)
    && /says nothing about rounding, so this page asserts no convention for ESI/.test(conventions),
    conventions.slice(conventions.indexOf('The convention is'), conventions.indexOf('The convention is') + 240));

// P26: a hint that explains a control follows it. The PF convention sat above its label while the ESI one sat
// below its select, which reads as two different kinds of thing when they are the same kind.
const order = await page.evaluate(() => {
    const after = (note, control) => {
        const a = document.getElementById(control);
        const b = document.getElementById(note);
        return Boolean(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING));
    };
    return { pf: after('pfRoundingNote', 'pfRounding'), esi: after('esiRoundingNote', 'esiRounding') };
});
check('P26 both rounding conventions follow the control they explain', order.pf && order.esi, order);

// ---------------------------------------------------------------- P7, layout at five widths
const wide = {
    month: '2026-11', base: '30000', gross: '40000', pfRate: '12', pfCeiling: '15000', pfRounding: 'nearest',
    epsRate: '8.33', epsCap: '1250', esiWages: '20000', esiRate: '0.75', esiCeiling: '21000', esiRounding: 'up',
    empPfRate: '12', edliRate: '0.5', adminRate: '0.5', empEsiRate: '3.25',
    printedPf: '1800', printedEsi: '150', printedEmpPf: '1800', printedTotal: '2150', printedNet: '37850',
    others: [{ name: 'Professional tax', amount: '200' }, { name: 'TDS', amount: '1200' }, { name: 'Canteen', amount: '450' },
        { name: 'Loan instalment', amount: '2500' }, { name: 'Group insurance', amount: '180' }, { name: 'Union subscription', amount: '60' },
        { name: 'Salary advance', amount: '1000' }, { name: 'Welfare fund', amount: '25' }],
};
await fill(wide);
const layout = [];
let conditionsRun = 0;
for (const width of [320, 393, 430, 431, 900]) {
    await page.setViewport({ width, height: 2400 });
    await new Promise((r) => setTimeout(r, 150));
    const m = await page.evaluate(() => {
        const doc = document.documentElement;
        const rows = document.querySelectorAll('#lines tr').length;
        const v = document.getElementById('verdict');
        const cs = getComputedStyle(v);
        const r = v.getBoundingClientRect();
        const scroller = document.querySelector('.scroll');
        const ta = document.getElementById('statement');
        const inputs = Array.from(document.querySelectorAll('input[type=text], select'));
        const short = inputs.filter((el) => el.getBoundingClientRect().height < 44).length;
        // The page has no copy button by design: a tap on the box selects the whole text, which works on every
        // phone and browser. This measures that box instead of an element the page deliberately does not have.
        const tapBox = document.getElementById('statement').getBoundingClientRect();
        const copyButtons = document.querySelectorAll('#copy, button.copy').length;
        return {
            scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth, rows,
            verdict: { display: cs.display, visibility: cs.visibility, w: Math.round(r.width), h: Math.round(r.height), text: v.textContent.trim() },
            tableOverflow: scroller ? scroller.scrollWidth - scroller.clientWidth : 0,
            textareaOverflow: ta.scrollWidth - ta.clientWidth,
            shortInputs: short,
            tapBoxVisible: tapBox.width > 0 && tapBox.height > 0,
            copyButtons,
            viewport: window.innerWidth,
        };
    });
    const conditions = [
        ['no sideways scroll on the page', m.scrollWidth <= m.clientWidth + 1],
        ['the viewport obtained is the one asked for', m.viewport === width],
        ['fifteen or more rows render', m.rows >= 15],
        ['the verdict is displayed with a non-zero box', m.verdict.display !== 'none' && m.verdict.visibility !== 'hidden' && m.verdict.w > 0 && m.verdict.h > 0],
        ['the verdict text is the DIFFERS verdict', /DIFFERS/.test(m.verdict.text)],
        ['the table does not overflow its scroller', m.tableOverflow <= 1],
        ['the statement textarea does not overflow', m.textareaOverflow <= 1],
        ['every input is at least 44px tall', m.shortInputs === 0],
        ['the statement box, which is the tap-to-copy path, has a box', m.tapBoxVisible],
        ['there is no copy button, because a button that cannot reach the clipboard has to explain itself', m.copyButtons === 0],
    ];
    conditionsRun += conditions.length;
    const failed = conditions.filter((c) => !c[1]).map((c) => c[0]);
    layout.push([`${width}px`, failed.length === 0, failed]);
}
check(`P7 eight deduction lines at five widths: every condition passes, zero fail (${conditionsRun} conditions run)`,
    layout.every((x) => x[1]), layout.filter((x) => !x[1]).map((x) => `${x[0]}: ${x[2].join(', ')}`).join('; ') || `${conditionsRun} conditions, all passing`);

check(`P22 no page error was thrown in any state this suite exercised (${pageErrors.length} thrown)`,
    pageErrors.length === 0, pageErrors.slice(0, 3));

await browser.close();
server.close();
console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
