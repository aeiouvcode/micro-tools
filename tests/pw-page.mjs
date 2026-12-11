// The password generator's properties, rather than its output, because its output is meant to be
// unpredictable. Four of them, and the fourth is the one that matters.
//
// Run:  node tests/pw-page.mjs
// Needs puppeteer-core and a Chrome binary.
//
// 1. the length asked for is the length produced
// 2. every character comes from the alphabets the switches enable, and none from the ones they do not
// 3. a thousand generations produce no repeat
// 4. the bytes come from the platform's cryptographic generator, not from Math.random - asserted
//    against the page's source, because a generator that used Math.random would pass 1 to 3 happily
//    and be worthless
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = join(here, '..', 'password-generator.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const html = readFileSync(PAGE, 'utf8');

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0];
  if (name === '/password-generator.html') {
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
await page.setViewport({ width: 393, height: 900 });

let fails = 0;
let checks = 0;
const check = (name, ok, detail) => {
  checks += 1;
  if (ok) { console.log(`ok   ${name}`); return true; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
  return false;
};

await page.goto(`${origin}/password-generator.html`, { waitUntil: 'load' });

// ---- 4. the source of randomness, before anything else -----------------------------------------
const usesCrypto = /crypto\.getRandomValues/.test(html);
const usesMathRandom = /\bMath\.random\b/.test(html);
check('the page draws from crypto.getRandomValues', usesCrypto, { usesCrypto });
check('the page does not use Math.random anywhere', !usesMathRandom, { usesMathRandom });
check('the page writes nothing to storage, the URL or a share link',
  !/localStorage|sessionStorage|location\.hash|history\.replaceState|URLSearchParams|navigator\.share/.test(html),
  'found one of them in the source');

// ---- 1 and 2. length and alphabet ---------------------------------------------------------------
const generate = (spec) => page.evaluate((s) => {
  const set = (id, v) => { const el = document.getElementById(id); if (el.type === 'checkbox') el.checked = v; else el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  set('len', s.len);
  set('upper', s.upper); set('lower', s.lower); set('digits', s.digits); set('symbols', s.symbols); set('ambig', s.ambig);
  document.getElementById('gen').click();
  return document.getElementById('pw').textContent.trim();
}, spec);

const SPEC = { len: '24', upper: true, lower: true, digits: true, symbols: true, ambig: false };
const sample = await generate(SPEC);
check('a request for 24 characters produces 24 characters', sample.length === 24, { length: sample.length, sample });

const letters = 'abcdefghijklmnopqrstuvwxyz';
const digits = '0123456789';
const lowerOnly = await generate({ ...SPEC, upper: false, digits: false, symbols: false, ambig: false });
check('with only lowercase enabled, every character is a lowercase letter',
  lowerOnly.length === 24 && [...lowerOnly].every((ch) => letters.includes(ch)), lowerOnly);

const digitsOnly = await generate({ ...SPEC, upper: false, lower: false, digits: true, symbols: false, ambig: false });
check('with only digits enabled, every character is a digit',
  digitsOnly.length === 24 && [...digitsOnly].every((ch) => digits.includes(ch)), digitsOnly);

// ---- 3. no repeats over a thousand generations --------------------------------------------------
const thousand = await page.evaluate(() => {
  const out = new Set();
  for (let i = 0; i < 1000; i += 1) {
    document.getElementById('gen').click();
    out.add(document.getElementById('pw').textContent.trim());
  }
  return { distinct: out.size };
});
check('a thousand generations produce a thousand different passwords', thousand.distinct === 1000, thousand);

await browser.close();
server.close();
// A run where no check executed must not report success: seven checks are expected, and the floor is
// set from the checks written above rather than from what ran.
const EXPECTED = Number(process.env.PW_EXPECTED_CHECKS || 7);
if (checks < EXPECTED) {
  console.log(`\nonly ${checks} of ${EXPECTED} checks ran`);
  process.exit(1);
}
console.log(fails === 0 ? `\nall ${checks} password page checks passed` : `\n${fails} password page checks failed`);
process.exit(fails === 0 ? 0 : 1);
