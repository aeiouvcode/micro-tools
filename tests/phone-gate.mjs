// The phone design review, wired into the runner as a ratchet rather than as a pass/fail on the whole fleet.
//
// Run:  node tests/phone-gate.mjs
//
// Why a ratchet. `tests/phone-first.mjs` measures the right things - body text below 16px, tap targets under 44px,
// text under its contrast floor, horizontal overflow - and it was not in run-all.mjs, so "phone design review
// passes" was one of the named go-live axes and nothing was checking it. On 16 December it reported 42 of 56 pages
// failing, almost all on body text set below 16px.
//
// Adding it as a plain gate would make every run red for 42 pages nobody is going to fix tonight, and a gate that
// can never open teaches the operator to route around it. So the pages that pass today are frozen in
// tests/phone-baseline.json and the rule is one-way: a page on that list must still pass, and the list may only
// grow. A page not on it is counted and named as below the floor, not excused.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const baseline = JSON.parse(readFileSync(join(here, 'phone-baseline.json'), 'utf8'));

let out = '';
try {
  out = execFileSync('node', [join(here, 'phone-first.mjs')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
} catch (error) {
  // phone-first exits 1 when any page fails, which is the normal case here: its output is the measurement.
  out = String(error.stdout || '');
}
if (!out.trim()) throw new Error('phone-gate: phone-first produced no output, so nothing was measured');

const verdicts = new Map();
for (const line of out.split('\n')) {
  const m = line.match(/^(\S+\.html)\s+(ok|FAIL)\b/);
  if (m) verdicts.set(m[1], m[2] === 'ok');
}
if (verdicts.size < 40) throw new Error(`phone-gate: only ${verdicts.size} page verdicts were read, which is not the fleet`);

const missing = baseline.pages.filter((p) => !verdicts.has(p));
const regressed = baseline.pages.filter((p) => verdicts.get(p) !== true);
const passing = [...verdicts].filter(([, ok]) => ok).map(([p]) => p).sort();
const added = passing.filter((p) => !baseline.pages.includes(p));

if (missing.length) {
  console.log(`phone-gate: ${missing.length} page(s) in the baseline were not measured at all: ${missing.join(', ')}`);
  process.exit(1);
}
if (regressed.length) {
  console.log(`phone-gate: ${regressed.length} page(s) regressed below the 16px floor: ${regressed.join(', ')}`);
  process.exit(1);
}
// The ratchet has a direction. A gate whose only condition is "nothing regressed" reports green forever while the debt
// sits there, so the count is part of the gate: it may not rise, and if it has not fallen since the recorded date the
// gate says so in its own output rather than letting a ledger pass for a gate.
const belowFloor = verdicts.size - passing.length;
const debt = baseline.debt;
if (!debt || typeof debt.belowFloor !== 'number' || typeof debt.asOf !== 'string') {
  console.log('phone-gate: tests/phone-baseline.json carries no debt count, so the gate cannot tell whether the debt is growing. Add debt: {asOf, belowFloor}.');
  process.exit(1);
}
if (belowFloor > debt.belowFloor) {
  const grew = [...verdicts].filter(([, ok]) => !ok).map(([p]) => p).filter((p) => !baseline.pages.includes(p));
  console.log(`phone-gate: the number of pages below the floor ROSE from ${debt.belowFloor} (as of ${debt.asOf}) to ${belowFloor}: ${grew.join(', ')}`);
  process.exit(1);
}
const daysSince = Math.floor((Date.now() - Date.parse(debt.asOf + 'T00:00:00')) / 86400000);
const staleAfter = Number(baseline.staleAfterDays || 14);
const stale = belowFloor >= debt.belowFloor && daysSince > staleAfter;
if (stale) {
  console.log(`phone-gate: ${belowFloor} pages are still below the floor, unchanged since ${debt.asOf} (${daysSince} days, stale after ${staleAfter}). The gate is green and the debt is not shrinking. Fix one page and lower belowFloor in the same commit.`);
}
console.log(`phone-gate: ${verdicts.size} pages surveyed, ${passing.length} at the floor, ${belowFloor} tracked as below it, none of the ${baseline.pages.length} in the baseline regressed`
  + `${belowFloor < debt.belowFloor ? `; the debt SHRANK from ${debt.belowFloor} to ${belowFloor}, lower belowFloor in tests/phone-baseline.json` : ''}`
  + `${added.length ? `; ${added.length} newly passing, add them to tests/phone-baseline.json: ${added.join(', ')}` : ''}`);
