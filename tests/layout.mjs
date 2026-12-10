// Does the reader actually see the numbers? Text content is not enough: a cell can
// hold the right figure and be display:none, which is what happened to the Net row at
// phone widths while every text assertion passed. This measures computed style and
// geometry at the widths where the layout changes.
//
// Run:  node tests/layout.mjs
// Needs puppeteer-core (`npm i puppeteer-core`) and a Chrome binary, because a real
// viewport is required: headless Chrome clamps --window-size to 500px, so a CSS width
// of 320 or 393 cannot be produced from the command line alone.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = 'file://' + join(here, '..', 'move-out-settlement.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

// Both directions, because the direction that flips the layout is the one most
// likely to break: a view assertion is only as good as the views it runs against.
const FILL = (owes) => {
  const set = (id, v) => { const el = document.getElementById(id); if (el) { el.value = v; if (el.type === 'checkbox') el.checked = v === true; } };
  set('rent', '45,000'); set('lastDay', '2026-03-18'); set('rentPaid', '0');
  set('deposit', owes ? '0' : '90,000');
  document.getElementById('addDeduction').click();
  set('deduction-0-label', owes ? 'Damage to the front door' : 'Cleaning');
  set('deduction-0-amount', owes ? '60,000' : '3,500');
  document.dispatchEvent(new Event('input', { bubbles: true }));
};

const MEASURE = () => {
  const box = (label, el) => {
    if (!el) return { label, missing: true };
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const text = el.tagName === 'TEXTAREA' ? el.value : (el.textContent || '');
    return { label, display: cs.display, visibility: cs.visibility, width: Math.round(r.width), height: Math.round(r.height),
             scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, whiteSpace: cs.whiteSpace,
             chars: text.replace(/\s+/g, ' ').trim().length, text: text.replace(/\s+/g, ' ').trim().slice(0, 32) };
  };
  const foot = document.querySelectorAll('#foot td');
  const cells = document.querySelectorAll('#lines tr td');
  return {
    innerWidth: window.innerWidth,
    cardLabel: document.getElementById('netLabel').textContent,
    card: box('result card figure', document.getElementById('net')),
    netRowAmount: box('Net row amount', foot[foot.length - 1]),
    netRowLabel: box('Net row label', foot[0]),
    firstLineAmount: box('first line amount', cells[2]),
    copy: box('copy button', document.getElementById('copy')),
    statement: box('statement box', document.getElementById('statement')),
    docScrollWidth: document.documentElement.scrollWidth,
  };
};

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
let fails = 0;
let total = 0;
const widths = [320, 393, 430, 431, 900];

for (const direction of ['receive', 'owe']) {
for (const width of widths) {
  await page.setViewport({ width, height: 900 });
  await page.goto(PAGE, { waitUntil: 'load' });
  await page.evaluate(FILL, direction === 'owe');
  const r = await page.evaluate(MEASURE);
  const shown = (m) => m && !m.missing && m.display !== 'none' && m.visibility !== 'hidden' && m.width > 0 && m.chars > 0;
  const checks = [
    ['viewport is the width asked for', r.innerWidth === width, r.innerWidth],
    ['result card figure rendered', shown(r.card), r.card],
    ['Net row amount rendered', shown(r.netRowAmount), r.netRowAmount],
    ['first line amount rendered', shown(r.firstLineAmount), r.firstLineAmount],
    ['copy button rendered', shown(r.copy), r.copy],
    ['statement box rendered with text', shown(r.statement), r.statement],
    ['statement box fits the viewport', r.statement.width <= width, r.statement.width],
    ['statement preview does not scroll sideways', r.statement.scrollWidth <= r.statement.clientWidth + 1, { scroll: r.statement.scrollWidth, client: r.statement.clientWidth }],
    ['statement preview wraps rather than clipping', r.statement.whiteSpace !== 'pre', r.statement.whiteSpace],
    ['no sideways scroll', r.docScrollWidth <= width + 1, r.docScrollWidth],
    ['the card names the direction', r.cardLabel === (direction === 'owe' ? 'The tenant still owes' : 'The tenant should receive'), r.cardLabel],
    ['the Net row amount is this direction\'s figure', r.netRowAmount.text === (direction === 'owe' ? '−₹86,129.03' : '₹60,370.97'), r.netRowAmount.text],
  ];
  const bad = checks.filter(([, ok]) => !ok);
  total += 1;
  if (bad.length) { fails += 1; console.log(`FAIL ${direction} at ${width}px`); bad.forEach(([n, , d]) => console.log(`  ${n}: ${JSON.stringify(d)}`)); }
  else console.log(`ok   ${direction} ${width}px: card, Net row amount (${r.netRowAmount.text}), line amount, copy, statement all rendered; no sideways scroll`);
}
}
await browser.close();
console.log(`\n${total - fails}/${total} direction-and-width combinations`);
process.exit(fails === 0 ? 0 : 1);
