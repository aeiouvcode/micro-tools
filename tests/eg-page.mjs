// The earnings page, driven as a reader drives it.
//
// Run:  node tests/eg-page.mjs
//
// The money check does not carry its own idea of what money looks like: it imports the formatter the page ships and
// compares each rendered figure with formatMoney(value) for the value the engine computed. A formatter change then
// fails in one place - here - rather than being approximated by a regex that goes stale.
import { existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { formatMoney } from '../money.mjs';
import { earningsReconciliation, toPaise } from '../earnings.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'file://' + join(root, 'earnings-vs-gross.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const SHOTS = process.env.SHOT_DIR || '/downloads';

let checks = 0;
const failures = [];
const examined = { fields: 0, moneySlots: 0, mutationLines: 0, widths: 0 };
function ok(condition, label) { checks += 1; if (!condition) failures.push(label); }
function equal(actual, expected, label) { ok(String(actual) === String(expected), `${label}: expected ${expected}, got ${actual}`); }

// The formatter's own negative shape, generated rather than retyped.
const NEGATIVE = formatMoney(-100000n);
ok(NEGATIVE !== formatMoney(100000n), `the formatter marks a negative differently from a positive (${NEGATIVE})`);

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 393, height: 900 });
  await page.goto(PAGE, { waitUntil: 'load' });

  async function fillTop(values) {
    for (const [id, value] of Object.entries(values)) {
      await page.$eval(`#${id}`, (el, v) => {
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, value);
      examined.fields += 1;
    }
  }
  async function fillLine(index, label, amount) {
    await page.$$eval('#lines .line', (rows, args) => {
      const row = rows[args.index];
      const inputs = row.querySelectorAll('input[type=text]');
      inputs[0].value = args.label;
      inputs[1].value = args.amount;
      inputs[1].dispatchEvent(new Event('input', { bubbles: true }));
    }, { index, label, amount });
    examined.fields += 2;
  }

  // Every money slot must equal the formatter applied to the engine's own value for the same inputs.
  async function moneyAgainstEngine(label, inputs) {
    const expected = earningsReconciliation({
      grossPaise: toPaise(inputs.gross),
      earnings: inputs.earnings.map(([l, a]) => ({ label: l, paise: toPaise(a) })),
    });
    const slots = await page.evaluate(() => {
      const out = {};
      out.verdict = document.getElementById('verdictAmount').textContent.trim();
      out.rows = Array.from(document.querySelectorAll('#rows .amt.money')).map((el) => el.textContent.trim());
      out.corrections = Array.from(document.querySelectorAll('#corrections .amt.money')).map((el) => el.textContent.trim());
      return out;
    });
    examined.moneySlots += 1 + slots.rows.length + slots.corrections.length;
    const gap = expected.gapPaise < 0n ? -expected.gapPaise : expected.gapPaise;
    equal(slots.verdict, formatMoney(expected.reconciles ? expected.totalEarningsPaise : gap), `${label}: the verdict figure is the formatter's output for the engine's value`);
    equal(slots.rows[0], formatMoney(expected.totalEarningsPaise), `${label}: the total earnings row`);
    equal(slots.rows[1], formatMoney(expected.grossPaise), `${label}: the printed gross row`);
    if (!expected.reconciles) {
      equal(slots.corrections[0], formatMoney(expected.grossCorrectionPaise), `${label}: the gross correction`);
      for (let n = 0; n < expected.scenarios.length; n += 1) {
        equal(slots.corrections[1 + n], formatMoney(expected.scenarios[n].wouldHaveToBePaise), `${label}: scenario ${n + 1}`);
      }
    }
  }

  // 1. The worked example does not reconcile: three lines totalling 1,00,000 against a printed gross of 1,02,000.
  const example = { gross: '102000', earnings: [['Basic', '60000'], ['House rent allowance', '25000'], ['Conveyance', '15000']] };
  await fillTop({ gross: '102000' });
  await moneyAgainstEngine('worked example', example);
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('₹1,00,000.00'), 'the total earnings are stated');
  ok((await page.$eval('#correctionsIntro', (el) => el.textContent)).includes('are at least as large as the gap'), 'the filter is stated in words');

  // 2. The mutation: change the gross and require rendered lines to move.
  const before = await page.evaluate(() => document.body.innerText);
  await fillTop({ gross: '100000' });
  const after = await page.evaluate(() => document.body.innerText);
  const moved = before === after ? 0 : before.split('\n').filter((line, i) => line !== after.split('\n')[i]).length;
  examined.mutationLines = moved;
  ok(moved > 0, `a mutation moved at least one rendered line (moved ${moved})`);
  await moneyAgainstEngine('reconciled', { gross: '100000', earnings: example.earnings });
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('comes to the gross the payslip prints'), 'the page says the lines add up');

  // 3. The filter: a 1,500 line cannot carry a gap that runs against it.
  await fillLine(2, 'Small', '1500');
  await fillTop({ gross: '84000' });
  const filtered = await page.evaluate(() => {
    const notes = Array.from(document.querySelectorAll('#corrections .note.bad')).map((el) => el.textContent);
    return { notes, intro: document.getElementById('correctionsIntro').textContent };
  });
  ok(filtered.notes.length === 1, `exactly one line is marked as unable to carry the gap (${filtered.notes.length})`);
  ok(filtered.notes[0].includes('would make the line negative'), 'and the reason is stated');
  ok(/One of the three lines cannot carry it at all/.test(filtered.intro), `the count is stated in words (${filtered.intro})`);
  await moneyAgainstEngine('with a filtered line', { gross: '84000', earnings: [['Basic', '60000'], ['House rent allowance', '25000'], ['Small', '1500']] });

  // 4. Adding a line recomputes and the new line is in the scenario list.
  await page.click('#addLine');
  await fillLine(2, 'Canteen', '1000');
  const scenarioCount = await page.$$eval('#corrections .line', (els) => els.length);
  equal(scenarioCount, 4, 'three lines give the gross row plus three scenarios');

  // 5. Clearing puts the worked example back.
  await page.click('#clearSaved');
  equal(await page.$eval('#gross', (el) => el.value), '102000', 'clear puts the worked example back');
  equal(await page.$$eval('#lines .line', (els) => els.length), 3, 'and puts the three example earnings lines back');

  // 6. The statement, whole rather than clipped.
  {
    const fit = await page.evaluate(() => {
      const el = document.getElementById('statement');
      return { scroll: el.scrollHeight, client: el.clientHeight, lines: el.value.split('\n').length };
    });
    ok(fit.scroll <= fit.client + 8, `the whole statement is visible, not clipped (content ${fit.scroll}px in a ${fit.client}px box over ${fit.lines} lines)`);
    ok(fit.lines > 6, `the statement has content to clip (${fit.lines} lines)`);
  }

  // 7. Widths.
  for (const width of [320, 393, 900]) {
    await page.setViewport({ width, height: 900 });
    await page.reload({ waitUntil: 'load' });
    await fillTop({ gross: '102000' });
    const metrics = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    examined.widths += 1;
    ok(metrics.sw <= metrics.cw, `no sideways scroll at ${width}px (${metrics.sw} > ${metrics.cw})`);
    await moneyAgainstEngine(`at ${width}px`, example);
    if (width !== 900) {
      if (!existsSync(SHOTS)) mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: join(SHOTS, `earnings-${width}.png`), fullPage: true });
    }
  }
} finally {
  await browser.close();
}

console.log(`eg-page: examined ${examined.fields} field fills, ${examined.moneySlots} money slots, ${examined.mutationLines} moved lines, ${examined.widths} widths`);
ok(examined.moneySlots >= 20, `the money slot scan had a population (${examined.moneySlots})`);
ok(examined.widths === 3, `all three widths were examined (${examined.widths})`);

if (failures.length) {
  console.error(`eg-page: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`eg-page: ${checks} checks passed`);
