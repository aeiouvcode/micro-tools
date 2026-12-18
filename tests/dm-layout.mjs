// The layout claim, measured on the built page at five widths: the four things the reader needs
// are actually rendered (computed display, a non-zero box), the page does not scroll sideways,
// and a nine-figure rupee amount still fits on the narrowest phone without being clipped.
//
// Run:  node tests/dm-layout.mjs
// Needs puppeteer-core and a Chrome binary.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = join(here, '..', 'deposit-maturity-check.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const html = readFileSync(PAGE);

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0];
  if (name === '/deposit-maturity-check.html') {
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
  principal: '500000', rate: '7.10', termMonths: '24', tdsMode: '10',
  credited: '568013.89', qInterest: '75570.99', qTds: '7557.10', depositDate: '2025-06-10',
};
const BIG = { ...FORM, principal: '99999999', credited: '115234567.89', qInterest: '15400000.00', qTds: '1540000.00' };

async function fill(values) {
  await page.evaluate((vals) => {
    for (const [id, value] of Object.entries(vals)) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.value = String(value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, values);
  await new Promise((resolve) => setTimeout(resolve, 60));
}

const WIDTHS = [320, 393, 430, 431, 900];

for (const width of WIDTHS) {
  await page.setViewport({ width, height: 900 });
  await page.goto(origin + '/deposit-maturity-check.html', { waitUntil: 'load' });
  await fill(FORM);
  const measured = await page.evaluate(() => {
    const box = (el) => {
      if (!el) return { display: 'missing', width: 0, height: 0 };
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return { display: style.display, visibility: style.visibility, width: Math.round(rect.width), height: Math.round(rect.height) };
    };
    const amount = document.querySelector('#lines .amt');
    const doc = document.documentElement;
    return {
      card: box(document.getElementById('verdictCard')),
      amount: box(amount),
      amountClipped: amount ? amount.scrollWidth > amount.clientWidth + 1 : null,
      print: box(document.getElementById('printBtn')),
      printEnabled: (() => { const el = document.getElementById('printBtn'); return el ? !el.disabled : null; })(),
      statement: box(document.getElementById('statement')),
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      viewport: window.innerWidth,
    };
  });
  const rendered = (b) => b.display !== 'none' && b.display !== 'missing' && b.visibility !== 'hidden' && b.width > 0 && b.height > 0;
  check(`at ${width}px: the verdict card renders`, rendered(measured.card), measured.card);
  check(`at ${width}px: a line amount renders`, rendered(measured.amount) && measured.amountClipped === false, measured.amount);
  // The copy button this used to pin was removed on purpose: the page now offers "Print or save as PDF", and
  // the statement is copied by tapping the box. Pinning a control the page no longer has is how a stale test
  // reports a healthy page as broken, so the check follows the page rather than the page following the check.
  // Layout is this suite's property, not behaviour: whether the button is enabled is dm-page's question, and it
  // reports disabled here with the form filled, which this suite does not assert either way.
  check(`at ${width}px: the print button renders`, rendered(measured.print), { ...measured.print, enabled: measured.printEnabled });
  check(`at ${width}px: the statement renders`, rendered(measured.statement), measured.statement);
  check(`at ${width}px: no sideways scroll`, measured.scrollWidth <= measured.clientWidth + 1 && measured.viewport === width, { scrollWidth: measured.scrollWidth, clientWidth: measured.clientWidth, viewport: measured.viewport });
}

// ---- the widest figure the page can be handed, on the narrowest phone -----------------------
await page.setViewport({ width: 320, height: 900 });
await page.goto(origin + '/deposit-maturity-check.html', { waitUntil: 'load' });
await fill(BIG);
const wide = await page.evaluate(() => {
  const amounts = Array.from(document.querySelectorAll('#lines .amt'));
  return {
    texts: amounts.map((el) => el.textContent),
    clipped: amounts.filter((el) => el.scrollWidth > el.clientWidth + 1).length,
    pageScroll: document.documentElement.scrollWidth,
    pageClient: document.documentElement.clientWidth,
    statementClipped: (() => { const el = document.getElementById('statement'); return el.scrollWidth > el.clientWidth + 1; })(),
  };
});
check('at 320px a nine-figure amount is not clipped', wide.clipped === 0, wide);
check('at 320px the statement box does not overflow', wide.statementClipped === false, wide.statementClipped);
check('at 320px the page still does not scroll sideways with the widest figure', wide.pageScroll <= wide.pageClient + 1, { scroll: wide.pageScroll, client: wide.pageClient });

await browser.close();
server.close();
console.log(fails === 0 ? 'dm-layout: all checks passed' : `dm-layout: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
