// The deductions page, driven as a reader drives it.
//
// Run:  node tests/dg-page.mjs
//
// The money check does not carry its own idea of what money looks like: it imports the formatter the page ships and
// compares each rendered figure with formatMoney(value) for the value the engine computed. A formatter change then
// fails in one place - here - rather than being approximated by a regex that goes stale.
import { existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { formatMoney } from '../money.mjs';
import { deductionReconciliation, toPaise } from '../deductions.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'file://' + join(root, 'deductions-vs-gross.html');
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
    const expected = deductionReconciliation({
      grossPaise: toPaise(inputs.gross),
      deductions: inputs.deductions.map(([l, a]) => ({ label: l, paise: toPaise(a) })),
      netPaise: toPaise(inputs.net),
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
    equal(slots.verdict, formatMoney(expected.reconciles ? expected.impliedNetPaise : gap), `${label}: the verdict figure is the formatter's output for the engine's value`);
    equal(slots.rows[0], formatMoney(expected.grossPaise), `${label}: the gross row`);
    equal(slots.rows[1], formatMoney(expected.totalDeductedPaise), `${label}: the total deducted row`);
    equal(slots.rows[2], formatMoney(expected.impliedNetPaise), `${label}: the implied net row`);
    equal(slots.rows[3], formatMoney(expected.netPaise), `${label}: the printed net row`);
    if (!expected.reconciles) {
      equal(slots.corrections[0], formatMoney(expected.grossCorrectionPaise), `${label}: the gross correction`);
      for (let n = 0; n < expected.scenarios.length; n += 1) {
        equal(slots.corrections[1 + n], formatMoney(expected.scenarios[n].wouldHaveToBePaise), `${label}: scenario ${n + 1}`);
      }
    }
  }

  // 1. The worked example does not reconcile: 1,00,000 less 25,000 against 76,000.
  const example = { gross: '100000', net: '76000', deductions: [['Provident fund', '20000'], ['Professional tax', '5000']] };
  await fillTop({ gross: '100000', net: '76000' });
  await moneyAgainstEngine('worked example', example);
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('₹75,000.00'), 'the implied net is stated');
  ok((await page.$eval('#correctionsIntro', (el) => el.textContent)).includes('Both deductions are at least as large as the gap, so neither is ruled out'), 'when nothing is filtered out the copy reads as English at a count of two');

  // 2. The mutation: change the net and require rendered lines to move.
  const before = await page.evaluate(() => document.body.innerText);
  await fillTop({ net: '75000' });
  const after = await page.evaluate(() => document.body.innerText);
  const moved = before === after ? 0 : before.split('\n').filter((line, i) => line !== after.split('\n')[i]).length;
  examined.mutationLines = moved;
  ok(moved > 0, `a mutation moved at least one rendered line (moved ${moved})`);
  await moneyAgainstEngine('reconciled', { gross: '100000', net: '75000', deductions: example.deductions });
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('comes to the net the payslip prints'), 'the page says the figures agree');

  // 3. The filter: a 500 deduction cannot carry a 1,000 gap.
  await fillLine(1, 'Something small', '500');
  await fillTop({ net: '80500' });
  const filtered = await page.evaluate(() => {
    const notes = Array.from(document.querySelectorAll('#corrections .note.bad')).map((el) => el.textContent);
    return { notes, intro: document.getElementById('correctionsIntro').textContent };
  });
  ok(filtered.notes.length === 1, `exactly one deduction is marked as unable to carry the gap (${filtered.notes.length})`);
  ok(filtered.notes[0].includes('would make the deduction negative'), 'and the reason is stated');
  ok(/One of the two deductions cannot carry it at all/.test(filtered.intro), `the count is stated in words (${filtered.intro})`);
  await moneyAgainstEngine('with a filtered deduction', { gross: '100000', net: '80500', deductions: [['Provident fund', '20000'], ['Something small', '500']] });

  // 4. Adding a deduction line recomputes and the new line is in the scenario list.
  await page.click('#addLine');
  await fillLine(2, 'Canteen', '1000');
  const scenarioCount = await page.$$eval('#corrections .line', (els) => els.length);
  equal(scenarioCount, 4, 'three deductions give the gross line plus three scenarios');

  // 5. Clearing puts the worked example back.
  await page.click('#clearSaved');
  equal(await page.$eval('#net', (el) => el.value), '76000', 'clear puts the worked example back');
  equal(await page.$$eval('#lines .line', (els) => els.length), 2, 'and puts the two example deductions back');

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
    await fillTop({ gross: '100000', net: '76000' });
    const metrics = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    examined.widths += 1;
    ok(metrics.sw <= metrics.cw, `no sideways scroll at ${width}px (${metrics.sw} > ${metrics.cw})`);
    await moneyAgainstEngine(`at ${width}px`, example);
    if (width !== 900) {
      if (!existsSync(SHOTS)) mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: join(SHOTS, `deductions-${width}.png`), fullPage: true });
    }
  }
} finally {
  await browser.close();
}

console.log(`dg-page: examined ${examined.fields} field fills, ${examined.moneySlots} money slots, ${examined.mutationLines} moved lines, ${examined.widths} widths`);
ok(examined.moneySlots >= 20, `the money slot scan had a population (${examined.moneySlots})`);
ok(examined.widths === 3, `all three widths were examined (${examined.widths})`);

if (failures.length) {
  console.error(`dg-page: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`dg-page: ${checks} checks passed`);
