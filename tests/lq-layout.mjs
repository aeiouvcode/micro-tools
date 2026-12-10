// The layout claim, measured on the built page at five widths: the four things the reader needs
// are actually rendered (computed display, a non-zero box), the page does not scroll sideways,
// and an eight-digit rupee total still fits on the narrowest phone.
//
// Run:  node tests/lq-layout.mjs
// Needs puppeteer-core and a Chrome binary.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = join(here, '..', 'loan-payoff-quote-check.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const html = readFileSync(PAGE);

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0];
  if (name === '/loan-payoff-quote-check.html') {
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
  principal: '3000000.00', rate: '9.25', term: '240', emisPaid: '36',
  lastEmi: '2026-11-12', payoffDate: '2026-12-12', basis: 'daily', gstPct: '18',
  qOutstanding: '2017864.43', qInterest: '160000.00', qCharges: '0.00', qGst: '0.00', qTotal: '2177864.43',
};
const BIG = { ...FORM, qOutstanding: '10000000.00', qInterest: '160000.00', qTotal: '10160000.00' };

async function fill(values) {
  await page.evaluate((vals) => {
    for (const [id, value] of Object.entries(vals)) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.value = String(value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, values);
  await new Promise((resolve) => setTimeout(resolve, 40));
}

const WIDTHS = [320, 393, 430, 431, 900];

for (const width of WIDTHS) {
  await page.setViewport({ width, height: 900 });
  await page.goto(`${origin}/loan-payoff-quote-check.html`, { waitUntil: 'load' });
  await fill(FORM);
  const state = await page.evaluate(() => {
    const seen = {};
    const box = (el) => {
      if (!el) return { ok: false, why: 'missing' };
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return { ok: style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0, display: style.display, w: Math.round(rect.width), h: Math.round(rect.height) };
    };
    seen.card = box(document.getElementById('verdictCard'));
    seen.amount = box(document.querySelector('#lines li .amt'));
    seen.copy = box(document.getElementById('copy'));
    seen.statement = box(document.getElementById('statement'));
    const doc = document.scrollingElement;
    seen.scroll = { width: doc.scrollWidth, client: doc.clientWidth };
    seen.verdict = document.getElementById('verdictWord').textContent;
    return seen;
  });
  const rendered = ['card', 'amount', 'copy', 'statement'].every((key) => state[key] && state[key].ok);
  check(`${width}px: the verdict card, a line amount, the copy button and the statement are rendered`, rendered, state);
  check(`${width}px: the page does not scroll sideways`, state.scroll.width <= state.scroll.client + 1, state.scroll);
}

// The eight-digit case at the narrowest width: the figure must fit, not clip.
await page.setViewport({ width: 320, height: 900 });
await page.goto(`${origin}/loan-payoff-quote-check.html`, { waitUntil: 'load' });
await fill(BIG);
const wide = await page.evaluate(() => {
  const doc = document.scrollingElement;
  const amounts = [...document.querySelectorAll('#lines li .amt')];
  const clipped = amounts.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent);
  return { width: doc.scrollWidth, client: doc.clientWidth, clipped, total: amounts.length ? amounts[amounts.length - 1].textContent : '' };
});
check('320px with a ₹1,01,60,000.00 total: no sideways scroll', wide.width <= wide.client + 1, wide);
check('320px with a ₹1,01,60,000.00 total: no amount is clipped by its own box', wide.clipped.length === 0, wide);
check('320px with a ₹1,01,60,000.00 total: the figure reads in Indian grouping', /₹1,01,60,000\.00/.test(wide.total), wide.total);

await browser.close();
server.close();
console.log(fails === 0 ? 'lq-layout: all checks passed' : `lq-layout: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
