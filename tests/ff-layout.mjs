// Does the reader actually see the numbers? Text content is not enough: an element can hold the
// right figure and be display:none, which is how the settlement page lost its Net row at phone
// widths while every text assertion passed. This measures computed style and geometry at the
// widths where the layout changes, in both directions, and compares the rendered figure against
// the figure the engine computed rather than against a number typed into this file.
//
// Run:  node tests/ff-layout.mjs
// Needs puppeteer-core and a Chrome binary: headless Chrome clamps --window-size to 500px, so a
// CSS width of 320 or 393 has to be set through the DevTools protocol.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { ffSettlement } from '../full-and-final.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = 'file://' + join(here, '..', 'full-and-final-settlement.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

const FILL = {
  receive: { gross: '100000', lastDay: '2026-11-20', basis: 'actual', leaveDays: '10', leaveBasis: 'gross', noticeApplies: false, tds: '5000' },
  owe: { gross: '50000', lastDay: '2026-11-05', basis: 'actual', leaveDays: '0', leaveBasis: 'gross', noticeApplies: true, noticeRequired: '90', noticeGiven: '2026-11-01', tds: '0' },
};

const EXPECTED = {};
for (const [direction, fields] of Object.entries(FILL)) {
  const result = ffSettlement({ ...fields, basic: '', bonusApplies: false, bonusAnnual: '', bonusMonths: '0', gratuityApplies: false, gratuityYears: '0', recoveries: [], paid: [] });
  if (!result.ok) throw new Error(`ff-layout: the engine rejected the ${direction} fixture: ${result.error}`);
  EXPECTED[direction] = {
    label: result.netIsCredit ? 'Net the employee should receive' : 'Net the employee owes the employer',
    card: result.netIsCredit ? result.netText : result.netText.replace('−', ''),
    netRow: result.netText,
    lineAmount: result.lines[0].text,
  };
}

const MEASURE = () => {
  const box = (label, el) => {
    if (!el) return { label, missing: true };
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    return { label, display: style.display, visibility: style.visibility, width: Math.round(rect.width), height: Math.round(rect.height),
      scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, whiteSpace: style.whiteSpace, text: text.slice(0, 40), chars: text.length };
  };
  const amounts = document.querySelectorAll('#lines li .amt');
  return {
    innerWidth: window.innerWidth,
    cardLabel: document.getElementById('net-label').textContent.trim(),
    card: box('card figure', document.getElementById('net')),
    netRowAmount: box('Net row amount', document.getElementById('net-row')),
    firstLineAmount: box('first line amount', amounts[0]),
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

for (const direction of Object.keys(FILL)) {
  for (const width of widths) {
    await page.setViewport({ width, height: 900 });
    await page.goto(PAGE, { waitUntil: 'load' });
    await page.evaluate((fields) => {
      for (const [id, value] of Object.entries(fields)) {
        const el = document.getElementById(id);
        if (!el) throw new Error('no field ' + id);
        if (el.type === 'checkbox') el.checked = value; else el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }, FILL[direction]);
    const r = await page.evaluate(MEASURE);
    const shown = (m) => m && !m.missing && m.display !== 'none' && m.visibility !== 'hidden' && m.width > 0 && m.chars > 0;
    const want = EXPECTED[direction];
    const checks = [
      ['viewport is the width asked for', r.innerWidth === width, r.innerWidth],
      ['card figure rendered', shown(r.card), r.card],
      ['Net row amount rendered', shown(r.netRowAmount), r.netRowAmount],
      ['first line amount rendered', shown(r.firstLineAmount), r.firstLineAmount],
      ['copy button rendered', shown(r.copy), r.copy],
      ['statement box rendered with text', shown(r.statement), r.statement],
      ['statement box fits the viewport', r.statement.width <= width, r.statement.width],
      ['statement preview does not scroll sideways', r.statement.scrollWidth <= r.statement.clientWidth + 1, { scroll: r.statement.scrollWidth, client: r.statement.clientWidth }],
      ['statement preview wraps rather than clipping', r.statement.whiteSpace !== 'pre', r.statement.whiteSpace],
      ['no sideways scroll', r.docScrollWidth <= width + 1, r.docScrollWidth],
      ['the card names the direction', r.cardLabel === want.label, { got: r.cardLabel, want: want.label }],
      ['the card figure is the computed figure', r.card.text === want.card, { got: r.card.text, want: want.card }],
      ['the Net row amount is the computed net', r.netRowAmount.text === want.netRow, { got: r.netRowAmount.text, want: want.netRow }],
      ['the first line amount is the computed salary', r.firstLineAmount.text === want.lineAmount, { got: r.firstLineAmount.text, want: want.lineAmount }],
    ];
    const bad = checks.filter(([, ok]) => !ok);
    total += 1;
    if (bad.length) {
      fails += 1;
      console.log(`FAIL ${direction} at ${width}px`);
      bad.forEach(([name, , detail]) => console.log(`  ${name}: ${JSON.stringify(detail)}`));
    } else {
      console.log(`ok   ${direction} ${width}px: card ${r.card.text}, Net row ${r.netRowAmount.text}, line ${r.firstLineAmount.text}, copy and statement rendered; no sideways scroll`);
    }
  }
}
await browser.close();
console.log(`\n${total - fails}/${total} direction-and-width combinations`);
process.exit(fails === 0 ? 0 : 1);
