// The gratuity page, driven as a reader drives it.
//
// Run:  node tests/gr-page.mjs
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
const PAGE = 'file://' + join(root, 'gratuity-check.html');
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
  ok(text.includes('does not compute the exemption, the tax on the gratuity'), 'the refusal a person reading a settlement needs is on the page');
  ok(!text.includes('\\u20B9'), 'no literal escape sequence is displayed');
  ok(!text.includes('undefined'), 'no undefined reached the page');
  ok(!text.includes('NaN'), 'no NaN reached the page');

  // The page ships a worked example, like the other money pages: on a first visit the figure is the example's and the
  // framing says so, so nobody mistakes it for their own settlement.
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹1,87,500.00', 'the worked example is on screen at load');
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

  // The pre-registered case: 65,000 a month, 2021-01-01 to 2025-12-01, 15/26, no letter figure.
  await fill({ salary: '65000', letter: '', joined: '2021-01-01', left: '2025-12-01', perYear: '15', divisor: '26' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹1,87,500.00', 'gratuity on the pre-registered case');
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('more than six'), 'the verdict says why it rounded up');
  equal(await page.$$eval('.line', (els) => els.length), 4, 'four year rows');
  ok((await page.$eval('#years', (el) => el.textContent)).includes('4 years, 11 months, 0 days'), 'the service row shows years, months and days');
  // The case the review raised: six months and fourteen days is more than six months, so it counts as five years, and
  // the row that decides it has to show the fourteen days.
  await fill({ left: '2025-07-15' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹1,87,500.00', 'six months and fourteen days counts as five years');
  ok((await page.$eval('#years', (el) => el.textContent)).includes('4 years, 6 months, 14 days'), 'the service row shows the days the rule is applied to');
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('more than six months'), 'the sentence says the fourteen days make it more than six');
  await fill({ left: '2025-12-01' });
  ok((await page.$eval('#letterLine', (el) => el.textContent)).includes('not agreement'), 'an absent letter figure is not agreement');

  // The letter agreeing, then disagreeing by an amount.
  await fill({ letter: '187500' });
  ok((await page.$eval('#letterLine', (el) => el.textContent)).includes('matches the arithmetic'), 'an agreeing letter reads as a match');
  await fill({ letter: '150000' });
  ok((await page.$eval('#letterLine', (el) => el.textContent)).includes('₹37,500.00'), 'a short letter states the difference as an amount');
  const statement = await page.$eval('#statement', (el) => el.value);
  ok(statement.includes('₹37,500.00 less than'), 'the statement carries the difference and its direction');
  ok(statement.includes('Days per year: 15; divisor: 26.'), 'the statement prints the numbers it used');

  // Four years and five months counts as four, and the page says so.
  await fill({ left: '2025-06-01', letter: '' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹1,50,000.00', 'four years counted gives four years of gratuity');
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('fewer than six'), 'the verdict says why it did not round');

  // An impossible date is refused rather than guessed at.
  await fill({ left: '2025-06-01', joined: '2026-01-01' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '-', 'leaving before joining shows no figure');

  // The two readings of the final year: on a date where they part, the page says so and the statement carries it; on a
  // date where they agree, it stays quiet.
  await fill({ salary: '65000', joined: '2021-01-01', left: '2025-07-02', letter: '', perYear: '15', divisor: '26' });
  {
    const shown = await page.$eval('#basisLine', (el) => ({ hidden: el.hidden, text: el.textContent }));
    ok(!shown.hidden, 'the page says so when the month count and the day count disagree');
    ok(shown.text.includes('182 days') && shown.text.includes('reads as 4') && shown.text.includes('5 years'), 'it names both readings and the day count');
    const st = await page.$eval('#statement', (el) => el.value);
    ok(st.includes('Please confirm which count payroll applied'), 'the statement carries the disagreement, not only the page');
  }
  await fill({ left: '2025-12-01' });
  {
    const shown = await page.$eval('#basisLine', (el) => ({ hidden: el.hidden }));
    ok(shown.hidden, 'the page stays quiet when the two readings agree');
  }

  // The statement must be VISIBLE whole, not merely present.
  await fill({ joined: '2021-01-01', left: '2025-12-01', letter: '150000' });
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
    await fill({ salary: '65000', letter: '150000', joined: '2021-01-01', left: '2025-12-01', perYear: '15', divisor: '26' });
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
  console.error(`gr-page: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`gr-page: ${checks} checks passed`);
