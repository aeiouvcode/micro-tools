// The fleet gate for the three verdict states: MATCH, DIFFERS and UNVERIFIED must be three distinct
// inks with no overflow, on the built bytes, at 320/360/390/412.
//
// Run:  node tests/states.mjs   (needs puppeteer-core and a Chrome binary; reads the built pages)
// Rendering only: that each state is reachable from real inputs is proven by each page's own
// crosscheck and page gates, which drive the engine. A page added here without a crosscheck that
// reaches all three states would be measured for colour and never for truth.
// Rendering only: whether each state is reachable from real inputs is proven by each page's
// crosscheck and page gates, which drive the engine. This measures ink, ground, size and overflow.
import puppeteer from 'puppeteer-core';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The pages are read from this clone, resolved from this file's own location. The path used to be a
// literal pointing at the machine the harness was written on, so the gate passed there and could not
// find a page anywhere else - a gate that only runs on its author's disk is not a gate.
const here = dirname(fileURLToPath(import.meta.url));
const R = join(here, '..') + '/';
const WIDTHS = [320, 360, 390, 412];

// The longest string the engine can put in each state, taken from the templates' own literals.
const PAGES = {
  'electricity-bill-check.html': { kind: 'pill', sel: '.verdict', text: { match: 'MATCH', differs: 'DIFFERS \u20b91,234.56', cannot: 'UNVERIFIED' } },
  'deposit-maturity-check.html': { kind: 'headline', sel: '#verdictWord', cls: 'verdict', text: {
    match: 'MATCH: the credited value matches the arithmetic',
    differs: 'DIFFERS: the credited value differs from the arithmetic',
    cannot: 'UNVERIFIED: the credited value cannot be checked' } },
  'loan-payoff-quote-check.html': { kind: 'headline', sel: '#verdictWord', cls: 'verdict', text: {
    match: 'MATCH: the quote matches the recheck',
    differs: 'DIFFERS: the quote differs from the recheck',
    cannot: 'UNVERIFIED: part of this quote cannot be checked' } },
  'recurring-deposit-maturity-check.html': { kind: 'headline', sel: '#verdictWord', cls: 'verdict', text: {
    match: 'MATCH: the credit matches the other convention',
    differs: 'DIFFERS: a line on this passbook differs from the arithmetic',
    cannot: 'UNVERIFIED: this deposit cannot be checked from these terms' } },
};

const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'] });
const p = await b.newPage();
const rows = [];
for (const [file, spec] of Object.entries(PAGES)) {
  for (const w of WIDTHS) {
    await p.setViewport({ width: w, height: 900, deviceScaleFactor: 2, isMobile: true });
    await p.goto('file://' + R + file, { waitUntil: 'load' });
    for (const state of ['match', 'differs', 'cannot']) {
      const m = await p.evaluate((spec, state, text) => {
        const el = document.querySelector(spec.sel);
        el.textContent = text;
        el.className = spec.kind === 'pill' ? 'verdict' : spec.cls + ' ' + (state === 'cannot' ? 'cannot-check' : state);
        if (spec.kind === 'pill') el.setAttribute('data-kind', state === 'cannot' ? 'cannot' : state);
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const box = el.parentElement;
        return {
          ink: cs.color,
          ground: cs.backgroundColor,
          size: Math.round(parseFloat(cs.fontSize) * 10) / 10,
          w: Math.round(r.width),
          h: Math.round(r.height),
          lines: Math.round(r.height / (parseFloat(cs.lineHeight) || 1)),
          overflow: Math.max(0, el.scrollWidth - el.clientWidth),
          boxOverflow: Math.max(0, Math.round(r.right - box.getBoundingClientRect().right)),
        };
      }, spec, state, spec.text[state]);
      rows.push({ page: file.replace('.html', ''), vw: w, state, ...m });
    }
  }
}
await b.close();
const pad = (s, n) => String(s).padEnd(n);
console.log(pad('page', 34) + pad('vw', 5) + pad('state', 10) + pad('ink', 20) + pad('ground', 22) + pad('size', 6) + pad('w x h', 10) + pad('ovf', 5) + 'box');
for (const r of rows) {
  console.log(pad(r.page, 34) + pad(r.vw, 5) + pad(r.state, 10) + pad(r.ink, 20) + pad(r.ground, 22) + pad(r.size, 6) + pad(r.w + 'x' + r.h, 10) + pad(r.overflow, 5) + r.boxOverflow);
}
// Verdicts on the measurement itself: three distinct inks, no overflow anywhere.
const byPage = {};
for (const r of rows) { (byPage[r.page] ||= []).push(r); }
let bad = 0;
for (const [page, list] of Object.entries(byPage)) {
  const inks = new Set(list.map((r) => r.ink));
  const ovf = list.filter((r) => r.overflow > 0 || r.boxOverflow > 0);
  console.log(`${page}: ${inks.size} distinct inks ${[...inks].join(' ')}; overflow rows ${ovf.length}`);
  if (inks.size < 3) { console.log('  FAIL three states are not three inks'); bad++; }
  if (ovf.length) { console.log('  FAIL overflow', ovf); bad++; }
}
console.log(bad ? `${bad} FAILURES` : 'all pages: three inks, no overflow at any width');
