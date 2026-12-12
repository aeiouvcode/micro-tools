// Keyboard, accessibility-tree, contrast, target-size and clipboard checks for the salary slip page.
//
// Run:  node tests/slip-a11y.mjs
//
// Everything here is measured in the browser rather than reasoned from the stylesheet: accessible names
// and roles from the accessibility tree, contrast from the computed colours actually painted, target
// sizes from bounding boxes at a 390 CSS pixel viewport. Two things are named at the end as NOT checked,
// and only two: what a screen reader actually announces, and arrow-key behaviour on the native select.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'salary-slip-check.html';
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

const server = createServer((request, response) => {
  try {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(readFileSync(join(root, PAGE)));
  } catch { response.writeHead(404); response.end('not here'); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 900, deviceScaleFactor: 2, isMobile: true });
await page.goto(`${origin}/${PAGE}`, { waitUntil: 'load' });

// ---- 1. every control has an accessible name ----
const controls = await page.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('input, select, textarea, button')) {
    const label = el.id ? document.querySelector(`label[for="${el.id}"]`) : null;
    out.push({
      tag: el.tagName.toLowerCase(),
      id: el.id,
      labelText: label ? label.textContent.trim() : '',
      ariaLabel: el.getAttribute('aria-label') || '',
      ariaLabelledby: el.getAttribute('aria-labelledby') || '',
      text: el.tagName === 'BUTTON' ? el.textContent.trim() : '',
      disabled: el.disabled,
    });
  }
  return out;
});
const nameless = controls.filter((c) => !c.labelText && !c.ariaLabel && !c.ariaLabelledby && !c.text);
check('every input, select, textarea and button has an accessible name', nameless.length === 0, nameless);
check('the six slip fields are all present', controls.filter((c) => ['input', 'select'].includes(c.tag)).length === 6, controls.map((c) => c.id));

// ---- 2. the live regions ----
const live = await page.evaluate(() => ({
  send: document.getElementById('sendNote').getAttribute('role'),
  copy: document.getElementById('copyMsg').getAttribute('role'),
  err: document.getElementById('err').getAttribute('role'),
}));
check('the nothing-to-send line is a live region', live.send === 'status', live);
check('the copy confirmation is a live region', live.copy === 'status', live);
check('the input error is a live region', live.err === 'status', live);

// ---- 3. tab order ----
const order = [];
await page.evaluate(() => document.body.focus());
for (let i = 0; i < 12; i += 1) {
  await page.keyboard.press('Tab');
  const id = await page.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.tagName.toLowerCase()));
  if (id && order[order.length - 1] !== id) order.push(id);
}
const wanted = ['regime', 'annualGross', 'ptAnnual', 'pfWages', 'pfPrinted', 'tdsAnnual', 'copy'];
const missing = wanted.filter((id) => !order.includes(id));
check('the keyboard reaches every field and the copy button', missing.length === 0, { missing, order });
const positions = wanted.map((id) => order.indexOf(id)).filter((n) => n >= 0);
check('and reaches them in the order they appear on the page', positions.every((n, i) => i === 0 || n > positions[i - 1]), { order });

// ---- 4. the table in the accessibility tree, measured rather than assumed ----
// At 390 px the header row is hidden with a clipping rule, not display:none, so the column headers stay
// in the tree; and each cell carries a visually-hidden column label, so a reader moving cell by cell
// hears "Slip" before the number instead of a bare figure.
const snapshot = await page.accessibility.snapshot({ interestingOnly: false });
const walk = (node, out = []) => {
  if (!node) return out;
  out.push(node);
  for (const child of node.children || []) walk(child, out);
  return out;
};
const nodes = walk(snapshot);
const columnHeaders = nodes.filter((n) => n.role === 'columnheader').map((n) => (n.name || '').trim());
check('the four column headers are in the accessibility tree at 390 px', columnHeaders.length === 4, columnHeaders);
const cells = nodes.filter((n) => n.role === 'cell' || n.role === 'gridcell').map((n) => (n.name || '').trim());
const slipCells = cells.filter((n) => /^Slip /.test(n));
const computedCells = cells.filter((n) => /^Computed /.test(n));
const verdictCells = cells.filter((n) => /^Verdict /.test(n));
check('each numeric cell names its column before its number', slipCells.length === 3 && computedCells.length === 3 && verdictCells.length === 3, { slip: slipCells, computed: computedCells, verdict: verdictCells });
const headerHidden = await page.evaluate(() => getComputedStyle(document.querySelector('#lines').closest('table').querySelector('thead')).display);
check('the header row is clipped rather than display:none, which is what keeps it in the tree', headerHidden !== 'none', headerHidden);

// ---- 5. the letter and the statement ----
const boxes = await page.evaluate(() => ['message', 'statement'].map((id) => {
  const el = document.getElementById(id);
  const label = document.querySelector(`label[for="${id}"]`);
  return { id, readonly: el.readOnly, label: label ? label.textContent.trim() : '', length: el.value.length };
}));
check('both text boxes are labelled and hold text', boxes.every((b) => b.label && b.length > 0), boxes);
check('the letter is read-only, so a keyboard cannot edit it by accident', boxes.every((b) => b.readonly === true), boxes);

// ---- 6. focus is visible ----
const outline = await page.evaluate(() => {
  const el = document.getElementById('copy');
  el.focus();
  const style = getComputedStyle(el);
  return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
});
check('a focused control keeps a visible outline', outline.outlineStyle !== 'none' && outline.outlineWidth !== '0px', outline);

// ---- 7. contrast, computed from the painted colours ----
// WCAG 2.1 relative luminance: linearise each channel, then (L1 + 0.05) / (L2 + 0.05). The background is
// taken from the nearest ancestor with an opaque background, because a muted colour can come from opacity
// and the stylesheet value would then be the wrong input.
const contrast = await page.evaluate(() => {
  const parse = (value) => {
    const m = value.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const parts = m[1].split(',').map((n) => Number(n.trim()));
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  };
  const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
  const backgroundOf = (el) => {
    let node = el;
    while (node) {
      const bg = parse(getComputedStyle(node).backgroundColor);
      if (bg && bg.a === 1) return bg;
      node = node.parentElement;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  };
  const luminance = (c) => {
    const channel = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
    return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
  };
  const ratio = (el) => {
    const style = getComputedStyle(el);
    const fg = over(parse(style.color), backgroundOf(el));
    const bg = backgroundOf(el);
    const l1 = luminance(fg), l2 = luminance(bg);
    const hi = Math.max(l1, l2), lo = Math.min(l1, l2);
    return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
  };
  const size = (el) => parseFloat(getComputedStyle(el).fontSize);
  const sample = (selector, label) => {
    const el = document.querySelector(selector);
    if (!el) return { label, missing: true };
    return { label, ratio: ratio(el), fontSize: size(el), bold: Number(getComputedStyle(el).fontWeight) >= 700 };
  };
  return [
    sample('h1', 'heading'),
    sample('.sub', 'sub-line'),
    sample('label', 'field label'),
    sample('.note', 'muted note'),
    sample('#verdictNote', 'verdict note'),
    sample('#verdictFigure', 'verdict figure'),
    sample('#copy', 'copy button'),
    sample('footer', 'footer'),
    sample('#lines td:nth-child(4)', 'verdict cell'),
  ];
});
const need = (s) => (s.fontSize >= 24 || (s.fontSize >= 18.66 && s.bold) ? 3 : 4.5);
const contrastFails = contrast.filter((s) => !s.missing && s.ratio < need(s));
check('every sampled text meets 4.5:1, or 3:1 where it is large or bold', contrastFails.length === 0, contrastFails.map((s) => `${s.label} ${s.ratio}:1 at ${s.fontSize}px, needs ${need(s)}`));
console.log(`     contrast: ${contrast.map((s) => `${s.label} ${s.ratio}:1`).join(', ')}`);

// ---- 8. target size: 44 by 44 CSS pixels at 390 px ----
const targets = await page.evaluate(() => [...document.querySelectorAll('input, select, textarea, button')].map((el) => {
  const r = el.getBoundingClientRect();
  return { id: el.id || el.tagName.toLowerCase(), w: Math.round(r.width), h: Math.round(r.height) };
}));
const small = targets.filter((t) => t.w < 44 || t.h < 44);
check('every control is at least 44 by 44 CSS pixels', small.length === 0, small);

// ---- 9. the clipboard path ----
{
  const clip = await page.evaluate(async () => {
    let copied = null;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { copied = text; } }, configurable: true });
    document.getElementById('copy').click();
    await new Promise((resolve) => setTimeout(resolve, 80));
    return { copied, box: document.getElementById('message').value, msg: document.getElementById('copyMsg').textContent };
  });
  check('Copy puts the letter on the clipboard', clip.copied !== null && clip.copied.length > 200, { length: clip.copied ? clip.copied.length : null });
  check('the clipboard holds exactly what the box shows, not a re-rendered copy', clip.copied === clip.box, { copied: (clip.copied || '').slice(0, 60), box: clip.box.slice(0, 60) });
  check('and the page says it copied', /Copied/.test(clip.msg), clip.msg);
}

await browser.close();
server.close();

console.log(`
measured in the browser: accessible names, roles and column headers from the accessibility tree; contrast from
the painted colours against WCAG 2.1 relative luminance at 4.5:1 body and 3:1 large; 44 by 44 CSS pixel targets
at a 390 px viewport; tab order through all seven controls; read-only state; focus outline; and the clipboard
path, including that the clipboard holds exactly what the box shows.
NOT measured, and named so the gap is not implied: what a screen reader actually announces, and arrow-key
behaviour on the native select. Both need a person or a device.`);

console.log(fails === 0 ? '\nslip-a11y: keyboard, tree, contrast, target size and clipboard checks pass' : `\nslip-a11y: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
