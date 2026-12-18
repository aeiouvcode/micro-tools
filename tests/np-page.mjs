// The notice period recovery page, driven as a reader drives it.
//
// Run:  node tests/np-page.mjs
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
const PAGE = 'file://' + join(root, 'notice-period-recovery.html');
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
  ok(text.includes('does not decide whether the notice period is enforceable'), 'the refusal a person reading a settlement needs is on the page');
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

  // The pre-registered case: 60,000 a month, 60 days notice, 30 served, divisor 30.
  await fill({ salary: '60000', letter: '', notice: '60', served: '30', divisor: '30' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹60,000.00', 'recovery on the pre-registered case');
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('recovered from you'), 'the direction is stated in words');
  equal(await page.$$eval('.line', (els) => els.length), 5, 'five day rows');
  ok((await page.$eval('#letterLine', (el) => el.textContent)).includes('not agreement'), 'an absent letter figure is not agreement');
  equal(await page.$eval('#findingNote', (el) => el.hidden), true, 'no reassurance line when there is nothing to compare');

  // The letter agreeing, then disagreeing by an amount.
  await fill({ letter: '60000' });
  ok((await page.$eval('#letterLine', (el) => el.textContent)).includes('matches the arithmetic'), 'an agreeing letter reads as a match');
  await fill({ letter: '50000' });
  ok((await page.$eval('#letterLine', (el) => el.textContent)).includes('₹10,000.00'), 'a short letter states the difference as an amount');
  const statement = await page.$eval('#statement', (el) => el.value);
  ok(statement.includes('₹10,000.00 less than'), 'the statement carries the difference and its direction');
  ok(statement.includes('Divisor used for the daily rate: 30 days in the month.'), 'the statement prints the divisor it used');

  // Full notice served: nothing recovered, and the page says nothing rather than zero owed.
  await fill({ served: '60', letter: '' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹0.00', 'full notice recovers nothing');
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('nothing to recover'), 'the page says there is nothing to recover');

  // More served than asked: no recovery, and the page refuses to work out what the employer owes.
  await fill({ served: '75' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹0.00', 'excess notice recovers nothing');
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('does not work out what the employer owes'), 'the page refuses the excess figure');

  // The divisor changes the answer, and the statement follows it.
  await fill({ served: '30', divisor: '26' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹69,230.77', 'divisor 26 gives the 26-day figure');
  ok((await page.$eval('#statement', (el) => el.value)).includes('Divisor used for the daily rate: 26 days in the month.'), 'the statement follows the divisor');

  // Input the page must refuse rather than guess at.
  await fill({ divisor: '0' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '-', 'a zero divisor shows no figure');

  // The statement must be VISIBLE whole, not merely present.
  await fill({ divisor: '30', served: '30', letter: '50000' });
  {
    const fit = await page.evaluate(() => {
      const el = document.getElementById('statement');
      return { scroll: el.scrollHeight, client: el.clientHeight, lines: el.value.split('\n').length };
    });
    ok(fit.scroll <= fit.client + 8, `the whole statement is visible, not clipped (content ${fit.scroll}px in a ${fit.client}px box over ${fit.lines} lines)`);
  }

  // Widths: the page must not scroll sideways at any of the three, and the figure must stay visible.
  // P1: both divisors, and the spread in rupees. 60,000 salary, 60 days notice, 30 served.
  await fill({ salary: '60000', letter: '', notice: '60', noticeUnit: 'days', served: '30', divisor: '26' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '\u20b969,230.77', 'P1: the reader 26-day divisor gives 69,230.77');
  const spread = await page.$eval('#spreadLine', (el) => el.textContent);
  ok(spread.includes('\u20b960,000.00'), 'P1: the spread names what a 30-day month gives');
  ok(spread.includes('\u20b99,230.77'), 'P1: the spread is stated in rupees');
  ok(spread.includes('26-day figure is the higher one'), 'P1: the spread says which divisor gives the higher figure');
  ok(spread.includes('not a rule'), 'P1: 30 is named as a convention, not a rule');

  const cap = await page.$eval('#capLine', (el) => el.textContent);
  ok(cap.includes('cannot exceed the salary for the whole notice period'), 'P3: the cap is stated');
  ok(cap.includes('\u20b91,38,461.54'), 'P3: the cap names the ceiling at the 26-day divisor');

  // P2: notice in months reads as days, and the conversion is shown.
  await fill({ divisor: '30', notice: '2', noticeUnit: 'months' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '\u20b960,000.00', 'P2: two months of notice is 60 days');
  ok((await page.$eval('#days', (el) => el.innerText)).includes('60 days'), 'P2: the days the page used are printed');
  equal(await page.$eval('#monthsNote', (el) => el.hidden), false, 'P2: the 30-day month convention is shown when months are used');
  await fill({ notice: '60', noticeUnit: 'days' });
  equal(await page.$eval('#monthsNote', (el) => el.hidden), true, 'the convention note is hidden when the notice is in days');

  // P4 and P5: the reverse-solve, and the letter being right.
  await fill({ divisor: '30', letter: '60000' });
  const right = await page.$eval('#reverseLine', (el) => el.textContent);
  ok(right.includes('The letter is right on the figures you typed'), 'P4: the page can say the letter is right');
  ok(right.includes('to the paisa'), 'P4: it says the match is exact');

  await fill({ divisor: '26', letter: '60000' });
  const solve = await page.$eval('#reverseLine', (el) => el.textContent);
  ok(solve.includes('a 30-day month, if the 30 days are right'), 'P4: the letter at a 26-day divisor implies a 30-day month');
  ok(solve.includes('26 days at a 26-day month'), 'P4: and the other solve is named too');
  ok(solve.includes('not proof of what your employer did'), 'P5: the reverse-solve does not claim to know the employer method');
  ok(solve.includes('More than one pair of assumptions'), 'P5: the family is named');

  const stmt26 = await page.$eval('#statement', (el) => el.value);
  ok(stmt26.includes('Divisor used for the daily rate: 26'), 'P6: the statement carries the divisor');
  ok(stmt26.includes('cannot exceed the salary for the whole notice period'), 'P6: the statement carries the cap');
  ok(stmt26.includes('a 30-day month gives'), 'P6: the statement carries the reverse finding');

  await fill({ salary: '60000', letter: '', notice: '60', noticeUnit: 'days', served: '30', divisor: '30' });

  for (const width of [320, 393, 900]) {
    await page.setViewport({ width, height: 900 });
    await page.reload({ waitUntil: 'load' });
    await fill({ salary: '60000', letter: '50000', notice: '60', served: '30', divisor: '30' });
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
  console.error(`np-page: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`np-page: ${checks} checks passed`);
