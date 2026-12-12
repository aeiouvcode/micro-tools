// The hospital engine against an independent oracle, 5,000 bills.
//
// Run:  python3 tests/hb-oracle.py && node tests/hb-crosscheck.mjs
//
// The oracle is Python, written from the definitions in integer paise rather than ported from hospital.mjs,
// and it writes the cases and their expected values. This runs the engine over the same inputs and compares
// every figure the page shows: each line total, the subtotal, the tax, the net, the printed total, the
// difference and the verdict. A mismatch is printed with the case that produced it.
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkBill } from '../hospital.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const casesPath = '/tmp/hb-cases.json';
// Regenerated every run, so the cases can never be stale against the oracle that made them.
execFileSync('python3', [join(here, 'hb-oracle.py')], { stdio: ['ignore', 'ignore', 'inherit'] });
if (!existsSync(casesPath)) {
  console.error('hb-crosscheck: run `python3 tests/hb-oracle.py` first');
  process.exit(2);
}
const cases = JSON.parse(readFileSync(casesPath, 'utf8'));
if (!Array.isArray(cases) || cases.length === 0) {
  console.error('hb-crosscheck: the case file holds no cases');
  process.exit(2);
}

const problems = [];
let checked = 0;
for (const [index, { input, expect }] of cases.entries()) {
  const got = checkBill(input);
  checked += 1;
  if (!got.ok) { problems.push(`case ${index}: refused a valid bill: ${got.errors[0]}`); continue; }
  const compare = (name, mine, theirs) => {
    if (mine !== theirs) problems.push(`case ${index}: ${name} is ${mine}, oracle says ${theirs}`);
  };
  got.lines.forEach((line, position) => compare(`line ${position + 1} total`, Number(line.totalPaise), expect.lineTotals[position]));
  compare('subtotal', Number(got.subtotalPaise), expect.subtotal);
  compare('tax', Number(got.taxPaise), expect.tax);
  compare('net', Number(got.netPaise), expect.net);
  compare('printed', Number(got.printedPaise), expect.printed);
  compare('difference', Number(got.differencePaise), expect.difference);
  compare('verdict', got.verdict, expect.verdict);
  // P1: the figures the page displays must add to the figure it displays as due.
  const displayed = Number(got.subtotalPaise) + Number(got.taxPaise) - Number(got.discountPaise) - Number(got.paidPaise);
  if (displayed !== Number(got.netPaise)) problems.push(`case ${index}: the displayed lines come to ${displayed}, the amount due is ${got.netPaise}`);
  if (problems.length > 12) break;
}

for (const problem of problems.slice(0, 12)) console.log(`FAIL  ${problem}`);
if (problems.length === 0) {
  console.log(`hb-crosscheck: ${checked} bills, every line total, subtotal, tax, net, difference and verdict equal to the independent oracle, and the displayed lines add to the amount due in all ${checked}`);
} else {
  console.log(`hb-crosscheck: ${problems.length} mismatch(es) over ${checked} bills`);
}
process.exit(problems.length === 0 ? 0 : 1);
