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

// Three outcomes, not two. A mutant is CAUGHT when the harness runs and fails at least one check,
// MISSED when the harness runs and passes everything, and UNASSESSED when the harness never reached
// a verdict - a crashed Chrome, a missing file, a timeout. Before this split, any non-zero exit was
// read as "caught", so a harness that died on the way in counted as a passing gate; and the count
// line did arithmetic that could not report the real total either.
function classify(stdout, stderr, code) {
  const m = String(stdout || '').match(/cc-page: (\d+) of (\d+) checks pass/);
  if (m) {
    const passed = Number(m[1]), total = Number(m[2]);
    return { kind: passed < total ? 'failed' : 'passed', failed: total - passed, total, code };
  }
  const why = String(stderr || stdout || '').split('\n').filter(Boolean).slice(0, 2).join(' / ') || 'no output';
  return { kind: 'unassessed', code, why: why.slice(0, 200) };
}

function runHarness(pageFile) {
  try {
    const stdout = execFileSync(process.execPath, [join(here, 'cc-page.mjs'), pageFile],
      { stdio: 'pipe', timeout: 180000, encoding: 'utf8' });
    const v = classify(stdout, '', 0);
    return v;
  } catch (e) {
    const v = classify(e.stdout, e.stderr, e.status === undefined ? 'signal ' + e.signal : e.status);
    if (v.kind === 'failed') {
      const first = String(e.stdout || '').split('\n').filter((l) => l.startsWith('FAIL')).slice(0, 1).join('');
      return { ...v, firstFail: first.replace(/^FAIL\s+/, '') };
    }
    return v;
  }
}

// The classifier is itself checked, with the three cases that mattered: a run that failed checks, a
// run that passed everything, and a run that died before any verdict. If it cannot tell them apart,
// the gate above is not measuring anything.
const classCases = [
  ['a run that failed a check is a failure', classify('FAIL  something\n\ncc-page: 29 of 30 checks pass on x.html', '', 1).kind, 'failed'],
  ['a run that passed everything is a pass', classify('\ncc-page: 30 of 30 checks pass on x.html', '', 0).kind, 'passed'],
  ['a run that died is unassessed, not a catch', classify('', 'Error: ENOTEMPTY: directory not empty', 1).kind, 'unassessed'],
];
let classBad = 0;
for (const [name, got, want] of classCases) {
  const ok = got === want;
  if (!ok) classBad += 1;
  console.log(`${ok ? 'ok   ' : 'FAIL '} ${name} (got ${got})`);
}

const dir = mkdtempSync(join(tmpdir(), 'cc-mutants-'));
let bad = classBad;
let good = 0;
let total = 0;
try {
  for (const [name, from, to] of MUTANTS) {
    if (!page.includes(from)) {
      console.log(`FAIL  ${name}\n        the mutation site is not in the page, so this mutant proves nothing`);
      bad += 1;
      continue;
    }
    const p = join(dir, 'mutant.html');
    writeFileSync(p, page.replace(from, to));
    const verdict = runHarness(p);
    if (verdict.kind === 'failed') { good += 1; console.log(`caught  ${name}`); }
    else if (verdict.kind === 'passed') { bad += 1; console.log(`MISSED  ${name}  (the harness passed a page carrying this defect)`); }
    else { bad += 1; console.log(`FAIL    ${name}\n        the harness did not run to a verdict (exit ${verdict.code}): ${verdict.why}`); }
    total += 1;
  }
  const real = runHarness(pagePath);
  if (real.kind === 'passed') { good += 1; console.log('pass    the real page passes the same harness'); }
  else if (real.kind === 'failed') { bad += 1; console.log(`FAIL    the real page passes the same harness\n        ${real.failed} of its ${real.total} checks failed: ${real.firstFail}`); }
  else { bad += 1; console.log(`FAIL    the real page passes the same harness\n        the harness did not run to a verdict (exit ${real.code}): ${real.why}`); }
  total += 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log(`\ncc-mutants: ${good} of ${total} checks as intended` + (bad ? `, ${bad} did not run` : ''));
process.exit(bad || good !== total ? 1 : 0);
