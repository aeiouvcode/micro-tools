// What the reader actually gets: every invalid path answered in place, the statement's contents,
// the clipboard read-back, the contrast pairs the page uses, and the control names.
//
// Run:  node tests/ff-page.mjs
// Needs puppeteer-core and a Chrome binary. The page is served over http://127.0.0.1 because the
// clipboard API needs a secure origin; file:// does not count as one.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = join(here, '..', 'full-and-final-settlement.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const html = readFileSync(PAGE);

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0];
  if (name === '/full-and-final-settlement.html') {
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
await browser.defaultBrowserContext().overridePermissions(origin, ['clipboard-read', 'clipboard-write']);
await page.setViewport({ width: 393, height: 900 });

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return true; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
  return false;
};

const apply = (spec) => page.evaluate((fields) => {
  for (const [id, value] of Object.entries(fields)) {
    const el = document.getElementById(id);
    if (!el) throw new Error('no field ' + id);
    if (el.type === 'checkbox') el.checked = value; else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
}, spec);

const state = () => page.evaluate(() => ({
  statement: document.getElementById('statement').textContent,
  net: document.getElementById('net').textContent,
  netLabel: document.getElementById('net-label').textContent,
  errors: Array.from(document.querySelectorAll('.err')).filter((el) => el.textContent.trim()).map((el) => ({ id: el.id, text: el.textContent.trim() })),
  invalid: Array.from(document.querySelectorAll('[aria-invalid=true]')).map((el) => el.id),
}));

const BASE = { gross: '100000', lastDay: '2026-11-20', basis: 'actual', leaveDays: '10', leaveBasis: 'gross', basic: '', noticeApplies: false, noticeRequired: '30', noticeGiven: '', bonusApplies: false, bonusAnnual: '', bonusMonths: '0', gratuityApplies: false, gratuityYears: '0', tds: '5000', 'recovery-0-label': '', 'recovery-0-amount': '', 'recovery-1-label': '', 'recovery-1-amount': '', 'recovery-2-label': '', 'recovery-2-amount': '', 'paid-0-label': '', 'paid-0-amount': '', 'paid-1-label': '', 'paid-1-amount': '' };

// P7: every invalid path, each with its own message, the statement cleared, the field marked.
const PATHS = [
  ['empty gross', { ...BASE, gross: '' }, 'err-gross', 'Type an amount.'],
  ['letters in gross', { ...BASE, gross: 'abc' }, 'err-gross', 'Use digits only'],
  ['gross of zero', { ...BASE, gross: '0' }, 'err-gross', 'Use a gross above zero.'],
  ['no last working day', { ...BASE, lastDay: '' }, 'err-lastDay', 'Pick a date.'],
  ['fractional leave days', { ...BASE, leaveDays: '1.5' }, 'err-leaveDays', 'whole number'],
  ['basic needed for leave on basic', { ...BASE, leaveBasis: 'basic', basic: '' }, 'err-basic', 'monthly basic'],
  ['notice given after the last day', { ...BASE, noticeApplies: true, noticeGiven: '2026-12-01' }, 'err-noticeGiven', 'after the last working day'],
  ['letters in TDS', { ...BASE, tds: 'lots' }, 'err-tds', 'Use digits only'],
  ['recovery without an amount', { ...BASE, 'recovery-0-label': 'laptop', 'recovery-0-amount': '' }, 'err-recovery-0', 'Type an amount.'],
  ['negative recovery', { ...BASE, 'recovery-0-label': 'laptop', 'recovery-0-amount': '-500' }, 'err-recovery-0', 'positive amount'],
];

await page.goto(`${origin}/full-and-final-settlement.html`, { waitUntil: 'load' });

// ---- the gratuity input names the six-month rounding rule the section carries ------------------
const gratuityHint = await page.$eval('#hint-gratuityYears', (el) => ({
  text: el.textContent.trim(),
  display: getComputedStyle(el).display,
  width: Math.round(el.getBoundingClientRect().width),
}));
check('the gratuity input states that a part year over six months counts as a full year',
  /six months/.test(gratuityHint.text) && /section 4\(2\)/.test(gratuityHint.text) && gratuityHint.display !== 'none' && gratuityHint.width > 0,
  gratuityHint);
const first = await state();
check('nothing red before the reader types', first.errors.length === 0 && first.statement === '' && first.net === 'Nothing yet', first);

for (const [name, spec, errId, expect] of PATHS) {
  await page.goto(`${origin}/full-and-final-settlement.html`, { waitUntil: 'load' });
  await apply(spec);
  const s = await state();
  const err = s.errors.find((e) => e.id === errId);
  check(`invalid path: ${name}`, Boolean(err) && err.text.includes(expect) && s.statement === '' && s.invalid.length > 0 && s.errors.length === 1,
    { errors: s.errors, statement: s.statement.slice(0, 40), invalid: s.invalid, want: expect });
}

// P9: a valid statement, its contents, and what the copy button actually hands over.
await page.goto(`${origin}/full-and-final-settlement.html`, { waitUntil: 'load' });
await apply(BASE);
const good = await state();
const wanted = ['https://aeiouvcode.github.io/micro-tools/full-and-final-settlement.html', 'Salary 1 Nov 2026 to 20 Nov 2026', 'Leave encashment, 10 days', 'Notice', 'TDS deducted', 'Net the employee should receive: ₹95,000.00', 'The employer owes this balance'];
check('the statement carries the URL, every label, the net and the direction', wanted.every((text) => good.statement.includes(text)), wanted.filter((t) => !good.statement.includes(t)));
check('the statement has no undefined or NaN', !/undefined|NaN|null/.test(good.statement), good.statement.match(/undefined|NaN|null/));
check('the card shows the net and names the direction', good.net === '₹95,000.00' && good.netLabel === 'Net the employee should receive', { net: good.net, label: good.netLabel });

await page.click('#copy');
const clip = await page.evaluate(() => navigator.clipboard.readText());
check('the clipboard holds exactly the statement on screen', clip === good.statement, { clipChars: clip.length, screenChars: good.statement.length });
const note = await page.evaluate(() => document.getElementById('copy-note').textContent.trim());
check('the copy is announced rather than silent', note.length > 0, note);

// A second identical render, character for character (P11 through the page).
await page.goto(`${origin}/full-and-final-settlement.html`, { waitUntil: 'load' });
await apply(BASE);
const again = await state();
check('the same numbers produce the same statement twice', again.statement === good.statement, { first: good.statement.length, second: again.statement.length });

// P12: accessible names, heading order, and the contrast of every pair the page uses.
const a11y = await page.evaluate(() => {
  const name = (el) => {
    if (el.getAttribute('aria-label')) return el.getAttribute('aria-label');
    const labelled = el.getAttribute('aria-labelledby');
    if (labelled) return labelled.split(/\s+/).map((id) => (document.getElementById(id) || {}).textContent || '').join(' ').trim();
    if (el.id) { const label = document.querySelector(`label[for="${el.id}"]`); if (label) return label.textContent.trim(); }
    const wrapping = el.closest('label');
    if (wrapping) return wrapping.textContent.trim();
    if (el.tagName === 'BUTTON') return el.textContent.trim();
    return '';
  };
  const controls = Array.from(document.querySelectorAll('input,select,button,textarea'));
  const unnamed = controls.filter((el) => name(el) === '').map((el) => el.id || el.tagName);
  const headings = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6')).map((el) => Number(el.tagName[1]));
  const ordered = headings.length > 0 && headings[0] === 1 && headings.filter((h) => h === 1).length === 1
    && headings.every((h, index) => index === 0 || h <= headings[index - 1] + 1);

  const parse = (color) => {
    const match = color.match(/rgba?\(([^)]+)\)/);
    const parts = match[1].split(',').map(Number);
    return { rgb: parts.slice(0, 3), alpha: parts.length > 3 ? parts[3] : 1 };
  };
  const luminance = (rgb) => {
    const channel = (value) => { const c = value / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
  };
  const background = (el) => {
    let node = el;
    while (node) {
      const color = parse(getComputedStyle(node).backgroundColor);
      if (color.alpha > 0) return color.rgb;
      node = node.parentElement;
    }
    return [255, 255, 255];
  };
  const ratio = (a, b) => { const one = luminance(a); const two = luminance(b); const hi = Math.max(one, two); const lo = Math.min(one, two); return (hi + 0.05) / (lo + 0.05); };

  const pairs = [];
  const seen = ['h1', '.sub', 'label', '.hint', '#net', '#dir', 'ul.lines li .what small', '#lines li .amt', 'button#copy', 'footer', '.stmt', 'summary'];
  for (const selector of seen) {
    const el = document.querySelector(selector);
    if (!el) continue;
    const style = getComputedStyle(el);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    pairs.push({ selector, ratio: Number(ratio(parse(style.color).rgb, background(el)).toFixed(2)), large, size });
  }
  return { unnamed, headings, ordered, pairs };
});
check('every control has an accessible name', a11y.unnamed.length === 0, a11y.unnamed);
check('headings start at h1, one h1, no level skipped', a11y.ordered, a11y.headings);
for (const pair of a11y.pairs) {
  const floor = pair.large ? 3 : 4.5;
  check(`contrast ${pair.selector} (${pair.ratio}:1 at ${pair.size}px)`, pair.ratio >= floor, pair);
}

await browser.close();
server.close();
console.log(fails === 0 ? '\nall page checks passed' : `\n${fails} page checks failed`);
process.exit(fails === 0 ? 0 : 1);
