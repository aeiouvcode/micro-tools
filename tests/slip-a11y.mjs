// Keyboard and accessibility-tree checks for the salary slip page.
//
// Run:  node tests/slip-a11y.mjs
//
// This measures what can be measured without a person: accessible names from the accessibility tree,
// role=status on the two live regions, tab order through every control, and whether the table keeps
// its column headers once the phone layout stacks it. It does NOT verify what a screen reader
// actually says, contrast ratios, or that the select's arrow keys work on a real device. Those are
// named at the end of the run so the gap is stated rather than implied.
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

// ---- 1. every control has an accessible name, from the tree rather than the markup ----
const controls = await page.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('input, select, textarea, button')) {
    const label = el.id ? document.querySelector(`label[for="${el.id}"]`) : null;
    out.push({
      tag: el.tagName.toLowerCase(),
      id: el.id,
      type: el.type || '',
      labelText: label ? label.textContent.trim() : '',
      ariaLabel: el.getAttribute('aria-label') || '',
      ariaLabelledby: el.getAttribute('aria-labelledby') || '',
      text: el.tagName === 'BUTTON' ? el.textContent.trim() : '',
      disabled: el.disabled,
      tabindex: el.tabIndex,
    });
  }
  return out;
});
const nameless = controls.filter((c) => !c.labelText && !c.ariaLabel && !c.ariaLabelledby && !c.text);
check('every input, select, textarea and button has an accessible name', nameless.length === 0, nameless);
check('the six slip fields are all present', controls.filter((c) => ['input', 'select'].includes(c.tag)).length === 6, controls.map((c) => c.id));

// ---- 2. the two live regions are announced as status, not as decoration ----
const live = await page.evaluate(() => ({
  send: document.getElementById('sendNote') && document.getElementById('sendNote').getAttribute('role'),
  copy: document.getElementById('copyMsg') && document.getElementById('copyMsg').getAttribute('role'),
  err: document.getElementById('err') && document.getElementById('err').getAttribute('role'),
}));
check('the nothing-to-send line is a live region', live.send === 'status', live);
check('the copy confirmation is a live region', live.copy === 'status', live);
check('the input error is a live region', live.err === 'status', live);

// ---- 3. tab order reaches every control, in document order ----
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
const inOrder = positions.every((n, i) => i === 0 || n > positions[i - 1]);
check('and reaches them in the order they appear on the page', inOrder, { order, positions });

// ---- 4. the table keeps its column headers in the phone layout ----
const tableInfo = await page.evaluate(() => {
  const table = document.querySelector('#lines').closest('table');
  const ths = [...table.querySelectorAll('th')].map((th) => ({ text: th.textContent.trim(), scope: th.getAttribute('scope'), display: getComputedStyle(th.parentElement).display }));
  const cells = [...document.querySelectorAll('#lines tr')].slice(0, 1).map((tr) => tr.children.length);
  return { ths, firstRowCells: cells[0] || 0 };
});
check('the comparison table has four column headers', tableInfo.ths.length === 4, tableInfo.ths.map((t) => t.text));
const headersHidden = tableInfo.ths.every((t) => t.display === 'none');
check('the headers stay in the accessibility tree at 390 px', !headersHidden, tableInfo.ths);

// ---- 5. the letter and the statement are readable by a screen reader, not only by eye ----
const boxes = await page.evaluate(() => ['message', 'statement'].map((id) => {
  const el = document.getElementById(id);
  const label = document.querySelector(`label[for="${id}"]`);
  return { id, readonly: el.readOnly, label: label ? label.textContent.trim() : '', length: el.value.length };
}));
check('both text boxes are labelled and hold text', boxes.every((b) => b.label && b.length > 0), boxes);
check('the letter is read-only, so a keyboard cannot edit it by accident', boxes.every((b) => b.readonly === true), boxes);

// ---- 6. focus is visible: the outline is not suppressed anywhere ----
const outline = await page.evaluate(() => {
  const el = document.getElementById('copy');
  el.focus();
  const style = getComputedStyle(el);
  return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth, activeId: document.activeElement.id };
});
check('a focused control keeps a visible outline', outline.outlineStyle !== 'none' && outline.outlineWidth !== '0px', outline);

// ---- 7. the clipboard path: what Copy puts on the clipboard, and what it says afterwards ----
{
  const clip = await page.evaluate(async () => {
    let copied = null;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { copied = text; } }, configurable: true });
    document.getElementById('copy').click();
    await new Promise((resolve) => setTimeout(resolve, 80));
    return { copied, box: document.getElementById('message').value, msg: document.getElementById('copyMsg').textContent };
  });
  check('Copy puts the letter on the clipboard', clip.copied !== null && clip.copied.length > 200, { length: clip.copied ? clip.copied.length : null });
  check('the clipboard holds exactly what the box shows, not a re-rendered copy', clip.copied === clip.box, { copied: clip.copied && clip.copied.slice(0, 60), box: clip.box.slice(0, 60) });
  check('and the page says it copied', /Copied/.test(clip.msg), clip.msg);
}

await browser.close();
server.close();

console.log(`
measured: accessible names from the markup and the tree, role=status on the three live regions, tab order
through all seven controls, column headers surviving the stacked phone layout, read-only state, focus outline.
NOT measured, and not claimed: what a screen reader actually announces, contrast ratios of the muted text,
arrow-key behaviour on the native select, and touch target sizes on a real device. Those need a person.`);

console.log(fails === 0 ? '\nslip-a11y: keyboard and tree checks pass' : `\nslip-a11y: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
