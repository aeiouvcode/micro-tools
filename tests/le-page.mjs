// The leave encashment page, driven as a reader drives it.
//
// Run:  node tests/le-page.mjs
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
const PAGE = 'file://' + join(root, 'leave-encashment.html');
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
  ok(text.includes('does not decide the tax treatment of encashment'), 'the refusal a person reading a settlement needs is on the page');
  ok(!text.includes('\\u20B9'), 'no literal escape sequence is displayed');
  ok(!text.includes('undefined'), 'no undefined reached the page');
  ok(!text.includes('NaN'), 'no NaN reached the page');

  // The page ships a worked example, like the other money pages: on a first visit the figure is the example's and the
  // framing says so, so nobody mistakes it for their own settlement.
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹33,333.33', 'the worked example is on screen at load');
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

  // The pre-registered case: 20 days on 50,000 a month at divisor 30.
  await fill({ balance: '20', encashed: '20', salary: '50000', divisor: '30', cap: '', letter: '' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹33,333.33', 'encashment on the pre-registered case');
  equal(await page.$$eval('.line', (els) => els.length), 4, 'four day rows with no cap');
  ok((await page.$eval('#letterLine', (el) => el.textContent)).includes('not agreement'), 'an absent letter figure is not agreement');

  // The divisor changes the figure.
  await fill({ divisor: '26' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹38,461.54', 'divisor 26 gives the 26-day figure');
  ok((await page.$eval('#statement', (el) => el.value)).includes('Divisor used for the daily rate: 26 days in the month.'), 'the statement follows the divisor');
  await fill({ divisor: '30' });

  // A cap: the days beyond it are stated, and the figure is on the allowed days.
  await fill({ balance: '30', encashed: '30', cap: '15' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹25,000.00', 'the cap puts the figure on the allowed days');
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('15 days beyond the policy cap'), 'the days beyond the cap are stated');
  ok((await page.$eval('#statement', (el) => el.value)).includes('15 days more than the policy allows'), 'the statement says the letter names more days than allowed');

  // The letter agreeing, then disagreeing by an amount.
  await fill({ cap: '', balance: '20', encashed: '20', letter: '33333.33' });
  ok((await page.$eval('#letterLine', (el) => el.textContent)).includes('matches the arithmetic'), 'an agreeing letter reads as a match');
  await fill({ letter: '30000' });
  ok((await page.$eval('#letterLine', (el) => el.textContent)).includes('₹3,333.33'), 'a short letter states the difference as an amount');

  // Half days are carried, not rounded away.
  await fill({ balance: '12.5', encashed: '12.5', letter: '' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹20,833.33', 'a half day is priced');

  // Input the page must refuse rather than guess at.
  await fill({ divisor: '0' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '-', 'a zero divisor shows no figure');

  // The statement must be VISIBLE whole, not merely present.
  await fill({ divisor: '30', balance: '20', encashed: '20', letter: '30000' });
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
    await fill({ balance: '20', encashed: '20', salary: '50000', divisor: '30', cap: '', letter: '30000' });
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
  console.error(`le-page: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`le-page: ${checks} checks passed`);
