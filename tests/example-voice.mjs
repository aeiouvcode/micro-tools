// Whose figures is the page talking about?
//
// Run:  node tests/example-voice.mjs
// Needs puppeteer-core and a Chrome binary.
//
// The notice page shipped an example state whose body said "so this much is recovered from you" three lines under a
// header saying the figures were not the reader's settlement. The first-person version of that defect had already
// been fixed and checked; nobody ran the same check one pronoun over. A disclaimer above a false sentence does not
// make the sentence true, so the test is on the sentence and on the payload the copy control actually hands over.
//
// WIDTH OF THIS INSTRUMENT, because the last three checks on this lane each answered a narrower question than they
// appeared to:
//   - it reads the payload the copy control writes to the real clipboard, not the label on the control;
//   - it reads the sentences that state the figure (#verdictLead, #verdictWhich), not the whole page: the page's
//     explanatory prose addresses the reader about what the tool does, which is correct in both states;
//   - a disclaimer that names the reader only to say the figures are NOT theirs ("not your settlement") is allowed
//     and is the one phrase stripped before scanning;
//   - it fails in both directions: a page with an example must carry no pronoun there, and the same page must carry
//     the first person once the reader's own figures are in. A check that can only pass is not a check.
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PORT = 8791;
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

let checks = 0;
const failures = [];
function ok(condition, label) {
  checks += 1;
  if (!condition) failures.push(label);
}

// you, your, yours, yourself, my, mine, me; and a bare capital I. "I" is case-sensitive on purpose: a lowercase i in
// "i.e." is not the reader, and a case-insensitive test would flag it and be switched off within a week.
const SECOND = /\b(you|your|yours|yourself|my|mine|me)\b/i;
const FIRST = /\bI\b/;
// The house disclaimer, and only the house disclaimer: "A worked example, not your settlement." names the reader for
// the one purpose of saying the figures are not theirs, which main ruled keeps its second person. Matching the shape
// rather than a list of nouns means a new page's disclaimer is recognised without this file being edited, and a
// sentence that merely happens to contain "not your" is still scanned.
const DISCLAIMER = /A worked example, not (?:your|a) \w+/gi;

function pronounsIn(text) {
  const found = [];
  for (const raw of String(text).split('\n')) {
    const line = raw.replace(DISCLAIMER, '');
    const hit = line.match(SECOND) || line.match(FIRST);
    if (hit) found.push(`${hit[0]} in: ${raw.trim().slice(0, 120)}`);
  }
  return found;
}

// The pages that ship a prefilled worked example, and what each one copies.
const EXAMPLE_PAGES = [
  { file: 'gratuity-check.html', payload: '#statement', figure: ['#verdictLead', '#verdictWhich'], ownField: 'salary', ownValue: '82000' },
  { file: 'notice-period-recovery.html', payload: '#statement', figure: ['#verdictLead', '#verdictWhich'], ownField: 'salary', ownValue: '82000' },
];
// The pages that ship no example: their payload does not exist until the reader types, so there is nothing to
// attribute to anyone and the assertion is that the page makes no claim at all.
const NO_EXAMPLE_PAGES = [
  // Moved here 17 December: the page builds its letter only where the passbook differs, so there is no payload at
  // load to attribute to anyone. The state where a payload does exist is covered by tests/epf-page.mjs.
  { file: 'epf-interest-check.html', payload: '#statement' },
  { file: 'rent-receipt-hra-check.html', payload: '#statement' },
  { file: 'loan-schedule-check.html', payload: '#message' },
];

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const context = browser.defaultBrowserContext();
  await context.overridePermissions(`http://localhost:${PORT}`, ['clipboard-read', 'clipboard-write']);

  for (const spec of EXAMPLE_PAGES) {
    const page = await browser.newPage();
    await page.setViewport({ width: 393, height: 900 });
    await page.goto(`http://localhost:${PORT}/${spec.file}`, { waitUntil: 'load' });

    const atLoad = await page.evaluate((payloadSel, figureSels) => ({
      payload: document.querySelector(payloadSel).value,
      figure: figureSels.map((sel) => document.querySelector(sel).textContent),
    }), spec.payload, spec.figure);

    ok(atLoad.payload.trim().length > 0, `${spec.file}: the example state has a payload to check`);
    const payloadHits = pronounsIn(atLoad.payload);
    ok(payloadHits.length === 0, `${spec.file}: the example payload names no reader, found ${payloadHits.join(' | ')}`);
    const figureHits = pronounsIn(atLoad.figure.join('\n'));
    ok(figureHits.length === 0, `${spec.file}: the sentences stating the example figure name no reader, found ${figureHits.join(' | ')}`);

    // The real clipboard, not the label: a payload assembled in the handler can differ from the textarea.
    const clip = await page.evaluate(async (payloadSel) => {
      document.querySelector('#copy').click();
      await new Promise((r) => setTimeout(r, 250));
      let text = '';
      try { text = await navigator.clipboard.readText(); } catch (e) { return { read: 'refused: ' + e.name, text: '', payload: document.querySelector(payloadSel).value }; }
      return { read: 'ok', text, payload: document.querySelector(payloadSel).value };
    }, spec.payload);
    ok(clip.read === 'ok', `${spec.file}: the clipboard could be read back (${clip.read})`);
    ok(clip.text === clip.payload, `${spec.file}: the clipboard carries the statement the page shows`);
    const clipHits = pronounsIn(clip.text);
    ok(clipHits.length === 0, `${spec.file}: the clipboard payload names no reader, found ${clipHits.join(' | ')}`);

    // The other direction: once the reader's own figure is in, the payload must say whose it is.
    await page.$eval(`#${spec.ownField}`, (el, v) => {
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, spec.ownValue);
    const own = await page.evaluate((payloadSel) => document.querySelector(payloadSel).value, spec.payload);
    ok(FIRST.test(own) || /\bmy\b/i.test(own), `${spec.file}: the reader's own payload says whose figures they are`);
    ok(!own.includes('worked example'), `${spec.file}: the reader's own payload is not labelled an example`);

    await page.close();
  }

  for (const spec of NO_EXAMPLE_PAGES) {
    const page = await browser.newPage();
    await page.setViewport({ width: 393, height: 900 });
    await page.goto(`http://localhost:${PORT}/${spec.file}`, { waitUntil: 'load' });
    const atLoad = await page.evaluate((payloadSel) => document.querySelector(payloadSel).value, spec.payload);
    ok(atLoad.trim() === '', `${spec.file}: no example, so no payload and nothing attributed to the reader`);
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
}

if (failures.length) {
  console.error(`example-voice: ${failures.length} of ${checks} checks failed`);
  for (const f of failures) console.error('  - ' + f);
  process.exit(1);
}
console.log(`example-voice: ${checks} checks, all passed`);
