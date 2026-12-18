// The leave balance page, driven as a reader drives it, and built to the rule that a check must be wrong to the reader
// when it is wrong.
//
// Run:  node tests/lb-page.mjs
//
// Populations print every run; the mutation proves a line moved; day figures are checked in SLOTS as well as in
// strings, and the day-shape pattern carries fixtures on its own boundary.
import { existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'file://' + join(root, 'leave-balance-check.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const SHOTS = process.env.SHOT_DIR || '/downloads';

// A day figure on this page is tenths, optionally negative for a correction.
const DAYS = /^-?\d{1,3}(\.\d)?$/;
const isDays = (text) => DAYS.test(String(text));

let checks = 0;
const failures = [];
const examined = { fields: 0, daySlots: 0, mutationLines: 0, widths: 0 };
function ok(condition, label) { checks += 1; if (!condition) failures.push(label); }
function equal(actual, expected, label) { ok(String(actual) === String(expected), `${label}: expected ${expected}, got ${actual}`); }

// The day-shape boundary fixtures, before anything else: a pattern that has never been shown failing is a pattern.
{
  const fixtures = [
    ['9.5', true, 'a half day'],
    ['12', true, 'a whole day'],
    ['-1', true, 'a negative correction'],
    ['0', true, 'zero'],
    ['9.55', false, 'a quarter day is not a day count this page carries'],
    ['9 days', false, 'a unit suffix is not a bare figure'],
    ['', false, 'an empty slot is a value that failed to render'],
    ['-', false, 'a dash in a figure slot'],
  ];
  for (const [text, expected, label] of fixtures) ok(isDays(text) === expected, `day shape fixture: ${label} (${text})`);
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 393, height: 900 });
  await page.goto(PAGE, { waitUntil: 'load' });

  async function fill(values) {
    for (const [id, value] of Object.entries(values)) {
      await page.$eval(`#${id}`, (el, v) => {
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, value);
      examined.fields += 1;
    }
  }

  // Every figure slot must render a day count. A slot printing a bare dash or nothing is a value that failed to
  // render, and a string scan that only looks for rupee or day shapes would never see it.
  async function daySlotScan(label) {
    const slots = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('#rows .amt.days, #corrections .amt.days').forEach((el) => out.push(el.textContent.trim().replace(/\s*days?$/, '')));
      return out;
    });
    examined.daySlots += slots.length;
    ok(slots.length >= 5, `${label}: the figure slots are present (found ${slots.length})`);
    const bad = slots.filter((t) => !isDays(t));
    ok(bad.length === 0, `${label}: every figure slot renders as a day count (${slots.length} slots${bad.length ? `, bad: ${bad.slice(0, 3).join(' | ')}` : ''})`);
  }

  // 1. The reconciliation holding.
  await fill({ opening: '12', credited: '1.5', taken: '4', closing: '9.5' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '9.5 days', 'the implied closing when the four agree');
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('comes to the closing'), 'the page says the figures agree');
  await daySlotScan('reconciled');

  // 2. A gap: the page gives the gap and four corrections, and names no culprit.
  const before = await page.evaluate(() => document.body.innerText);
  await fill({ closing: '10.5' });
  const after = await page.evaluate(() => document.body.innerText);
  const moved = before === after ? 0 : before.split('\n').filter((line, i) => line !== after.split('\n')[i]).length;
  examined.mutationLines = moved;
  ok(moved > 0, `a mutation moved at least one rendered line (moved ${moved})`);
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '1 day', 'the gap is stated as a day count');
  const corrections = await page.$$eval('#corrections .amt.days', (els) => els.map((e) => e.textContent.trim()));
  equal(corrections.length, 4, 'four corrections are shown');
  ok(corrections[0].startsWith('13'), `the opening correction is 13 days (got ${corrections[0]})`);
  const pageText = await page.evaluate(() => document.body.innerText);
  ok(pageText.includes('will not guess which'), 'the page says it will not name the figure that is wrong');
  ok(!/the (opening|credited|taken|closing) is wrong/i.test(pageText), 'the page never accuses a figure');
  await daySlotScan('with a gap');

  // 3. Half days reconcile exactly.
  await fill({ opening: '0.5', credited: '0.5', taken: '0', closing: '1' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '1 days', 'half days reconcile');
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('comes to the closing'), 'and the page says so');

  // 4. A negative correction is shown as negative.
  await fill({ opening: '0', credited: '0', taken: '2', closing: '1' });
  const negative = await page.$$eval('#corrections .amt.days', (els) => els.map((e) => e.textContent.trim()));
  ok(negative.some((t) => t.startsWith('-')), `a negative correction is shown as negative (${negative.join(' | ')})`);
  await daySlotScan('with a negative correction');

  // 5. Input the page must refuse.
  await fill({ taken: '4.25' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '-', 'a quarter day shows no figure');
  await fill({ taken: '2', closing: '1' });

  // 6. The statement, whole rather than clipped.
  {
    const fit = await page.evaluate(() => {
      const el = document.getElementById('statement');
      return { scroll: el.scrollHeight, client: el.clientHeight, lines: el.value.split('\n').length };
    });
    ok(fit.scroll <= fit.client + 8, `the whole statement is visible, not clipped (content ${fit.scroll}px in a ${fit.client}px box over ${fit.lines} lines)`);
    ok(fit.lines > 5, `the statement has content to clip (${fit.lines} lines)`);
  }

  // 7. Widths.
  for (const width of [320, 393, 900]) {
    await page.setViewport({ width, height: 900 });
    await page.reload({ waitUntil: 'load' });
    await fill({ opening: '12', credited: '1.5', taken: '4', closing: '10.5' });
    const metrics = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    examined.widths += 1;
    ok(metrics.sw <= metrics.cw, `no sideways scroll at ${width}px (${metrics.sw} > ${metrics.cw})`);
    await daySlotScan(`at ${width}px`);
    if (width !== 900) {
      if (!existsSync(SHOTS)) mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: join(SHOTS, `leave-balance-${width}.png`), fullPage: true });
    }
  }
} finally {
  await browser.close();
}

console.log(`lb-page: examined ${examined.fields} field fills, ${examined.daySlots} day slots, ${examined.mutationLines} moved lines, ${examined.widths} widths`);
ok(examined.daySlots >= 10, `the day slot scan had a population (${examined.daySlots})`);
ok(examined.widths === 3, `all three widths were examined (${examined.widths})`);

if (failures.length) {
  console.error(`lb-page: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`lb-page: ${checks} checks passed`);
