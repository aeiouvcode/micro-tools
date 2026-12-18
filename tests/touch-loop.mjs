// The core loop, driven by touch, at Pixel portrait size, with a frame at every step.
//
// Run:  node tests/touch-loop.mjs
//
// Why this exists: it is the last bar item the set did not clear. Every other suite here clicks; puppeteer's
// click is a dispatched mouse event, and DELIVERY.md records the day a dispatched touch tap was not a click
// and the difference produced a phantom defect. So this drives the pages the way a phone does - CDP touch
// events at a Pixel portrait viewport - and asserts the same figures the click-driven suites assert, so a
// control that only works for a mouse fails here.
//
// The loop is what a reader does: tap a field, type, read the verdict, tap copy, read the statement. A frame
// is captured at each step to /downloads/shots/, named for the page, the step and this build.
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const SHOTS = process.env.SHOTS_DIR || '/downloads/shots';
const BUILD = process.env.BUILD_TAG || 'touch';

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0].replace(/^\//, '');
  const file = join(ROOT, name);
  if (!name || !existsSync(file)) { response.writeHead(404); response.end('not here'); return; }
  response.writeHead(200, { 'content-type': name.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
  response.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

// Each page: what to type, where the answer is, what it must say, and the button that hands over a statement.
const PAGES = [
  {
    page: 'gratuity-check.html',
    fields: { salary: '41000', joined: '2012-06-15', left: '2026-03-31', divisor: '26', perYear: '15' },
    verdict: '#verdict', amount: '#verdictAmount', statement: '#statement', button: '#copy',
    expectAmount: /₹/, expectStatement: /gratuity/i
  },
  {
    page: 'notice-period-recovery.html',
    fields: { salary: '48000', notice: '60', noticeUnit: 'days', served: '30', divisor: '30', letter: '96000' },
    verdict: '#verdict', amount: '#verdictAmount', statement: '#statement', button: '#copy',
    expectAmount: /₹/, expectStatement: /notice/i
  },
  {
    page: 'rent-receipt-hra-check.html',
    fields: { basic: '50000', hra: '20000', rent: '18000', months: '12', floor: '10', capChoice: 'metro', receipts: '216000' },
    verdict: '#verdict', amount: '#verdictAmount', statement: '#statement', button: '#copy',
    expectAmount: /₹/, expectStatement: /exempt|HRA/i
  },
  {
    page: 'loan-schedule-check.html',
    fields: { principal: '2500000', rate: '8.6', months: '240', emi: '21854.07', year: '1', stated: '213107.39' },
    verdict: '#verdict', amount: '#figure', statement: '#message', button: '#copy',
    expectAmount: /₹/, expectStatement: /schedule/i
  }
];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let failures = 0;
const check = (name, ok, detail) => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${detail}` : ''}`);
};

if (!existsSync(SHOTS)) mkdirSync(SHOTS, { recursive: true });

for (const spec of PAGES) {
  // Pixel portrait is the bar's width; 320 is the narrowest a phone will give and the width that found the
  // clipped select on the first sweep that used it. The loop runs at both.
  for (const width of [320, 412]) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: width === 320 ? 780 : 915, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const cdp = await page.createCDPSession();
  await page.goto(`${origin}/${spec.page}`, { waitUntil: 'load' });
  await new Promise((resolve) => setTimeout(resolve, 200));

  const shot = async (step) => {
    const path = join(SHOTS, `${spec.page.replace('.html', '')}-touch-${width}-${step}-${BUILD}.png`);
    await page.screenshot({ path });
    return path;
  };

  // A touch tap, dispatched through CDP as a real touch sequence, on the centre of an element.
  const tap = async (selector) => {
    const box = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, selector);
    if (!box) throw new Error(`tap: ${selector} is not on the page`);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await new Promise((resolve) => setTimeout(resolve, 60));
  };

  await shot('1-open');
  check(`${spec.page}: opens with no uncaught error`,
    (await page.evaluate(() => window.__errors ? window.__errors.length : 0)) === 0);

  // Type into each field with a touch tap first, so a field that a finger cannot reach fails here.
  for (const [id, value] of Object.entries(spec.fields)) {
    await tap(`#${id}`);
    const focused = await page.evaluate((fieldId) => document.activeElement && document.activeElement.id === fieldId, id);
    check(`${spec.page}: a touch on #${id} focuses it`, focused);
    if (spec.page === 'loan-schedule-check.html' || true) {
      // Selects take the value directly; text fields are typed into through the focused element.
      const kind = await page.evaluate((fieldId) => {
        const el = document.getElementById(fieldId);
        return el.tagName === 'SELECT' ? 'select' : (el.type === 'date' ? 'date' : 'text');
      }, id);
      if (kind === 'select') await page.select(`#${id}`, value);
      else if (kind === 'date') {
        // A date field takes a value, not keystrokes: the native picker is not the path a test can drive, and
        // typing into it silently leaves it empty, which is what made the gratuity page refuse to compute.
        await page.evaluate((fieldId, v) => {
          const el = document.getElementById(fieldId);
          el.value = v;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }, id, value);
      } else {
        await page.evaluate((fieldId) => { const el = document.getElementById(fieldId); el.value = ''; }, id);
        await cdp.send('Input.insertText', { text: value });
        await page.evaluate((fieldId) => document.getElementById(fieldId).dispatchEvent(new Event('input', { bubbles: true })), id);
      }
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 150));
  await shot('2-filled');

  const verdict = await page.evaluate((sel) => (document.querySelector(sel) || {}).textContent || '', spec.verdict);
  const amount = await page.evaluate((sel) => (document.querySelector(sel) || {}).textContent || '', spec.amount);
  check(`${spec.page}: the verdict renders after touch entry`, verdict.trim().length > 0, verdict);
  const errs = await page.evaluate(() => [...document.querySelectorAll('.err, .error')].map((e) => e.textContent.trim()).filter(Boolean).join(' | '));
  check(`${spec.page}: the figure renders after touch entry`, spec.expectAmount.test(amount), `${amount}${errs ? ` (page says: ${errs})` : ''}`);

  await tap(spec.button);
  await new Promise((resolve) => setTimeout(resolve, 200));
  await shot('3-copied');

  const statement = await page.evaluate((sel) => { const el = document.querySelector(sel); return el ? el.value : ''; }, spec.statement);
  const message = await page.evaluate(() => { const el = document.getElementById('copyMsg'); return el ? el.textContent.trim() : ''; }, );
  check(`${spec.page}: the statement is there to hand over after a touch on copy`, spec.expectStatement.test(statement), statement.slice(0, 120));
  check(`${spec.page}: the copy control says what it did`, /Copied|Select the text|nothing to copy/i.test(message), message);

  // The loop ends where a reader ends it: a frame of the page with its statement, at phone size.
  await shot('4-statement');
  await page.close();
  }
}

await browser.close();
server.close();
console.log(failures === 0 ? '\ntouch-loop: the core loop runs on touch at Pixel portrait, on all four pages' : `\ntouch-loop: ${failures} failing check(s)`);
process.exit(failures === 0 ? 0 : 1);
