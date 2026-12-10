// Real end-to-end copy test: a trusted click, a granted clipboard, a read-back.
// Needs puppeteer-core (npm i puppeteer-core) and a Chrome binary.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import puppeteer from 'puppeteer-core';

const PORT = 8765;
// Serve the directory the page actually lives in, resolved from this file, so the
// harness runs from a bare checkout. A missing page is a loud failure: a copy test
// that silently cannot run is worse than one that fails.
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const pagePath = join(root, 'move-out-settlement.html');
if (!existsSync(pagePath)) throw new Error(`copy-real: no page at ${pagePath}`);
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu'],
});
const context = browser.defaultBrowserContext();
await context.overridePermissions(`http://localhost:${PORT}`, ['clipboard-read', 'clipboard-write']);
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 900 });
await page.goto(`http://localhost:${PORT}/move-out-settlement.html`, { waitUntil: 'load' });

await page.evaluate(() => {
  const set = (id, v) => { const el = document.getElementById(id); el.value = v; if (el.type === 'checkbox') el.checked = v === true; };
  set('rent', '45,000'); set('lastDay', '2026-03-18'); set('rentPaid', '0'); set('deposit', '90,000');
  document.getElementById('addDeduction').click();
  set('deduction-0-label', 'Cleaning'); set('deduction-0-amount', '3,500');
  set('hasNotice', true); document.getElementById('noticeFields').hidden = false;
  set('noticeRequired', '30'); set('noticeGiven', '2026-02-10');
  document.dispatchEvent(new Event('input', { bubbles: true }));
});

const before = await page.evaluate(() => document.getElementById('statement').value);
await page.click('#copy');
await new Promise((r) => setTimeout(r, 300));
const result = await page.evaluate(async () => {
  const out = { msg: document.getElementById('copyMsg').textContent, net: document.getElementById('net').textContent };
  try { out.clipboard = await navigator.clipboard.readText(); out.read = 'ok'; }
  catch (e) { out.read = 'refused: ' + e.name + ': ' + e.message; }
  out.statement = document.getElementById('statement').value;
  return out;
});

// Second pass: the tenant owes. The same trusted click must hand over a statement
// that says so in words, not just a negative number.
await page.evaluate(() => {
  const set = (id, v) => { const el = document.getElementById(id); el.value = v; if (el.type === 'checkbox') el.checked = v === true; };
  set('rent', '45000'); set('lastDay', '2026-03-18'); set('rentPaid', '0'); set('deposit', '0');
  set('deduction-0-label', 'Damage'); set('deduction-0-amount', '60000');
  document.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.click('#copy');
await new Promise((r) => setTimeout(r, 300));
const owes = await page.evaluate(async () => {
  const out = { label: document.getElementById('netLabel').textContent, net: document.getElementById('net').textContent };
  try { out.clipboard = await navigator.clipboard.readText(); out.read = 'ok'; } catch (e) { out.read = 'refused: ' + e.name; }
  return out;
});
const owesOk = owes.read === 'ok'
  && owes.label === 'The tenant still owes'
  && owes.clipboard.includes('Net the tenant still owes: ' + owes.net)
  && owes.clipboard.includes('balance is due from the tenant');

const ok = result.read === 'ok' && result.clipboard === before && before.length > 0 && owesOk;
console.log(JSON.stringify({
  clipboardRead: result.read,
  identicalToRenderedStatement: result.clipboard === before,
  clipboardChars: (result.clipboard || '').length,
  statementChars: before.length,
  hasUrl: (result.clipboard || '').includes('https://aeiouvcode.github.io/micro-tools/move-out-settlement.html'),
  hasDayCount: (result.clipboard || '').includes('(18 of 31 days)'),
  hasNet: (result.clipboard || '').includes(result.net),
  cardNet: result.net,
  readerMessage: result.msg,
  firstLines: (result.clipboard || '').split('\n').slice(0, 3),
  owesCase: { label: owes.label, net: owes.net, read: owes.read, saysItInWords: owesOk },
}, null, 2));
await browser.close();
server.kill();
process.exit(ok ? 0 : 1);
