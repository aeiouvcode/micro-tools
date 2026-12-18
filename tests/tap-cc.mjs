// Real dispatched touch, at Pixel portrait, on the credit card page.
//
// Why this exists: G5 needs a touch-loop claim, and a claim written without tapping is a claim about nothing. This
// suite taps through the browser's input API (page.touchscreen, which dispatches touch events over CDP) at 412x915
// with touch enabled, and checks what the page does. It is a DISPATCHED TOUCH, NOT A DEVICE RUN: a real phone adds
// its own viewport quirks, its own keyboard and its own event ordering, and none of those are measured here. The
// evidence line says so, so the device claim stays open and named instead of being quietly satisfied by this.
//
// Run:  node tests/tap-cc.mjs [page.html]
import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const page = resolve(process.argv[2] || join(here, '..', 'credit-card-interest-check.html'));
if (!existsSync(page)) { console.log(`tap-cc: no page at ${page}`); process.exit(1); }

const cases = [];
const check = (name, ok, detail) => cases.push({ name, ok: !!ok, detail });

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const tab = await browser.newPage();
await tab.setViewport({ width: 412, height: 915, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await tab.goto('file://' + page, { waitUntil: 'load' });

// A tap is a point on the viewport, so the control has to be inside it: a coordinate below the fold taps nothing at
// all and reports no error, which is how a tap test can pass against a page it never touched. Scroll first, then read
// the box, and require the point to be inside the viewport before tapping it.
const centre = async (sel) => {
  const box = await tab.$eval(sel, (el) => { el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; });
  const vp = tab.viewport();
  if (box.x < 0 || box.y < 0 || box.x > vp.width || box.y > vp.height) throw new Error(`${sel} sits at (${Math.round(box.x)},${Math.round(box.y)}) outside the ${vp.width}x${vp.height} viewport, so a tap there lands on nothing`);
  return box;
};

// 1. The first-screen control, tapped on a page nobody has touched.
const top = await centre('#runTop');
check('the first-screen control is on the first screen at 412x915', top.y > 0 && top.y < 915, `centre at y=${Math.round(top.y)}`);
check('the first-screen control is big enough to tap', top.h >= 44, `${Math.round(top.h)}px tall`);
await tab.touchscreen.tap(top.x, top.y);
let state = await tab.evaluate(() => ({ err: (document.getElementById('err').textContent || '').trim(), hidden: document.getElementById('out').classList.contains('hidden') }));
check('a dispatched tap on it names what to fix', /interest rate/i.test(state.err), JSON.stringify(state));
check('a dispatched tap on it leaves the answer hidden', state.hidden === true, JSON.stringify(state));

// 2. The real control, tapped after the fields are filled.
// A line is added by tapping "Add a line", because #rows starts empty and a tap test that writes into a row the page
// never created would be testing a page that does not exist.
const add = await centre('#add');
await tab.touchscreen.tap(add.x, add.y);
const rows = await tab.evaluate(() => document.querySelectorAll('#rows input, #rows select').length);
check('a dispatched tap on "Add a line" creates a line to fill', rows > 0, `${rows} control(s) in #rows`);
await tab.evaluate(() => {
  const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  for (const id of ['apr', 'statement', 'due', 'chargedTotal']) {
    const el = document.getElementById(id);
    if (!el) continue;
    set(el, id === 'apr' ? '24' : (id === 'statement' || id === 'due') ? '2026-12-31' : '200');
  }
  for (const el of document.querySelectorAll('#rows input, #rows select')) {
    if (el.tagName === 'SELECT') { const o = [...el.options].find((x) => /purchase/i.test(x.textContent)) || el.options[0]; if (o) set(el, o.value); }
    else if (el.type === 'date') set(el, '2026-12-01');
    else set(el, '10000');
  }
});
const run = await centre('#run');
await tab.touchscreen.tap(run.x, run.y);
state = await tab.evaluate(() => {
  const out = document.getElementById('out');
  return { hidden: out.classList.contains('hidden'), text: (out.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120) };
});
const errNow = await tab.evaluate(() => (document.getElementById('err').textContent || '').trim());
check('a dispatched tap on the real control produces an answer', state.hidden === false && /\d/.test(state.text), JSON.stringify(state) + ' err=' + JSON.stringify(errNow));

await browser.close();
let bad = 0;
for (const c of cases) { if (!c.ok) bad += 1; console.log(`${c.ok ? 'pass' : 'FAIL'}  ${c.name}${c.ok ? '' : '\n        ' + c.detail}`); }
console.log(`\ntap-cc: ${cases.length - bad} of ${cases.length} checks pass at 412x915 by DISPATCHED TOUCH (not a device run) on ${page.split('/').pop()}`);
process.exit(bad ? 1 : 0);
