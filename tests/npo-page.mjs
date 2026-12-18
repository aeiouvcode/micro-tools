// The notice pay page, driven as a reader drives it.
//
// Run:  node tests/npo-page.mjs
// Needs puppeteer-core and a Chrome binary.
//
// Assertions are on RENDERED text, not source: the suite has shipped a page that displayed a literal \u20B9 to every
// reader while its source looked right, and a source-level check passed on it. The widths are checked because a money
// page that hides its figure under 430px passed every value assertion it had.
import { existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'file://' + join(root, 'notice-payout.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const SHOTS = process.env.SHOT_DIR || '/downloads';

let checks = 0;
const failures = [];
function ok(condition, label) {
  checks += 1;
  if (!condition) failures.push(label);
}
function equal(actual, expected, label) {
  ok(String(actual) === String(expected), `${label}: expected ${expected}, got ${actual}`);
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 393, height: 900 });
  await page.goto(PAGE, { waitUntil: 'load' });

  // The page must carry the refusal in the reader's own view of it, not only in a comment.
  const text = await page.evaluate(() => document.body.innerText);
  ok(text.includes('does not decide the tax on a termination payment'), 'the tax boundary is on the page in its own words');
  ok(text.includes('never shows a negative payment'), 'the direction rule is stated');
  ok(!text.includes('\\u20B9'), 'no literal escape sequence is displayed');
  ok(!text.includes('undefined'), 'no undefined reached the page');
  ok(!text.includes('NaN'), 'no NaN reached the page');

  // The page ships a worked example, like the other money pages: on a first visit the figure is the example's and the
  // framing says so, so nobody mistakes it for their own settlement.
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹60,000.00', 'the worked example is on screen at load');
  ok((await page.$eval('#framing', (el) => el.textContent)).includes('worked example'), 'the framing says the figures are the example, not the reader\'s');
  ok((await page.$eval('#storeNote', (el) => el.textContent)).includes('until it closes or you clear them'), 'the storage note names both ways the figures go');
  ok((await page.$eval('#storeNote', (el) => el.textContent)).includes('never sent anywhere'), 'the storage note carries the local-only promise');

  async function fill(values) {
    for (const [id, value] of Object.entries(values)) {
      await page.$eval(`#${id}`, (el, v) => {
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, value);
    }
  }

  // The pre-registered case: 60 days notice, 30 served, 60,000 a month, divisor 30.
  await fill({ salary: '60000', notice: '60', served: '30', divisor: '30', letter: '' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹60,000.00', 'payout on the pre-registered case');
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('owed to you'), 'the direction is stated in words');
  equal(await page.$$eval('.line', (els) => els.length), 5, 'five day rows');
  ok((await page.$eval('#letterLine', (el) => el.textContent)).includes('not agreement'), 'an absent letter figure is not agreement');

  // The divisor changes the figure.
  await fill({ divisor: '26' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹69,230.77', 'the 26-day divisor');
  ok((await page.$eval('#statement', (el) => el.value)).includes("Divisor used for a day's pay: 26 days in the month."), 'the statement follows the divisor');
  await fill({ divisor: '30' });

  // Full notice served: nothing due, stated as nothing rather than zero owed.
  await fill({ served: '60' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹0.00', 'full notice means nothing due');
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('no notice pay is due'), 'the page says nothing is due');

  // More served than asked: no pay, and the excess is not priced.
  await fill({ served: '75' });
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('does not price them'), 'the page refuses to price the excess');

  // The letter agreeing, then disagreeing.
  await fill({ served: '30', letter: '60000' });
  ok((await page.$eval('#letterLine', (el) => el.textContent)).includes('matches the arithmetic'), 'an agreeing letter reads as a match');
  await fill({ letter: '55000' });
  ok((await page.$eval('#letterLine', (el) => el.textContent)).includes('₹5,000.00'), 'a short letter states the difference');

  // A half day served reduces the days owed by half.
  await fill({ served: '30.5', letter: '' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹59,000.00', 'a half day served is priced');

  // A zero divisor is refused rather than guessed at.
  await fill({ divisor: '0' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '-', 'a zero divisor shows no figure');
  await fill({ divisor: '30', served: '30', letter: '55000' });

  // The statement must be VISIBLE whole, not merely present.
  {
    const fit = await page.evaluate(() => {
      const el = document.getElementById('statement');
      return { scroll: el.scrollHeight, client: el.clientHeight, lines: el.value.split('\n').length };
    });
    ok(fit.scroll <= fit.client + 8, `the whole statement is visible, not clipped (content ${fit.scroll}px in a ${fit.client}px box over ${fit.lines} lines)`);
  }

  // Widths: the page must not scroll sideways at any of the three, and the figure must stay visible.
  for (const width of [320, 393, 900]) {
    await page.setViewport({ width, height: 900 });
    await page.reload({ waitUntil: 'load' });
    await fill({ salary: '60000', notice: '60', served: '30', divisor: '30', letter: '55000' });
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    ok(metrics.scrollWidth <= metrics.clientWidth, `no sideways scroll at ${width}px (${metrics.scrollWidth} > ${metrics.clientWidth})`);
    const visible = await page.evaluate(() => {
      const el = document.getElementById('verdictAmount');
      const box = el.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    });
    ok(visible, `the exemption figure is visible at ${width}px`);
    if (width !== 900) {
      if (!existsSync(SHOTS)) mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: join(SHOTS, `gr-${width}.png`), fullPage: true });
    }
  }
} finally {
  await browser.close();
}

if (failures.length) {
  console.error(`npo-page: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`npo-page: ${checks} checks passed`);
