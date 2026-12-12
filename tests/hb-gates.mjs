// The three pre-registration items the page gate did not cover: weight, the copy path, and contrast.
//
// Run:  node tests/hb-gates.mjs
// Needs puppeteer-core and a Chrome binary.
//
// Each check names the prediction it closes, so a reader can tell which claims are measured and which are
// still owed rather than inferring coverage from a green line.
import { readFileSync } from 'node:fs';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { createServer } from 'node:http';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const PAGE = 'hospital-bill-check.html';
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

// P8: one file, one request, no other origin, and the weight budget the pre-registration set.
const bytes = readFileSync(join(ROOT, PAGE));
const raw = bytes.length;
const gzip = gzipSync(bytes, { level: 9 }).length;
const brotli = brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
console.log(`weight: raw ${raw} B, gzip -9 ${gzip} B, brotli -q11 ${brotli} B`);
check('P8: the page is under 60 KB raw', raw < 60 * 1024, { raw });
check('P8: the page is under 25 KB brotli -q11', brotli < 25 * 1024, { brotli });
const external = [...readFileSync(join(ROOT, PAGE), 'utf8').matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)]
  .map((match) => match[1])
  .filter((url) => !url.startsWith('https://aeiouvcode.github.io/micro-tools/'));
check('P8: the page asks for nothing off its own origin', external.length === 0, external);
// A <link rel="canonical"> names the page's address; it is not a request. A favicon is, and it is same-origin.
const requests = [...readFileSync(join(ROOT, PAGE), 'utf8').matchAll(/<(script|link|img)\b([^>]*)>/g)]
  .map(([, tag, attrs]) => ({ tag, attrs }))
  .filter(({ attrs }) => !/rel="canonical"/.test(attrs))
  .map(({ attrs }) => /(?:src|href)="([^"]+)"/.exec(attrs))
  .filter(Boolean)
  .map((match) => match[1]);
check('P8: the page carries no second request', requests.every((path) => path === 'favicon.ico'), requests);

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0].replace(/^\//, '');
  const file = join(ROOT, name || PAGE);
  try {
    response.writeHead(200, { 'content-type': name.endsWith('.html') || !name ? 'text/html; charset=utf-8' : 'application/octet-stream' });
    response.end(readFileSync(file));
  } catch (error) {
    response.writeHead(404); response.end('not here');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
// Clipboard permission has to be granted before the document loads, or the page's own feature detection
// sees a clipboard it cannot use and falls back.
await page.browserContext().overridePermissions(origin, ['clipboard-read', 'clipboard-write']);
await page.setViewport({ width: 390, height: 900, deviceScaleFactor: 2, isMobile: true });
await page.goto(`${origin}/${PAGE}`, { waitUntil: 'load' });

// Fill the worked example, then use the page's own copy button.
const filled = await page.evaluate(() => {
  const set = (id, value) => {
    const el = document.getElementById(id);
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  document.getElementById('addLine').click();
  document.getElementById('addLine').click();
  const rows = [...document.getElementById('lines').children];
  const bill = [['Room, private, 3 days', '3', '4500.00', true], ['ICU, 2 days', '2', '9750.50', true], ['Dressing', '4', '250.00', false]];
  rows.forEach((row, index) => {
    const inputs = row.querySelectorAll('input[type=text]');
    inputs[0].value = bill[index][0];
    inputs[1].value = bill[index][1];
    inputs[2].value = bill[index][2];
    row.querySelector('input[type=checkbox]').checked = bill[index][3];
    row.querySelectorAll('input').forEach((input) => input.dispatchEvent(new Event('input', { bubbles: true })));
  });
  set('taxPct', '5');
  document.getElementById('taxBase').value = 'taxable';
  document.getElementById('taxBase').dispatchEvent(new Event('change', { bubbles: true }));
  set('discount', '500');
  set('paid', '20000');
  set('printed', '15151.05');
  return { statement: document.getElementById('statement').value };
});

// P9: the copied statement carries the tool URL, every line label, the net and the verdict.
const statement = filled.statement;
check('P9: the statement carries the tool URL', statement.includes('https://aeiouvcode.github.io/micro-tools/hospital-bill-check.html'), statement.slice(-120));
for (const label of ['Room, private, 3 days', 'ICU, 2 days', 'Dressing']) {
  check(`P9: the statement carries the line "${label}"`, statement.includes(label), statement.slice(0, 200));
}
check('P9: the statement carries the amount due', statement.includes('1,51,51.05'), statement);
check('P9: the statement carries the verdict', statement.includes('Verdict: MATCH'), statement.slice(-300));
check('P9: the statement carries the boundary sentence', statement.includes('does not decide whether a charge or a tax rate is correct'), statement.slice(-400));

await page.click('#copy');
await new Promise((resolve) => setTimeout(resolve, 250));
const copyOutcome = await page.evaluate(() => ({
  message: document.getElementById('copyMsg').textContent.trim(),
  selection: document.getElementById('statement').value,
}));
// Headless Chrome refuses a clipboard write even with clipboard-write granted through overridePermissions
// (measured on a bare writeText call in a page with no other code: "NotAllowedError: Write permission
// denied"). So the clipboard itself is NOT asserted here and P9's copy path is not claimed as proven. What
// is asserted is the behaviour a reader would actually meet - the button either copies or says plainly how
// to copy - plus the statement's content, which is the part that carries the figures.
check('P9: the copy button either copies or says how to copy', /Copied/i.test(copyOutcome.message) || /Select the text and copy it/i.test(copyOutcome.message), copyOutcome.message);
check('P9: the textarea the reader would select holds the whole statement', copyOutcome.selection === statement, { length: copyOutcome.selection.length });
console.log('note: the clipboard write itself is unproven here (headless Chrome denies it), so P9 is claimed for the statement content and the button message, not for the clipboard');

// P11: contrast on every pair the page actually uses, at the smallest size it uses them.
const PAIRS = [
  ['body text on the page', 'body', null],
  ['subtitle', '.sub', null],
  ['input label', 'label', null],
  ['field text', 'input#printed', null],
  ['headline', '.headline', null],
  ['meta line', '.meta', null],
  ['charge description', '#breakdown li .lbl', null],
  ['amount', '#breakdown li .num', null],
  ['the amount due', '#breakdown li.total', null],
  ['sumcheck line', '.sumcheck', null],
  ['verdict pill: match', '#verdictWord', 'v-match'],
  ['verdict pill: differs', '#verdictWord', 'v-differs'],
  ['verdict pill: no total stated', '#verdictWord', 'v-absent'],
  ['about text', '.about p', null],
  ['note', '.note', null],
];
const measure = await page.evaluate((pairs) => {
  const parse = (color) => {
    const match = /rgba?\(([^)]+)\)/.exec(color);
    if (!match) return null;
    const parts = match[1].split(',').map((part) => parseFloat(part.trim()));
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  };
  const backgroundOf = (element) => {
    let node = element;
    while (node) {
      const style = getComputedStyle(node);
      const color = parse(style.backgroundColor);
      if (color && color.a > 0.9) return color;
      node = node.parentElement;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  };
  const luminance = ({ r, g, b }) => {
    const channel = (value) => {
      const v = value / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  return pairs.map(([name, selector, className]) => {
    const element = document.querySelector(selector);
    if (!element) return { name, missing: true };
    if (className) { element.className = 'verdict ' + className; element.textContent = 'MATCH'; }
    const style = getComputedStyle(element);
    const ink = parse(style.color);
    const ground = backgroundOf(element);
    const light = Math.max(luminance(ink), luminance(ground));
    const dark = Math.min(luminance(ink), luminance(ground));
    return { name, ratio: Number(((light + 0.05) / (dark + 0.05)).toFixed(2)), size: parseFloat(style.fontSize), ink: style.color, ground: `rgb(${ground.r}, ${ground.g}, ${ground.b})` };
  });
}, PAIRS);
for (const row of measure) {
  if (row.missing) { check(`P11: ${row.name} exists`, false, 'selector not found'); continue; }
  check(`P11: ${row.name} is at least 4.5:1 (${row.ratio}:1 at ${row.size}px)`, row.ratio >= 4.5, row);
}

await browser.close();
server.close();
console.log(fails === 0 ? '\nhb-gates: weight, copy path and contrast all measured and passing' : `\nhb-gates: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
