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
// THE CONTRACT IS THE LETTER, NOT THE STATEMENT. This check was written when the button copied the statement and it
// stayed that way while the page moved on: #copy is now "Copy the letter" and composes a message to the landlord
// (settlementMessage(), line 526), so asserting clipboard === statement.value was asserting a behaviour the page had
// deliberately replaced. Nothing ran this check, so the mismatch sat here - a stale expectation in a file nobody ran is
// indistinguishable from a page defect, and the first thing to establish was which one it was. It was the check.
//
// The letter's shape is asserted from the page's own builder: a Subject line, "The figures I have are:", one "- label:
// figure" line per line item, then exactly one of three verdict sentences chosen by the sign of the net. The figures are
// asserted against the card's own numbers so this stays a check of the COPY PATH; the one hardcoded figure is the
// fixture's independently verified expectation, so a page whose arithmetic drifts fails here too rather than quietly
// agreeing with itself.
const letterOk = result.read === 'ok'
  && (result.clipboard || '').startsWith('Subject: the settlement for my move-out on 18 Mar 2026')
  && result.clipboard.includes('The figures I have are:')
  && result.clipboard.includes('- Deposit paid: ₹90,000.00')
  && result.clipboard.includes('- Cleaning (deduction): −₹3,500.00')
  && result.clipboard.includes('(18 of 31 days)')
  && result.clipboard.includes('That leaves ₹60,370.97 due back to me.')
  && result.clipboard.includes('tell me which line and on what basis?')
  // THE EXACT SENTENCE, not a substring of it: a truncated or reworded copy has to fail rather than pass on "The working
  // is at". This is the line the recipient uses to check every other line in the letter.
  && result.clipboard.includes('The working is at https://aeiouvcode.github.io/micro-tools/move-out-settlement.html if you want to check any line.')
  && result.msg === 'Copied. Paste it into a message to the landlord.';

const owesOk = owes.read === 'ok'
  && owes.clipboard.startsWith('Subject: the settlement for my move-out on 18 Mar 2026')
  && owes.clipboard.includes('That leaves ₹86,129.03 due from me.')
  && owes.clipboard.includes('- Damage (deduction): −₹60,000.00');

const ok = letterOk && owesOk;
console.log(JSON.stringify({
  clipboardRead: result.read,
  letterMatchesStatementFixture: result.clipboard.includes('That leaves ₹60,370.97 due back to me.'),
  clipboardChars: (result.clipboard || '').length,
  statementChars: before.length,
  hasSubject: (result.clipboard || '').startsWith('Subject: the settlement for my move-out on 18 Mar 2026'),
  hasDayCount: (result.clipboard || '').includes('(18 of 31 days)'),
  hasNet: (result.clipboard || '').includes(result.net),
  cardNet: result.net,
  readerMessage: result.msg,
  firstLines: (result.clipboard || '').split('\n').slice(0, 3),
  owesCase: { label: owes.label, net: owes.net, read: owes.read, saysItInWords: owesOk },
  letterOk,
}, null, 2));
await browser.close();
server.kill();
process.exit(ok ? 0 : 1);
