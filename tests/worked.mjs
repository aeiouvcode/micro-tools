// Worked examples against the pages as this repo builds them: fill the fields, read what the page
// shows, compare with a value computed independently and written into the case file. The expected
// value is never taken from the page.
//
// Run:  node tests/worked.mjs            (all cases)
//       node tests/worked.mjs --tool emi-prepayment.html
// Needs puppeteer-core and a Chrome binary. Pages are served from this directory, not from the
// deployed site, so a case fails when the repo's page is wrong even if the deployed one is older.
//
// A case is: { tool, set, read, expect, textContains, click, clickId, clickText, note }.
//   set   field id to value. A key of the form "radio:name=value" ticks a radio, "check:id" a box.
//   read  label to element id; a field reads .value, anything else reads textContent.
//   expect label to number or string. Numbers compare at the precision the page displays, so a
//          figure shown to the paisa must match to the paisa and a whole rupee to the rupee.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const cases = JSON.parse(readFileSync(join(here, 'worked-cases.json'), 'utf8'));
const only = process.argv.includes('--tool') ? process.argv[process.argv.indexOf('--tool') + 1] : null;

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0].replace(/^\//, '');
  const file = join(ROOT, name);
  if (!name || !existsSync(file)) {
    response.writeHead(404, { 'content-type': 'text/plain' });
    response.end('not here');
    return;
  }
  response.writeHead(200, { 'content-type': name.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
  response.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const results = [];

for (const c of cases) {
  if (only && c.tool !== only) continue;
  const page = await browser.newPage();
  await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 2, isMobile: true });
  await page.goto(origin + '/' + c.tool, { waitUntil: 'load', timeout: 60000 });
  const got = await page.evaluate((spec) => {
    for (const [id, value] of Object.entries(spec.set || {})) {
      if (id.startsWith('radio:')) {
        const [name, want] = id.slice(6).split('=');
        const el = document.querySelector(`input[name="${name}"][value="${want}"]`);
        if (!el) return { error: 'no radio ' + name + '=' + want };
        el.checked = true;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        continue;
      }
      if (id.startsWith('check:')) {
        const el = document.getElementById(id.slice(6));
        if (!el) return { error: 'no checkbox #' + id.slice(6) };
        el.checked = value === true || value === 'true';
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        continue;
      }
      const el = document.getElementById(id);
      if (!el) return { error: 'no element #' + id };
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (spec.clickText) {
      const target = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === spec.clickText);
      if (target) target.click();
    }
    if (spec.clickId) { const t = document.getElementById(spec.clickId); if (t) t.click(); }
    const btn = document.querySelector('button:not(.secondary):not(.ghost)');
    if (spec.click && btn) btn.click();
    const out = {};
    for (const [label, id] of Object.entries(spec.read || {})) {
      const el = document.getElementById(id);
      if (!el) { out[label] = null; continue; }
      const isField = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
      out[label] = (isField ? el.value : el.textContent).trim();
    }
    const fieldText = [...document.querySelectorAll('input,textarea')].map((e) => e.value || '').join(' ');
    out._text = (document.body.innerText + ' ' + fieldText).replace(/\s+/g, ' ');
    return out;
  }, c);

  const problems = [];
  if (got.error) problems.push(got.error);
  for (const [label, want] of Object.entries(c.expect || {})) {
    const raw = got[label];
    const digits = String(raw).replace(/[^0-9.\-]/g, '');
    const decimals = (digits.split('.')[1] || '').length;
    const tolerance = decimals === 0 ? 0.5 : 0.5 * 10 ** -decimals + 1e-9;
    const isNum = typeof want === 'number';
    const ok = isNum ? Math.abs(Number(digits) - want) <= tolerance : String(raw).trim() === String(want).trim();
    if (!ok) problems.push(`${label}: page shows "${raw}", expected ${want}`);
  }
  for (const needle of c.textContains || []) {
    if (!got._text.includes(needle)) problems.push(`page text lacks "${needle}"`);
  }
  results.push({ tool: c.tool, note: c.note, pass: problems.length === 0, problems });
  await page.close();
}

await browser.close();
server.close();
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.tool}${r.pass ? '' : '\n        ' + r.problems.join('\n        ')}`);
const passed = results.filter((r) => r.pass).length;
console.log(`\nworked examples: ${passed} of ${results.length} pass over ${new Set(results.map((r) => r.tool)).size} pages`);
process.exit(passed === results.length ? 0 : 1);
