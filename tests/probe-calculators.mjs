// The contradicting-input probe for the calculators.
//
// Run:  node tests/probe-calculators.mjs             every case
//       node tests/probe-calculators.mjs --control   prove the probe can fail
//
// Why this exists: the check pages were audited by handing them a statement whose parts contradict
// the total printed on it, because a check is only right if it says so. A calculator has no printed
// total to contradict, so that probe has nothing to say to it. What a calculator owes instead is
// that the figures it displays are the right figures, and that the lines it displays add up to the
// total it displays. Both are measured here:
//
//   1. every expected figure below was computed here, by hand from the definition, before the page
//      was opened, and is compared with what the page shows at the precision the page displays. No
//      expected value is read off the page, and none is produced by the page's own engine.
//   2. where a page shows component lines and a total, the case carries a `self` check that adds the
//      displayed lines and compares the sum with the displayed total. The tolerance is the rounding
//      the display itself causes: k figures each rounded to the page's unit can sit up to k/2 units
//      away from their exact sum, and every failing message prints the tolerance it used.
//
// --control is the proof that the probe can fail: it opens every page a second time, perturbs the
// asserted figure in the DOM by two display units, and requires every case to fail. A probe whose
// comparator is pointed at the wrong element, or whose tolerance swallows anything, passes the
// first run and the control alike; the control is what tells those apart.
//
// What this probe does NOT cover, stated rather than implied:
//   - xirr-cagr: it displays one figure per cash-flow set and no component lines, so a
//     lines-versus-total assertion has nothing to say; its own rate-solve suite drives the solver.
//   - emi-prepayment: its headline is a re-amortisation after a lump sum, and the case that would be
//     exact here (a zero-prepayment or zero-rate degenerate) exercises none of it; its own page gate
//     drives the engine against a re-amortisation.
//   - percentage-calculator: one figure and no lines, so it carries an expectation only.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const control = process.argv.includes('--control');

/** Strip everything a money figure can carry except its digits, sign and decimal point. */
const number = (text) => {
  const digits = String(text == null ? '' : text).replace(/[^0-9.\-]/g, '');
  return digits === '' || digits === '-' ? NaN : Number(digits);
};

/** The precision the page itself displayed: 0 decimals means the page rounds to the unit. */
const precisionOf = (text) => {
  const digits = String(text == null ? '' : text).replace(/[^0-9.\-]/g, '');
  return (digits.split('.')[1] || '').length;
};

const CASES = [
  {
    id: 'compound-interest, annual compounding',
    tool: 'compound-interest.html',
    set: { p: '100000', c: '0', r: '12', y: '1', f: '1' },
    read: { fv: 'fv', dep: 'dep', int: 'int' },
    // 100000 at a nominal 12% compounded once a year is 100000 x 1.12.
    expect: { fv: 112000, dep: 100000, int: 12000 },
    self: (n) => {
      const tolerance = 1.5; // three figures, each rounded to the rupee
      return Math.abs(n.dep + n.int - n.fv) <= tolerance
        ? null : `deposited ${n.dep} + interest ${n.int} = ${n.dep + n.int}, which is not the ${n.fv} displayed (tolerance ${tolerance})`;
    },
  },
  {
    id: 'compound-interest, monthly compounding',
    tool: 'compound-interest.html',
    set: { p: '100000', c: '0', r: '12', y: '1', f: '12' },
    read: { fv: 'fv', dep: 'dep', int: 'int' },
    // A nominal 12% compounded monthly is an effective 12.6825% a year, so 100000 x 1.126825.
    expect: { fv: 112682.503, dep: 100000, int: 12682.503 },
    self: (n) => {
      const tolerance = 1.5;
      return Math.abs(n.dep + n.int - n.fv) <= tolerance
        ? null : `deposited ${n.dep} + interest ${n.int} = ${n.dep + n.int}, which is not the ${n.fv} displayed (tolerance ${tolerance})`;
    },
  },
  {
    id: 'emi-calculator',
    tool: 'emi-calculator.html',
    set: { p: '500000', r: '9', y: '5' },
    read: { emi: 'emi', tp: 'tp', ti: 'ti' },
    // 500000 at 0.75% a month for 60 months: P x r / (1 - (1+r)^-n) = 10379.1776, and the total
    // interest is that payment times 60 less the principal.
    expect: { emi: 10379.177613, tp: 500000, ti: 122750.65679 },
    // No self check: the page shows no total payment, and its interest line is derived from its own
    // EMI, so the two component figures have nothing independent to be summed against. The figure
    // that can be wrong here is the EMI, and it is asserted above against the closed form.
    self: null,
  },
  {
    id: 'sip-calculator',
    tool: 'sip-calculator.html',
    set: { p: '5000', r: '12', y: '10' },
    read: { fv: 'fv', inv: 'inv', gain: 'gain' },
    // 5000 a month for 120 months at 1% a month, contribution at the start of each month:
    // 5000 x ((1.01^120 - 1)/0.01) x 1.01.
    expect: { fv: 1161695.38176, inv: 600000, gain: 561695.38176 },
    self: (n) => {
      const tolerance = 1.5;
      return Math.abs(n.inv + n.gain - n.fv) <= tolerance
        ? null : `invested ${n.inv} + gain ${n.gain} = ${n.inv + n.gain}, which is not the ${n.fv} displayed (tolerance ${tolerance})`;
    },
  },
  {
    id: 'swp-planner',
    tool: 'swp-planner.html',
    set: { initial: '1000000', withdrawal: '10000', rate: '8', step: '5', years: '10' },
    read: { balance: 'balance', total: 'total', months: 'months', deplete: 'deplete' },
    rows: { name: 'withdrawn', selector: '#table tr', cell: 1 },
    // 10,00,000 drawn at 10,000 a month, the withdrawal raised 5% a year, growing at (1.08)^(1/12) a
    // month: the corpus runs out in month 118 after 117 withdrawals totalling 14,62,807.26, leaving
    // 8,871.25 that is less than the next withdrawal.
    expect: { balance: 8871.249, total: 1462807.258, months: 117, deplete: 'Month 118' },
    self: (n, rows) => {
      const tolerance = rows.length * 0.5 + 0.5; // one rounded figure per row, plus the total
      const sum = rows.reduce((a, b) => a + b, 0);
      return Math.abs(sum - n.total) <= tolerance
        ? null : `the ${rows.length} yearly withdrawals add to ${sum}, which is not the ${n.total} displayed (tolerance ${tolerance})`;
    },
  },
  {
    id: 'gst-calculator, adding tax',
    tool: 'gst-calculator.html',
    set: { amt: '1000' },
    read: { base: 'base', tax: 'tax', total: 'total', s1: 's1', s2: 's2' },
    // 1000 at the 18% standard rate: tax 180, total 1180.
    expect: { base: 1000, tax: 180, total: 1180, s1: 90, s2: 90 },
    self: (n) => {
      const tolerance = 0.015; // three figures at the paisa
      if (Math.abs(n.base + n.tax - n.total) > tolerance) return `base ${n.base} + tax ${n.tax} = ${n.base + n.tax}, not the ${n.total} displayed (tolerance ${tolerance})`;
      if (Math.abs(n.s1 + n.s2 - n.tax) > tolerance) return `CGST ${n.s1} + SGST ${n.s2} = ${n.s1 + n.s2}, not the ${n.tax} tax displayed (tolerance ${tolerance})`;
      return null;
    },
  },
  {
    id: 'gst-calculator, removing tax',
    tool: 'gst-calculator.html',
    set: { amt: '1180' },
    clickText: 'Remove GST (inclusive)',
    read: { base: 'base', tax: 'tax', total: 'total', s1: 's1', s2: 's2' },
    // 1180 inclusive of 18% is a base of 1000 and tax of 180.
    expect: { base: 1000, tax: 180, total: 1180, s1: 90, s2: 90 },
    self: (n) => {
      const tolerance = 0.015;
      if (Math.abs(n.base + n.tax - n.total) > tolerance) return `base ${n.base} + tax ${n.tax} = ${n.base + n.tax}, not the ${n.total} displayed (tolerance ${tolerance})`;
      if (Math.abs(n.s1 + n.s2 - n.tax) > tolerance) return `CGST ${n.s1} + SGST ${n.s2} = ${n.s1 + n.s2}, not the ${n.tax} tax displayed (tolerance ${tolerance})`;
      return null;
    },
  },
  {
    id: 'in-hand-salary-manual',
    tool: 'in-hand-salary-manual.html',
    set: { ctc: '1500000', employer: '100000', variable: '200000', employeePf: '21600', pt: '2400', tds: '100000', other: '0' },
    read: { cashGross: 'cashGross', cashNet: 'cashNet', monthly: 'monthly', variableOut: 'variableOut' },
    // 15,00,000 CTC less 1,00,000 of employer cost is 14,00,000 of cash; the deductions typed are
    // 21,600 + 2,400 + 1,00,000 = 1,24,000; the regular cash salary is 14,00,000 - 2,00,000 of
    // variable, so the monthly in-hand is (12,00,000 - 1,24,000) / 12.
    expect: { cashGross: 1400000, cashNet: 1276000, monthly: 89666.67, variableOut: 200000 },
    self: (n) => {
      // The page shows no deduction lines, so the lines-versus-total check here is the identity a
      // reader can do from the typed figures: gross less the deductions typed is the net shown.
      const typed = 21600 + 2400 + 100000 + 0;
      const tolerance = 0.015;
      return Math.abs(n.cashGross - typed - n.cashNet) <= tolerance
        ? null : `gross ${n.cashGross} less the ${typed} of deductions typed = ${n.cashGross - typed}, not the ${n.cashNet} displayed (tolerance ${tolerance})`;
    },
  },
  {
    id: 'india-income-tax, both regimes',
    tool: 'india-income-tax-ay2026-27.html',
    set: { gross: '2000000', oldDed: '500000', newDed: '750000' },
    read: { oldTax: 'oldTax', newTax: 'newTax', oldIncome: 'oldIncome', newIncome: 'newIncome' },
    rows: { name: 'detail', selector: '#detail tr', cell: null },
    // Old regime on 15,00,000: 12,500 + 20% of 5,00,000 + 30% of 5,00,000 = 2,62,500 slab tax, no
    // rebate above 5,00,000, 4% cess 10,500, total 2,73,000. New regime on 12,50,000: 20,000 + 10% of
    // 4,50,000 = 67,500 slab tax, section 87A rebate limited to the tax above 12,00,000 (17,500),
    // leaving 50,000, cess 2,000, total 52,000.
    expect: { oldTax: 273000, newTax: 52000, oldIncome: 1500000, newIncome: 1250000 },
    self: (n, rows) => {
      // The detail table is three lines per regime: slab tax, the 87A rebate, the 4% cess. Slab tax
      // less the rebate plus the cess is the total the page prints above the table.
      const tolerance = 2.5; // three figures rounded to the rupee, twice
      if (rows.length !== 3) return `the detail table has ${rows.length} lines, expected 3`;
      const totals = [0, 1].map((column) => rows[0][column] - rows[1][column] + rows[2][column]);
      const shown = [n.oldTax, n.newTax];
      for (const column of [0, 1]) {
        if (Math.abs(totals[column] - shown[column]) > tolerance) {
          return `${column === 0 ? 'old' : 'new'} regime: slab tax less rebate plus cess is ${totals[column]}, not the ${shown[column]} displayed (tolerance ${tolerance})`;
        }
      }
      return null;
    },
  },
  {
    id: 'hra-exemption',
    tool: 'hra-exemption.html',
    set: { basic: '600000', da: '0', commission: '0', hra: '300000', rent: '350000', city: 'metro' },
    read: { a: 'a', b: 'b', c: 'c', exempt: 'exempt', taxable: 'taxable' },
    // Salary 6,00,000; the three tests are HRA received 3,00,000, 50% of salary 3,00,000, and rent
    // less 10% of salary 3,50,000 - 60,000 = 2,90,000. The exemption is the smallest, 2,90,000, and
    // the taxable part is the HRA less that.
    expect: { a: 300000, b: 300000, c: 290000, exempt: 290000, taxable: 10000 },
    self: (n) => {
      const tolerance = 0.015;
      const smallest = Math.min(n.a, n.b, n.c);
      if (Math.abs(smallest - n.exempt) > tolerance) return `the three tests are ${n.a}, ${n.b} and ${n.c}, whose smallest is ${smallest}, not the ${n.exempt} exemption displayed (tolerance ${tolerance})`;
      if (Math.abs(n.exempt + n.taxable - 300000) > tolerance) return `exempt ${n.exempt} + taxable ${n.taxable} is not the 300000 of HRA typed (tolerance ${tolerance})`;
      return null;
    },
  },
  {
    id: 'percentage-calculator',
    tool: 'percentage-calculator.html',
    set: { a: '15', b: '200' },
    read: { out: 'out' },
    // 15% of 200 is 30.
    expect: { out: 30 },
    // One figure and no lines: there is nothing for a lines-versus-total check to say.
    self: null,
  },
  {
    id: 'loan-effective-rate',
    tool: 'loan-effective-rate.html',
    set: { principal: '2000000', rate: '9', months: '240', fee: '20000' },
    read: { emi: 'emi', net: 'net', effective: 'effective', total: 'total' },
    // 20,00,000 at 9% over 240 months is a payment of 17,994.5191; a 20,000 fee leaves 19,80,000
    // received, whose internal rate is 0.7615% a month, an effective 9.5339% a year. The total is
    // defined by the page as the EMI it shows times the term, 17,994.52 x 240, so that a reader can
    // reproduce it from the two cards; the exact sum of unrounded payments is 21 paise below it and
    // the page says so in its note.
    expect: { emi: 17994.5191, net: 1980000, effective: 9.5338666, total: 4318684.8 },
    self: (n) => {
      // The page defines this total as the EMI shown times the term, so the bound is the rounding of
      // the two printed figures, not the term times half a paisa.
      const tolerance = 0.005;
      if (Math.abs(n.total - n.emi * 240) > tolerance) return `EMI ${n.emi} x 240 = ${n.emi * 240}, not the ${n.total} total displayed (tolerance ${tolerance})`;
      return null;
    },
  },
  {
    id: 'rent-proration',
    tool: 'rent-proration.html',
    set: { rent: '30000', start: '2026-02-01', end: '2026-02-14', deposit: '', 'first-month': false },
    read: { charge: 'charge-amount' },
    rows: { name: 'months', selector: '#month-rows tr', cell: 2, totalSelector: '#month-total tr', totalCell: 2 },
    // 30,000 a month for 1-14 February 2026, a 28-day month on the actual-days convention:
    // 30,000 x 14 / 28 = 15,000.00.
    expect: { charge: 15000 },
    self: (n, rows, totals) => {
      // Each month row prints the exact fraction truncated to four decimals, so four rows can sit up
      // to 0.0004 away in total, and the total itself is rounded to the paisa.
      const tolerance = rows.length * 0.0001 + 0.005;
      const sum = rows.reduce((a, b) => a + b, 0);
      if (Math.abs(sum - totals[0]) > tolerance) return `the month rows add to ${sum}, not the ${totals[0]} total displayed (tolerance ${tolerance})`;
      if (Math.abs(n.charge - totals[0]) > 0.005) return `the charge shown is ${n.charge} and the month total is ${totals[0]} (tolerance 0.005)`;
      return null;
    },
  },
];

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0].replace(/^\//, '');
  const file = join(ROOT, name);
  if (!name || !existsSync(file)) {
    response.writeHead(404, { 'content-type': 'text/plain' });
    response.end('not here');
    return;
  }
  response.writeHead(200, { 'content-type': name.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
  response.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });

/** Drive one case. `perturb` names a label whose displayed figure is moved by `step` before reading. */
const runCase = async (c, perturb) => {
  const page = await browser.newPage();
  await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 2, isMobile: true });
  await page.goto(origin + '/' + c.tool, { waitUntil: 'load', timeout: 60000 });
  const got = await page.evaluate((spec, bump) => {
    for (const [id, value] of Object.entries(spec.set || {})) {
      const el = document.getElementById(id);
      if (!el) return { error: 'no element #' + id };
      if (el.type === 'checkbox') {
        el.checked = value === true || value === 'true';
      } else {
        el.value = value;
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (spec.clickText) {
      const target = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === spec.clickText);
      if (!target) return { error: 'no button labelled ' + spec.clickText };
      target.click();
    }
    if (bump) {
      const el = document.getElementById(bump.id);
      if (!el) return { error: 'no element #' + bump.id + ' to perturb' };
      const digits = el.textContent.replace(/[^0-9.\-]/g, '');
      const decimals = (digits.split('.')[1] || '').length;
      const moved = (Number(digits) + bump.step).toFixed(decimals);
      // Replace the numeric run in place, so the currency symbol stays and only the figure moves.
      el.textContent = el.textContent.replace(/[0-9][0-9.,]*/, moved);
    }
    const out = {};
    for (const [label, id] of Object.entries(spec.read || {})) {
      const el = document.getElementById(id);
      out[label] = el ? el.textContent.trim() : null;
    }
    if (spec.rows) {
      const cells = (row) => [...row.children].map((cell) => cell.textContent.trim());
      const take = (row) => {
        const c = cells(row);
        return Number(String(c[spec.rows.cell]).replace(/[^0-9.\-]/g, ''));
      };
      out._rows = [...document.querySelectorAll(spec.rows.selector)].map(take);
      out._rowCells = [...document.querySelectorAll(spec.rows.selector)].map(cells);
      out._totals = spec.rows.totalSelector
        ? [...document.querySelectorAll(spec.rows.totalSelector)].map((row) => Number(String(cells(row)[spec.rows.totalCell]).replace(/[^0-9.\-]/g, '')))
        : [];
    }
    return out;
  }, c, perturb || null);
  await page.close();
  return got;
};

const judge = (c, got) => {
  const problems = [];
  if (got.error) return { problems: [got.error] };
  const n = {};
  for (const [label, want] of Object.entries(c.expect)) {
    const raw = got[label];
    const decimals = precisionOf(raw);
    const tolerance = decimals === 0 ? 0.5 + 1e-9 : 0.5 * 10 ** -decimals + 1e-9;
    if (typeof want === 'number') {
      const shown = number(raw);
      n[label] = shown;
      if (!(Math.abs(shown - want) <= tolerance)) {
        problems.push(`${label}: page shows "${raw}", expected ${want} (tolerance ${tolerance.toFixed(4)})`);
      }
    } else {
      n[label] = raw;
      if (String(raw).trim() !== String(want).trim()) problems.push(`${label}: page shows "${raw}", expected "${want}"`);
    }
  }
  if (c.self) {
    // The india-tax detail table is read as cells, not as one column.
    const rows = c.rows && c.rows.cell === null
      ? got._rowCells.map((cells) => [number(cells[1]), number(cells[2])])
      : (got._rows || []);
    const totals = got._totals || [];
    const problem = c.self(n, rows, totals);
    if (problem) problems.push('lines do not add to the total: ' + problem);
  }
  return { problems };
};

const results = [];
for (const c of CASES) {
  const got = await runCase(c);
  const { problems } = judge(c, got);
  results.push({ id: c.id, tool: c.tool, problems, self: Boolean(c.self) });
}

// The control: every case, a second time, with the first asserted figure moved by two display units.
const blind = [];
if (control) {
  for (const c of CASES) {
    const labels = Object.keys(c.expect).filter((k) => typeof c.expect[k] === 'number');
    if (!labels.length) continue;
    const label = labels[0];
    const probe = await runCase(c);
    const decimals = precisionOf(probe[label]);
    const step = decimals === 0 ? 2 : 2 * 10 ** -decimals;
    const got = await runCase(c, { id: c.read[label], step });
    const { problems } = judge(c, got);
    if (problems.length === 0) blind.push(`${c.id}: still passed with ${label} moved by ${step}`);
  }
}

await browser.close();
server.close();

for (const r of results) {
  console.log(`${r.problems.length === 0 ? 'PASS' : 'FAIL'}  ${r.id}${r.problems.length ? '\n        ' + r.problems.join('\n        ') : ''}`);
}
const passed = results.filter((r) => r.problems.length === 0).length;
const withSelf = results.filter((r) => r.self).length;
console.log(`\nprobe: ${passed} of ${results.length} cases pass over ${new Set(results.map((r) => r.tool)).size} pages; ${withSelf} of ${results.length} also add their displayed lines to their displayed total`);
if (control) {
  for (const b of blind) console.log(`PROBE BLIND  ${b}`);
  console.log(blind.length === 0
    ? `probe control: ${results.length} of ${results.length} cases fail when the asserted figure is moved by two display units`
    : `probe control: ${blind.length} case(s) accept a figure moved by two display units`);
}
process.exit(passed === results.length && blind.length === 0 ? 0 : 1);
