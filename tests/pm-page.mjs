// The part-month pay page, driven as a reader drives it - and built to the rule that a check must be wrong to the
// reader when it is wrong, not merely correct in the field where it is evaluated.
//
// Run:  node tests/pm-page.mjs
//
// Three shapes this file makes impossible to print:
//   1. a scan that examined nothing and reports no findings - every scan here prints its population, and the scan is
//      asserted to have a population;
//   2. a mutation that moved nothing and reports a pass - the mutation section asserts at least one rendered line
//      moved, and names how many did;
//   3. a value that is right in the DOM and wrong on the page - every money string in the rendered text is checked
//      against the shape a reader must see, and the count of strings checked is printed.
import { existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'file://' + join(root, 'part-month-pay.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const SHOTS = process.env.SHOT_DIR || '/downloads';

let checks = 0;
const failures = [];
const examined = { fields: 0, moneyStrings: 0, mutationLines: 0, widths: 0 };
function ok(condition, label) { checks += 1; if (!condition) failures.push(label); }
function equal(actual, expected, label) { ok(String(actual) === String(expected), `${label}: expected ${expected}, got ${actual}`); }

// The money shape, in one place, so the pattern that decides it can be tested on its own boundary. The Indian grouping
// rule changes at a thousand, and a shape check that has just moved its own boundary is exactly the kind that re-breaks
// silently: the fixtures below straddle it, with 999.99 and 1,000.00 a rupee apart in value and different in shape.
const MONEY = /^₹(\d{1,2}(,\d{2})*,\d{3}|\d{1,3})\.\d{2}$/;
const isMoney = (text) => MONEY.test(String(text));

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

  // 1. The refusals, in the reader's own view of them.
  const text = await page.evaluate(() => document.body.innerText);
  ok(text.includes('It does not compute take-home pay'), 'the tax boundary is on the page in its own words');
  ok(text.includes('which reading the payslip'), 'the page says it names which reading the payslip matches');

  // 2. Every money string the reader can see must be shaped like money. A value that is right in the DOM and prints
  //    as a bare number, a placeholder or a half-finished expression is the defect this scan exists for.
  async function moneyShapeScan(label) {
    // The scan runs over the regions where a figure is a claim about money - the verdict, the rows, the payslip line
    // and the statement - and not over the labels, where "Monthly salary (₹)" is a currency mark and not a value. A
    // bare ₹ inside a result region is a value that failed to render, which is exactly what this is looking for.
    const strings = await page.evaluate(() => {
      const out = [];
      const regions = ['verdict', 'rows', 'payslipLine', 'statement'];
      const walk = (node) => {
        if (node.nodeType === 3) {
          const matches = (node.textContent || '').match(/₹[^\s]*/g) || [];
          for (const m of matches) out.push(m.replace(/[,.;:)\]]+$/, ''));
        }
        for (const child of node.childNodes || []) walk(child);
      };
      for (const id of regions) {
        const host = document.getElementById(id);
        if (!host) continue;
        if (host.tagName === 'TEXTAREA') {
          for (const m of (host.value || '').match(/₹[^\s]*/g) || []) out.push(m.replace(/[,.;:)\]]+$/, ''));
        } else {
          walk(host);
        }
      }
      return out;
    });
    examined.moneyStrings += strings.length;
    // The scan above can only see what it finds, and a value that printed as a bare number is a string with no rupee
    // mark - it would vanish from the scan and the scan would pass. So the SLOTS are checked too: the elements that
    // must hold a money figure are counted and each one is required to be shaped like money. A slot printing a bare
    // number fails here even though the string scan never saw it.
    const slots = await page.evaluate(() => {
      const out = [];
      const verdict = document.getElementById('verdictAmount');
      if (verdict) out.push(verdict.textContent.trim());
      document.querySelectorAll('#rows .amt.money').forEach((el) => out.push(el.textContent.trim()));
      return out;
    });
    ok(slots.length >= 3, `${label}: every money slot is present (found ${slots.length})`);
    const badSlots = slots.filter((t) => !isMoney(t));
    ok(badSlots.length === 0, `${label}: every money slot renders as money (${slots.length} slots${badSlots.length ? `, bad: ${badSlots.slice(0, 3).join(' | ')}` : ''})`);
    const bad = strings.filter((s) => !isMoney(s));
    ok(bad.length === 0, `${label}: every money string is shaped like money (examined ${strings.length}${bad.length ? `, bad: ${bad.slice(0, 3).join(' | ')}` : ''})`);
    return strings.length;
  }

  await fill({ salary: '60000', paid: '18', month: '31', divisor: '30', payslip: '' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹36,000.00', 'the payslip reading on a 31-day month');
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('₹34,838.71'), 'the calendar reading is shown beside it');
  await moneyShapeScan('at load with a payslip reading');

  // 3. A payslip matching the CALENDAR reading is a finding, not a match.
  await fill({ payslip: '34838.71' });
  const calLine = await page.$eval('#payslipLine', (el) => el.textContent);
  ok(calLine.includes('matches the calendar reading'), 'a payslip on the calendar reading is named as such');
  ok(!calLine.includes('That matches the divisor'), 'and it is not reported as a plain match');

  // 4. The mutation: change one input and require at least one rendered line to move. A mutation that moves nothing
  //    reports a pass in a harness that does not check this, which is the shape this section exists to refuse.
  const before = await page.evaluate(() => document.body.innerText);
  await fill({ divisor: '31' });
  const after = await page.evaluate(() => document.body.innerText);
  const moved = before === after ? 0 : before.split('\n').filter((line, i) => line !== after.split('\n')[i]).length;
  examined.mutationLines = moved;
  ok(moved > 0, `a mutation moved at least one rendered line (moved ${moved})`);
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹34,838.71', 'the 31-day divisor gives the calendar figure');
  await fill({ divisor: '30' });

  // 5. The readings agreeing on a 30-day month.
  await fill({ month: '30' });
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('there is only one figure'), 'the page says when the readings agree');

  // 6. Input the page must refuse.
  await fill({ paid: '35', month: '30' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '-', 'more days paid than the month holds shows no figure');
  await fill({ paid: '18', divisor: '0' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '-', 'a zero divisor shows no figure');
  await fill({ divisor: '30' });

  // 7. The statement, whole rather than clipped.
  await fill({ payslip: '35000' });
  {
    const fit = await page.evaluate(() => {
      const el = document.getElementById('statement');
      return { scroll: el.scrollHeight, client: el.clientHeight, lines: el.value.split('\n').length };
    });
    ok(fit.scroll <= fit.client + 8, `the whole statement is visible, not clipped (content ${fit.scroll}px in a ${fit.client}px box over ${fit.lines} lines)`);
    ok(fit.lines > 5, `the statement has content to clip (${fit.lines} lines)`);
  }

  // 8. Widths.
  for (const width of [320, 393, 900]) {
    await page.setViewport({ width, height: 900 });
    await page.reload({ waitUntil: 'load' });
    await fill({ salary: '60000', paid: '18', month: '31', divisor: '30', payslip: '35000' });
    const metrics = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    examined.widths += 1;
    ok(metrics.sw <= metrics.cw, `no sideways scroll at ${width}px (${metrics.sw} > ${metrics.cw})`);
    await moneyShapeScan(`at ${width}px`);
    if (width !== 900) {
      if (!existsSync(SHOTS)) mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: join(SHOTS, `part-month-${width}.png`), fullPage: true });
    }
  }
} finally {
  await browser.close();
}

// The boundary fixtures, before the population line: a check that can only pass is not a check.
{
  const fixtures = [
    ['₹999.99', true, 'below a thousand, plain rupees'],
    ['₹1,000.00', true, 'at the boundary, Indian grouping starts'],
    ['₹1,00,000.00', true, 'lakh grouping'],
    ['₹1000.00', false, 'a thousand without the grouping mark is not how this page prints money'],
    ['₹3483871', false, 'a bare number is not money'],
    ['₹3483871.00', false, 'ungrouped with paise is still ungrouped'],
    ['₹', false, 'a currency mark with no figure is a value that failed to render'],
    ['3483871', false, 'no currency mark at all'],
  ];
  for (const [text, expected, label] of fixtures) {
    ok(isMoney(text) === expected, `money shape fixture: ${label} (${text})`);
  }
}

// The population line. "Zero findings" and "scanned nothing" must not print the same, so the counts print every run.
console.log(`pm-page: examined ${examined.fields} field fills, ${examined.moneyStrings} money strings, ${examined.mutationLines} moved lines, ${examined.widths} widths`);
ok(examined.moneyStrings >= 20, `the money scan had a population (${examined.moneyStrings} strings)`);
ok(examined.widths === 3, `all three widths were examined (${examined.widths})`);

if (failures.length) {
  console.error(`pm-page: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`pm-page: ${checks} checks passed`);
