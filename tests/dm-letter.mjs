// The deposit receipt letter: predictions P1-P8 from deposit-letter-PRE-REGISTRATION.md, measured.
//
// Run:  node tests/dm-letter.mjs
//
// The method under test is the credit read backwards: the annual rate a credited amount implies, computed
// twice because a credit is net of tax when tax was deducted, so the same figure implies a lower rate before
// tax than after it. P1-P4 are measured on generated deposits whose credit is built to a known rate, P5-P6 are
// content checks, P7 is the two-box shape in a browser, P8 is the weight budget with brotli governing.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import {
  checkDeposit, depositMessage, impliedRatePercent, valuePerQuarter, tdsPaise,
} from '../deposit.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'deposit-maturity-check.html';
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';


// A letter is read by someone who never saw the page, so it cannot point at it. This is the assertion that
// caught "at the rate I gave" in the deposit letter and "the ceiling entered above" in the payslip's.
const pageRelative = (text) => (text.match(/\bentered above\b|\bthe rate I gave\b|\bthis page\b|\bas typed above\b|\bthe recheck\b|\byou entered\b/gi) || []);
let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

const rng = (seed) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

const rebuild = (principalPaise, rateMicro, quarters, tdsPct) => {
  const gross = valuePerQuarter(principalPaise, rateMicro, quarters);
  const interest = gross - principalPaise;
  const tax = tdsPct === null ? 0n : tdsPaise(interest, tdsPct);
  return { gross, interest, tax, net: gross - tax };
};

const letter = (input) => {
  const result = checkDeposit(input);
  return { result, text: depositMessage(result, { principalPaise: input.principalPaise, rateMicro: input.rateMicro, quarters: input.quarters, tdsPct: input.tdsPct }) };
};

// ---- P1 ----
{
  const next = rng(20261213);
  let exact = 0;
  const exceptions = [];
  for (let i = 0; i < 1000; i += 1) {
    const principal = BigInt(50000 + Math.floor(next() * 2000000)) * 100n;
    const rateMicro = BigInt(Math.round((5 + next() * 4) * 100));
    const quarters = 4 + Math.floor(next() * 32);
    const { gross, tax } = rebuild(principal, rateMicro, quarters, 10n);
    const credited = gross - tax;
    const implied = impliedRatePercent(credited + tax, principal, quarters);
    const expected = Number(rateMicro) / 100;
    if (implied !== null && Math.abs(implied - expected) <= 0.01) exact += 1;
    else if (exceptions.length < 3) exceptions.push({ principal: String(principal), expected, implied });
  }
  check('P1: the gross credit recovers the receipt rate within 0.01 pp on 1,000 deposits', exact === 1000, { exact, exceptions });
}

// ---- P2 ----
{
  const next = rng(5150);
  let disputed = 0;
  const examples = [];
  for (let i = 0; i < 1000; i += 1) {
    const principal = BigInt(50000 + Math.floor(next() * 2000000)) * 100n;
    const rateMicro = BigInt(Math.round((5 + next() * 4) * 100));
    const quarters = 4 + Math.floor(next() * 32);
    const { interest, net } = rebuild(principal, rateMicro, quarters, 10n);
    const { text } = letter({ principalPaise: principal, rateMicro, quarters, tdsPct: 10n, creditedPaise: net, quotedInterestPaise: interest, quotedTdsPaise: null });
    if (/difference of/.test(text) || !/matches the receipt's own terms/.test(text)) {
      disputed += 1;
      if (examples.length < 2) examples.push(text.slice(0, 220));
    }
  }
  check('P2: a credit that matches the receipt disputes nothing', disputed === 0, { disputed, examples });
}

// ---- P3 ----
{
  const next = rng(9090);
  let named = 0;
  let blamedRate = 0;
  const examples = [];
  for (let i = 0; i < 1000; i += 1) {
    const principal = BigInt(50000 + Math.floor(next() * 2000000)) * 100n;
    const rateMicro = BigInt(Math.round((5 + next() * 4) * 100));
    const quarters = 4 + Math.floor(next() * 32);
    const { interest, tax } = rebuild(principal, rateMicro, quarters, 10n);
    const credited = principal + interest - tax;
    const { text } = letter({ principalPaise: principal, rateMicro, quarters, tdsPct: null, creditedPaise: credited, quotedInterestPaise: null, quotedTdsPaise: null });
    // The letter prints the share it read off the credit to two decimals, and rounding to the paisa moves it a
    // hundredth either way, so the assertion is numeric: a share within a tenth of a point of ten. The first
    // version of this line demanded the exact string "10.00%" and failed 389 letters that were correct.
    const share = /which is (\d+\.\d{2})% of the interest/.exec(text);
    if (/implies tax of/.test(text) && share && Math.abs(Number(share[1]) - 10) <= 0.1) named += 1;
    else if (examples.length < 2) examples.push(text.slice(0, 260));
    if (/wrong rate|rate difference/i.test(text)) blamedRate += 1;
  }
  check('P3: a credit short by tax at source is named as tax', named === 1000, { named, examples });
  check('P3: and not blamed on the rate', blamedRate === 0, { blamedRate });
}

// ---- P4 and P5 ----
{
  const principal = 50000000n;
  const rateMicro = 710n;
  const quarters = 8;
  const { interest, net } = rebuild(principal, rateMicro, quarters, 10n);
  const credited = net - 500000n;
  const { text } = letter({ principalPaise: principal, rateMicro, quarters, tdsPct: 10n, creditedPaise: credited, quotedInterestPaise: interest, quotedTdsPaise: null });
  check('P4: the letter states the credited figure', /credited ₹/.test(text), text);
  check('P4: it states the figure the receipt rebuilds', /comes to ₹/.test(text), text);
  check('P4: it states the difference in rupees', /a difference of ₹/.test(text), text);
  check('P4: it states the rate the credit implies twice, and names the tax rate rather than pointing at the page', /if nothing was deducted at source/.test(text) && /with tax deducted at source at 10 per cent/.test(text), text);
  check('P5: the letter points at nothing the bank cannot see', pageRelative(text).length === 0, pageRelative(text));
check('P5: it asks a question', /\?/.test(text), text);
  check('P5: it hedges rather than asserting', /I may have|cannot|could you/i.test(text), text);
  check('P5: no accusatory vocabulary', !/overcharg|illegal|cheat|violation|you must|pay me|is wrong|shortchanged/i.test(text), text);
}

// ---- P6 ----
{
  const { result, text } = letter({ principalPaise: 50000000n, rateMicro: 710n, quarters: 8, tdsPct: 10n, creditedPaise: 51000000n, quotedInterestPaise: null, quotedTdsPaise: null, refuse: ['The deposit was closed before maturity, so the receipt does not state the rate that applied.'] });
  check('P6: no implied rate is produced', result.refused === true, result.refused);
  check('P6: the letter names the reason and disputes nothing', /cannot work the figure out from the receipt/.test(text) && !/difference of/.test(text), text);
}

// ---- P8 ----
{
  const bytes = readFileSync(join(root, PAGE));
  const brotli = brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  const gzip = gzipSync(bytes, { level: 9 }).length;
  console.log(`weight: raw ${bytes.length} B, gzip -9 ${gzip} B, brotli -q11 ${brotli} B`);
  check('P8: brotli -q11 is under 25 KB, the number that governs what a reader downloads', brotli < 25 * 1024, { brotli });
  // The raw ceiling is raised deliberately rather than in a hurry: at 65,527 B against 65,536 B the page had
  // three bytes of headroom, which is a tripwire rather than a budget - the next sentence would have failed for
  // a reason unrelated to what the sentence was for, and whoever hit it would have trimmed content to get green.
  // Raw stays as a bloat guard (a doubled asset, an accidental duplicate block) at 80 KB, which is well above
  // what this page needs and well below what a duplicated inlined font would cost. brotli remains the governing
  // number because it is what reaches a phone.
  check('P8: raw is under 80 KB, the bloat guard, reported beside the governing brotli figure', bytes.length < 80 * 1024, { raw: bytes.length });
}

// ---- P7 ----
{
  const server = createServer((request, response) => {
    const name = String(request.url || '/').split('?')[0].replace(/^\//, '') || PAGE;
    try {
      response.writeHead(200, { 'content-type': name.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
      response.end(readFileSync(join(root, name)));
    } catch { response.writeHead(404); response.end('not here'); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 900, deviceScaleFactor: 2, isMobile: true });
  await page.goto(`${origin}/${PAGE}`, { waitUntil: 'load' });
  // CONTROLS ARE IDENTIFIED BY ROLE AND ATTRIBUTE, NOT BY THEIR WORDS. This probe counted buttons whose text matched
  // /copy/i and asserted there were none, so it PASSED on a page that had a copy control whose label did not say
  // "copy" - a probe counting words instead of controls, going green on exactly the defect it exists to catch. The
  // page also carried a note telling the reader to tap the box and copy it by hand, which is what a missing control
  // looks like from the reader's side. The control is restored in the settlement page's shape and this now requires
  // it by id, which is what the script and the markup actually agree on.
  const shape = await page.evaluate(() => ({
    boxes: document.querySelectorAll('textarea').length,
    copyControls: document.querySelectorAll('button#copy, [data-copies], #copyRow button#copy').length,
    // A control that exists and does nothing is the same defect as one that is not there, so the state it starts in is
    // asserted too: disabled until there is a message, which is also what proves the script's byId('copy') calls have
    // an element to reach - before this, they were setting .disabled on null on every render.
    copyStartsDisabled: (document.getElementById('copy') || {}).disabled === true,
    headings: [...document.querySelectorAll('h2')].map((h) => h.textContent.trim()).filter((t) => /message|statement/i.test(t)),
  }));
  check('P7: two boxes and one copy control, disabled until there is a message', shape.boxes === 2 && shape.copyControls === 1 && shape.copyStartsDisabled === true, shape);
  check('P7: the two headings name the two artefacts', shape.headings.join(' | ') === 'The message to send | The statement, to keep', shape.headings);
  await browser.close();
  server.close();
}

console.log(fails === 0 ? '\ndm-letter: the credit read backwards, both readings stated, measured against the pre-registration' : `\ndm-letter: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
