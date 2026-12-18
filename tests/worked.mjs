// Worked examples against the pages as this repo builds them: fill the fields, read what the page
// shows, compare with a value computed independently and written into the case file. The expected
// value is never taken from the page.
//
// Run:  node tests/worked.mjs            (all cases)
//       node tests/worked.mjs --tool emi-prepayment.html
// Needs puppeteer-core and a Chrome binary. Pages are served from this directory, not from the
// deployed site, so a case fails when the repo's page is wrong even if the deployed one is older.
//
// A case is: { tool, set, read, expect, textContains, click, clickId, clickText, note }.
//   set   field id to value. A key of the form "radio:name=value" ticks a radio, "check:id" a box.
//   read  label to element id; a field reads .value, anything else reads textContent.
//   match label to a regular expression, for a field that holds more than one figure.
//   expect label to number or string. Numbers compare at the precision the page displays, so a
//          figure shown to the paisa must match to the paisa and a whole rupee to the rupee.
//
// --selftest runs every case a second time with one expected number deliberately wrong, and
// requires that run to FAIL. A comparator with the wrong element id, a stale value, or a tolerance
// wide enough to swallow anything would pass the first run and the mutated one alike; the selftest
// is what tells those apart from a comparator that works.
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { decideScope } from './scope-decision.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const cases = JSON.parse(readFileSync(join(here, 'worked-cases.json'), 'utf8'));
const only = process.argv.includes('--tool') ? process.argv[process.argv.indexOf('--tool') + 1] : null;
const selftest = process.argv.includes('--selftest');
const planOnly = process.argv.includes('--plan-only');
const baseArg = process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : (process.env.WORKED_BASE || 'origin/main');

// SCOPING, AND EVERY WAY IT CAN FAIL OPEN TO THE FULL SET.
// The 36 pages this suite drives are standalone - measured, not assumed: no external script src, no stylesheet link and
// no non-relative import anywhere among them - so an untouched page cannot break because something it shares changed.
// That is what makes it safe to run only the pages a diff touches. The scoping exists because eleven seconds across 35
// pages that cannot have changed is the kind of cost that gets a check skipped, and a check people skip is a check that
// cannot fail, arriving by another route.
//
// EVERY FALLBACK RUNS THE FULL POPULATION AND SAYS WHY. A fallback that runs everything silently is indistinguishable
// from scoping being broken the other way, and an empty diff that scoped to zero cases would make this suite green by
// running nothing - the worst outcome available to a check whose purpose is catching regressions.
const gitOut = (args) => {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch { return null; }
};
const allTools = [...new Set(cases.filter((c) => c.retired === undefined).map((c) => c.tool))];
const scope = (() => {
  const baseResolves = baseArg ? gitOut(['rev-parse', '--verify', `${baseArg}^{commit}`]) !== null : false;
  const merges = baseResolves ? gitOut(['rev-list', '--merges', `${baseArg}..HEAD`]) : '';
  const changed = baseResolves && merges !== null ? gitOut(['diff', '--name-only', `${baseArg}..HEAD`]) : null;
  return decideScope({
    only,
    base: baseArg,
    baseResolves,
    mergeCount: merges === null ? 0 : merges.split('\n').filter(Boolean).length,
    diffKnown: changed !== null,
    changedPages: changed === null ? [] : changed.split('\n').filter(Boolean),
    allTools,
  });
})();
if (planOnly) {
  console.log(JSON.stringify({ pages: scope.tools.length, of: allTools.length, why: scope.why, tools: scope.tools }, null, 1));
  process.exit(0);
}
console.error(`worked: ${scope.why} (${scope.tools.length} of ${allTools.length} pages)`);

// A case whose expectation is not attached to a read compares undefined with a value and reports a
// mismatch nobody can act on. So the case file is checked before any page is opened: every expect
// and match label must be read, and an empty case list is a failure, not a pass.
// A case marked retired is kept for the record and not run: the page it drives was retired, so the fields it sets no
// longer exist and the figure it reads is no longer on the page. Every retired case must say why, in the case file,
// because "not run" without a reason is how a case quietly stops checking anything.
function retiredCases(list) {
  const retired = (list || []).filter((c) => c.retired !== undefined);
  for (const c of retired) {
    if (typeof c.retired !== 'string' || c.retired.trim().length < 40) throw new Error(`worked: the retired case for ${c.tool} carries no reason`);
  }
  return retired;
}

function validateCases(list) {
  const faults = [];
  if (!Array.isArray(list) || list.length === 0) faults.push('the case file holds no cases');
  (list || []).forEach((c, index) => {
    const read = Object.keys(c.read || {});
    for (const label of Object.keys(c.expect || {})) {
      if (!read.includes(label)) faults.push(`case ${index} (${c.tool}) expects ${label} but never reads it`);
    }
    for (const label of Object.keys(c.match || {})) {
      if (!read.includes(label)) faults.push(`case ${index} (${c.tool}) matches ${label} but never reads it`);
    }
    if (!c.tool || !existsSync(join(ROOT, c.tool))) faults.push(`case ${index} names no page that exists: ${c.tool}`);
  });
  if (faults.length) {
    console.error('case file is not usable:');
    for (const fault of faults) console.error(`  ${fault}`);
    process.exit(2);
  }
}
validateCases(cases);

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
const results = [];

const runCase = async (c) => {
  const page = await browser.newPage();
  await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 2, isMobile: true });
  await page.goto(origin + '/' + c.tool, { waitUntil: 'load', timeout: 60000 });
  const got = await page.evaluate((spec) => {
    for (const [id, value] of Object.entries(spec.set || {})) {
      if (id.startsWith('radio:')) {
        const [name, want] = id.slice(6).split('=');
        const el = document.querySelector(`input[name="${name}"][value="${want}"]`);
        if (!el) return { error: 'no radio ' + name + '=' + want };
        el.checked = true;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        continue;
      }
      if (id.startsWith('check:')) {
        const el = document.getElementById(id.slice(6));
        if (!el) return { error: 'no checkbox #' + id.slice(6) };
        el.checked = value === true || value === 'true';
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        continue;
      }
      const el = document.getElementById(id);
      if (!el) return { error: 'no element #' + id };
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (spec.rows) {
      // Pages that build their own rows: click the page's own add button once per row, then type
      // into the row the page just created. Hand-building the DOM would test a page nobody sees.
      for (const group of spec.rows) {
        const add = document.getElementById(group.add);
        const host = document.getElementById(group.host);
        if (!add || !host) return { error: 'no row host or add button: ' + group.host + '/' + group.add };
        // Some pages seed their own rows before the reader types anything (the electricity check seeds
        // three slab rows and one other charge). Fill the rows that exist first and click the page's own
        // add button only when a case needs more rows than the page has, so a seeded row is overwritten
        // rather than left empty above the rows this case fills.
        let index = 0;
        for (const values of group.values) {
          while (host.children.length <= index) add.click();
          const row = host.children[index];
          index += 1;
          const inputs = row ? row.querySelectorAll('input') : [];
          if (inputs.length < values.length) return { error: group.host + ': the page built ' + inputs.length + ' inputs for ' + values.length + ' values' };
          values.forEach((value, position) => {
            inputs[position].value = value;
            inputs[position].dispatchEvent(new Event('input', { bubbles: true }));
            inputs[position].dispatchEvent(new Event('change', { bubbles: true }));
          });
        }
      }
    }
    if (spec.clickText) {
      const target = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === spec.clickText);
      if (target) target.click();
    }
    if (spec.clickId) { const t = document.getElementById(spec.clickId); if (t) t.click(); }
    const btn = document.querySelector('button:not(.secondary):not(.ghost)');
    if (spec.click && btn) btn.click();
    const out = {};
    for (const [label, id] of Object.entries(spec.read || {})) {
      const el = document.getElementById(id);
      if (!el) { out[label] = null; continue; }
      const isField = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
      out[label] = (isField ? el.value : el.textContent).trim();
    }
    const fieldText = [...document.querySelectorAll('input,textarea')].map((e) => e.value || '').join(' ');
    out._text = (document.body.innerText + ' ' + fieldText).replace(/\s+/g, ' ');
    return out;
  }, c);

  const problems = [];
  if (got.error) problems.push(got.error);
  for (const [label, want] of Object.entries(c.expect || {})) {
    const raw = got[label];
    const digits = String(raw).replace(/[^0-9.\-]/g, '');
    const decimals = (digits.split('.')[1] || '').length;
    const tolerance = decimals === 0 ? 0.5 : 0.5 * 10 ** -decimals + 1e-9;
    const isNum = typeof want === 'number';
    const ok = isNum ? Math.abs(Number(digits) - want) <= tolerance : String(raw).trim() === String(want).trim();
    if (!ok) problems.push(`${label}: page shows "${raw}", expected ${want}`);
  }
  for (const [label, pattern] of Object.entries(c.match || {})) {
    const raw = String(got[label] == null ? '' : got[label]);
    if (!new RegExp(pattern).test(raw)) problems.push(`${label}: "${raw}" does not match /${pattern}/`);
  }
  for (const needle of c.textContains || []) {
    if (!got._text.includes(needle)) problems.push(`page text lacks "${needle}"`);
  }
  await page.close();
  return { problems, got };
};

const skipped = retiredCases(cases);
if (skipped.length) console.log(`worked: ${skipped.length} case(s) retired with a reason in the case file: ${[...new Set(skipped.map((c) => c.tool))].join(', ')}`);

for (const c of cases) {
  if (c.retired !== undefined) continue;
  if (!scope.tools.includes(c.tool)) continue;
  const { problems, got } = await runCase(c);
  results.push({ tool: c.tool, note: c.note, pass: problems.length === 0, problems, got });
}

// THE PLAN AND THE EXECUTION ARE TWO DIFFERENT COMPUTATIONS, AND THIS IS THE ASSERTION THAT THEY AGREE. A runner that
// plans one set and runs another looks correct in both numbers separately - it happened here: the scope was computed as
// one page and the loop ran all 35, and the summary said "76 of 76 pass over 35 pages" after one page had run. The
// failure is silent in either direction, so it is an assertion rather than a habit.
{
  const planned = [...new Set(scope.tools)].sort();
  const executed = [...new Set(results.map((r) => r.tool))].sort();
  const same = planned.length === executed.length && planned.every((t, i) => t === executed[i]);
  if (!same) {
    console.error(`worked: the plan and the run disagree - planned ${planned.length} page(s) (${planned.join(', ')}) and executed ${executed.length} (${executed.join(', ')})`);
    process.exit(1);
  }
}

// The oracle selftest: one expected number made deliberately impossible, per case.
const blind = [];
if (selftest) {
  for (const c of cases) {
    if (c.retired !== undefined) continue;
    if (!scope.tools.includes(c.tool)) continue;
    const labels = Object.keys(c.expect || {}).filter((k) => typeof c.expect[k] === 'number');
    if (!labels.length) continue;
    const label = labels[0];
    const want = c.expect[label];
    // One unit at the precision the page actually displays, taken from the real run: a whole-rupee
    // page is mutated by a rupee, a paisa page by a paisa. A mutation finer than the display would
    // pass on any comparator and prove nothing.
    const shown = String((results.find((r) => r.tool === c.tool && r.got) || {}).got?.[label] ?? '');
    const decimals = ((shown.replace(/[^0-9.\-]/g, '').split('.')[1]) || '').length;
    const step = decimals === 0 ? 1 : 10 ** -decimals;
    const impossible = Number((want + step).toFixed(decimals));
    const mutated = { ...c, expect: { ...c.expect, [label]: impossible } };
    const { problems } = await runCase(mutated);
    if (problems.length === 0) blind.push(`${c.tool}: ${label} still passed with ${impossible} instead of ${want} at ${decimals} decimals`);
  }
}

await browser.close();
server.close();
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.tool}${r.pass ? '' : '\n        ' + r.problems.join('\n        ')}`);
const passed = results.filter((r) => r.pass).length;
console.log(`\nworked examples: ${passed} of ${results.length} pass over ${new Set(results.map((r) => r.tool)).size} pages`);
if (selftest) {
  for (const b of blind) console.log(`ORACLE BLIND  ${b}`);
  console.log(blind.length === 0 ? `oracle selftest: ${results.length} of ${results.length} cases reject an impossible value` : `oracle selftest: ${blind.length} case(s) accept an impossible value`);
}
process.exit(passed === results.length && blind.length === 0 ? 0 : 1);
