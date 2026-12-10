// The layout claim on the built page at five widths, including the schedule with 120 instalments
// at 320 px: the things the reader needs are rendered, the schedule scrolls inside its own box
// instead of widening the page, and no amount is clipped.
//
// Run:  node tests/rd-layout.mjs
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, '..', 'recurring-deposit-maturity-check.html'));
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0];
  if (name === '/recurring-deposit-maturity-check.html') {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(html);
    return;
  }
  response.writeHead(404, { 'content-type': 'text/plain' });
  response.end('not here');
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

const FORM = {
  amount: '5000', rate: '7.00', instalments: '24', paid: '24', tdsMode: '10',
  credited: '128191.57', qInterest: '9101.74', qTds: '910.17', firstDate: '2025-06-10',
};
const LONG = { ...FORM, instalments: '120', paid: '120', credited: '900000.00' };

async function fill(values) {
  await page.evaluate((vals) => {
    for (const [id, value] of Object.entries(vals)) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.value = String(value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, values);
  await new Promise((resolve) => setTimeout(resolve, 90));
}

const WIDTHS = [320, 393, 430, 431, 900];
for (const width of WIDTHS) {
  await page.setViewport({ width, height: 900 });
  await page.goto(origin + '/recurring-deposit-maturity-check.html', { waitUntil: 'load' });
  await fill(FORM);
  const measured = await page.evaluate(() => {
    const box = (el) => {
      if (!el) return { display: 'missing', width: 0, height: 0 };
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return { display: style.display, visibility: style.visibility, width: Math.round(rect.width), height: Math.round(rect.height) };
    };
    const amount = document.querySelector('#lines .amt');
    const sched = document.getElementById('schedBox');
    const doc = document.documentElement;
    return {
      card: box(document.getElementById('verdictCard')),
      amount: box(amount),
      amountClipped: amount ? amount.scrollWidth > amount.clientWidth + 1 : null,
      sched: box(sched),
      schedOverflow: sched ? sched.scrollWidth > sched.clientWidth + 1 : null,
      copy: box(document.getElementById('copy')),
      statement: box(document.getElementById('statement')),
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      viewport: window.innerWidth,
    };
  });
  const rendered = (b) => b.display !== 'none' && b.display !== 'missing' && b.visibility !== 'hidden' && b.width > 0 && b.height > 0;
  check(`at ${width}px: the verdict card renders`, rendered(measured.card), measured.card);
  check(`at ${width}px: a line amount renders unclipped`, rendered(measured.amount) && measured.amountClipped === false, measured.amount);
  check(`at ${width}px: the schedule renders without overflowing its box`, rendered(measured.sched) && measured.schedOverflow === false, { sched: measured.sched, overflow: measured.schedOverflow });
  check(`at ${width}px: the copy button renders`, rendered(measured.copy), measured.copy);
  check(`at ${width}px: the statement renders`, rendered(measured.statement), measured.statement);
  check(`at ${width}px: no sideways scroll`, measured.scrollWidth <= measured.clientWidth + 1 && measured.viewport === width, { scrollWidth: measured.scrollWidth, clientWidth: measured.clientWidth });
}

await page.setViewport({ width: 320, height: 900 });
await page.goto(origin + '/recurring-deposit-maturity-check.html', { waitUntil: 'load' });
await fill(LONG);
const long = await page.evaluate(() => {
  const sched = document.getElementById('schedBox');
  const rows = document.querySelectorAll('#schedBody tr').length;
  const amounts = Array.from(document.querySelectorAll('#schedBody td:last-child'));
  return {
    rows,
    schedOverflow: sched.scrollWidth > sched.clientWidth + 1,
    clipped: amounts.filter((el) => el.scrollWidth > el.clientWidth + 1).length,
    pageScroll: document.documentElement.scrollWidth,
    pageClient: document.documentElement.clientWidth,
    tallest: Math.max(...amounts.slice(0, 20).map((el) => el.getBoundingClientRect().height)),
  };
});
check('at 320px with 120 instalments the schedule holds every row', long.rows === 120, long.rows);
check('at 320px with 120 instalments the schedule does not overflow sideways', long.schedOverflow === false, long);
check('at 320px with 120 instalments no amount is clipped', long.clipped === 0, long);
check('at 320px with 120 instalments the page does not scroll sideways', long.pageScroll <= long.pageClient + 1, { scroll: long.pageScroll, client: long.pageClient });

await browser.close();
server.close();
console.log(fails === 0 ? 'rd-layout: all checks passed' : `rd-layout: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
