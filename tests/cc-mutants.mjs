// The eight mutants, as a standing pre-ship gate for the credit card page.
//
// Run:  node tests/cc-mutants.mjs
//
// Each mutant is the real page with one defect injected, and each must make cc-page.mjs fail. A
// harness that only ever passes on the good page has proved nothing: the question is whether it can
// tell the good page from eight broken ones. The last check runs the page itself, which must pass, so
// a mutant that fails for an unrelated reason cannot make the suite look green.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const pagePath = join(root, 'credit-card-interest-check.html');
const page = readFileSync(pagePath, 'utf8');

const REDUCE = `    var worst = verdicts.reduce(function (acc, v) {
      var rank = { differs: 3, cannot: 2, match: 1 };
      return rank[v.verdict] > rank[acc] ? v.verdict : acc;
    }, 'match');`;

const MUTANTS = [
  ['headline taken from the first line instead of reduced over all of them', REDUCE,
    "    var worst = verdicts.length ? verdicts[0].verdict : 'match';"],
  ['the statement date charged as a day (the off-by-one RBI\u2019s own 200 caught)', 'for (let d = 0; d < span; d += 1) {',
    'for (let d = 0; d <= span; d += 1) {'],
  ['charges capitalised, which the Master Direction forbids', ".filter((r) => r.kind === 'purchase' && r.amount > 0)",
    ".filter((r) => (r.kind === 'purchase' || r.kind === 'charge') && r.amount > 0)"],
  ['interest counted from the statement date, not the transaction date',
    'const chargeFrom = priorCleared ? (dueDate || start) : start;', 'const chargeFrom = statementDate;'],
  ['payments ignored, so interest runs on the total amount due', '      let left = credits[creditIdx].amount;', '      let left = 0;'],
  ['the interest-free period dropped, so a cleared cycle still shows interest',
    'const chargeFrom = priorCleared ? (dueDate || start) : start;', 'const chargeFrom = start;'],
  ['one day-count reading only, so a figure between the two can never be cannot-check',
    'var low = Math.min(a.total, b.total), high = Math.max(a.total, b.total);', 'var low = a.total, high = a.total;'],
  ['every line reported as a match regardless of the figure',
    '      } else if (Math.abs(lineLow - r.charged) <= 1 || Math.abs(lineHigh - r.charged) <= 1) {', '      } else if (true) {'],
];

const dir = mkdtempSync(join(tmpdir(), 'cc-mutants-'));
let bad = 0;
try {
  for (const [name, from, to] of MUTANTS) {
    if (!page.includes(from)) {
      console.log(`FAIL  ${name}\n        the mutation site is not in the page, so this mutant proves nothing`);
      bad += 1;
      continue;
    }
    const p = join(dir, 'mutant.html');
    writeFileSync(p, page.replace(from, to));
    let caught = false;
    try {
      execFileSync(process.execPath, [join(here, 'cc-page.mjs'), p], { stdio: 'pipe' });
    } catch {
      caught = true;
    }
    if (!caught) bad += 1;
    console.log(`${caught ? 'caught' : 'MISSED'}  ${name}`);
  }
  let clean = true;
  try {
    execFileSync(process.execPath, [join(here, 'cc-page.mjs'), pagePath], { stdio: 'pipe' });
  } catch {
    clean = false;
    bad += 1;
  }
  console.log(`${clean ? 'pass  ' : 'FAIL  '} the real page passes the same harness`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log(`\ncc-mutants: ${MUTANTS.length - bad + (bad ? 0 : 1)} of ${MUTANTS.length + 1} checks as intended`);
process.exit(bad ? 1 : 0);
