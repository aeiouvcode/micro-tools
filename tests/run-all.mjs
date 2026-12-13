// One number that covers the pages, rather than a number that covers some of them.
//
// Run:  node tests/run-all.mjs
//
// Each suite is run as its own process and judged on its exit code, so a suite that fails cannot be
// averaged away by the others. The floor is a count of suites that must have run: a run where nothing
// executed is a failure, not a pass.
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SUITES = [
  ['guards.mjs', [], 'guards self-test'],
  ['guards.mjs', ['--mutate', 'population'], 'guards mutant population'],
  ['guards.mjs', ['--mutate', 'probe'], 'guards mutant probe'],
  ['guards.mjs', ['--mutate', 'compare'], 'guards mutant compare'],
  ['guards.mjs', ['--mutate', 'fetch'], 'guards mutant fetch'],
  ['guards.mjs', ['--mutate', 'cachebust'], 'guards mutant cachebust'],
  ['worked.mjs', []],
  ['probe-calculators.mjs', []],
  ['probe-calculators.mjs', ['--control'], 'probe control'],
  ['index-cards.mjs', []],
  ['fleet-count.mjs', []],
  ['generators-idempotent.mjs', []],
  ['nav.mjs', ['--check'], 'nav --check'],
  ['build.mjs', ['--check'], 'build --check (move-out)'],
  ['build-cc.mjs', ['--check'], 'build-cc --check (credit card)'],
  ['build-dm.mjs', ['--check'], 'build-dm --check (deposit maturity)'],
  ['build-hb.mjs', ['--check'], 'build-hb --check (hospital bill)'],
  ['hb-page.mjs', []],
  ['hb-crosscheck.mjs', []],
  ['hb-gates.mjs', []],
  // The grouping table. Every other money suite asserts the value of a figure, and a grouping defect does not
  // change a value, which is why one shipped: 1500 printed as 15,00 passed all 76 suites. This one asserts the
  // rendered string at every boundary from 99 upward, on the shared formatter and on each page's own copy.
  ['money-format.mjs', []],
  // The render harness, proving it repeats itself. The comparison it does needs two trees, so what runs here is the
  // property the comparison rests on: the same tree captured twice must produce identical captures.
  ['render-diff.mjs', ['--selftest'], 'render-diff selftest'],
  // The deploy ledger's refusal rule, exercised on fixtures: a gate that is unrun, a gate that failed, and a gate
  // that is absent from the list entirely, which must not read as a pass.
  ['gate-ledger.mjs', ['--selftest'], 'gate ledger self-test'],
  ['worked.mjs', ['--selftest'], 'oracle selftest'],
  ['ps-ceiling.mjs', []],
  ['ps-message.mjs', []],
  ['ps-page.mjs', []],
  ['ps-crosscheck.mjs', []],
  ['ps-hash.mjs', []],
  ['ps-netpay.mjs', []],
  ['ps-blankrate.mjs', []],
  ['ps-example.mjs', []],
  ['crosslink.mjs', []],
  ['lq-letter.mjs', []],
  ['dm-letter.mjs', []],
  ['mo-letter.mjs', []],
  ['eb-letter.mjs', []],
  ['cc-letter.mjs', []],
  ['rd-letter.mjs', []],
  ['hb-letter.mjs', []],
  ['numerals.mjs', []],
  ['loan-engine.mjs', []],
  ['refinance-engine.mjs', []],
  ['fee-engine.mjs', []],
  ['invoice-engine.mjs', []],
  ['build-invoice.mjs', ['--check'], 'build-invoice --check (invoice cash now)'],
  ['build-fee-financing.mjs', ['--check'], 'build-fee-financing --check (refinance fee financing)'],
  ['build-refinance.mjs', ['--check'], 'build-refinance --check (loan refinance break-even)'],
  ['build-loan.mjs', ['--check'], 'build-loan --check (loan offer comparison)'],
  ['slip-engine.mjs', []],
  ['build-slip.mjs', ['--check'], 'build-slip --check (salary slip)'],
  ['slip-check.mjs', []],
  ['rates-drift.mjs', []],
  ['gst-page.mjs', []],
  ['states.mjs', []],
  ['emi-page.mjs', []],
  ['pw-page.mjs', []],
  ['analytics-flag.mjs', []],
  ['no-external.mjs', []],
  ['dm-page.mjs', []],
  ['cc-page.mjs', []],
  ['run-all.mjs', ['--selftest'], 'runner self-test'],
  // Batch one of the retired-script triage, first five: no fixture needed, all green when measured on
  // 13 December 2026.
  ['rate-rounding.mjs', []],
  ['rate-solve.mjs', []],
  ['gst-midpoint.mjs', []],
  ['tax-oracle.mjs', []],
  ['claim-crosscheck.mjs', []],
  // Second five, same triage.
  ['dm-crosscheck.mjs', []],
  ['ff-crosscheck.mjs', []],
  ['lq-crosscheck.mjs', []],
  ['rd-crosscheck.mjs', []],
  ['cc-predictions.mjs', []],
  // These three read their oracle by a path resolved from the script, so the runner may be started anywhere.
  ['eb-crosscheck.mjs', []],
  ['hh-crosscheck.mjs', []],
  // Batch two of the triage. served.mjs used to key its population on the diff against origin/main, which is
  // empty the moment main is pushed, so it passed after every deploy without fetching a byte; it now reads back
  // the pages the last page commit changed and fails if it has nothing to read. hash-structural compared page
  // dates against git instead of the manifest that governs them and printed 36 false disagreements while
  // exiting 0; it now compares against tests/updated.json and fails on a page it cannot check.
  ['served.mjs', ['--wait', '60'], 'served: the last deploy, read back from the live site'],
  ['hash-structural.mjs', ['--check'], 'hash-structural: every page date against the manifest'],
  // Batch three of the triage: the layout suites that measure a rendered page and pass.
  ['layout.mjs', []],
  ['ff-layout.mjs', []],
  ['pw-layout.mjs', []],
  // The result rows at 390, measured on the drawn text rather than on the boxes: a cell whose text is wider than
  // its column draws over its neighbour while every box stays inside the row, which is how "MATCH, BEFORE SURCHARGE"
  // ran through the figure it judges. Every verdict the render can produce is measured, in three states.
  ['rows-390.mjs', [], 'rows-390: no cell draws over its neighbour, for every verdict the row can carry'],
  ['conflict-markers.mjs', [], 'conflict-markers: no file carries conflict markers'],
  ['store.mjs', [], 'store: the tab keeps the figures and the clear control removes them'],
  ['css-audit.mjs', [], 'css-audit: every rule in every stylesheet proved in effect or named'],
  // The audit's own blind spot, planted: a rule that changes only a bottom margin, and a class that changes nothing.
  // The first must read as an effect and the second as lost, or the audit is judging rules on a property list it
  // cannot see the effect of - which is how three pages nearly lost a live style.
  ['css-audit.mjs', ['--plant-props'], 'css-audit planted properties'],
];
// A slice, for a runner that does not fit one shell window: --from N --count M over the same ordered list.
// The floor becomes the size of the slice, so a slice where nothing executed still fails. Slices are
// reported as slices; the number for the whole fleet is the sum of the slices, never one process.
const from = Math.max(1, Number(process.argv.includes('--from') ? process.argv[process.argv.indexOf('--from') + 1] : 1) || 1);
const count = process.argv.includes('--count') ? Number(process.argv[process.argv.indexOf('--count') + 1]) : SUITES.length;
// A suite that reads the deployed site cannot pass before a push, so a gate built on the full run would refuse
// every push that changes a served byte - a gate that can never open is one the operator learns to route around.
// --pre-push runs everything that can be established from the build and the repository, and names what it left out
// rather than quietly running a smaller list.
const LIVE_DEPENDENT = new Set(['served.mjs']);
const prePush = process.argv.includes('--pre-push');
const pool = prePush ? SUITES.filter(([file]) => !LIVE_DEPENDENT.has(file)) : SUITES;
if (prePush) console.log(`pre-push: ${LIVE_DEPENDENT.size} suite(s) left out because they read the deployed site and cannot pass before a push: ${[...LIVE_DEPENDENT].join(', ')}`);
const SLICE = pool.slice(from - 1, from - 1 + count);
const EXPECTED = Number(process.env.EXPECTED_SUITES || SLICE.length);
if (SLICE.length !== pool.length) console.log(`slice ${from}..${from + SLICE.length - 1} of ${pool.length} suites`);
if (SLICE.length === 0) { console.log('slice is empty: nothing to run, which is a failure rather than a pass'); process.exit(1); }

// Every script in this directory is either a suite, a helper a suite loads, or explicitly retired. A script
// that is none of those looks runnable and is not run, and nothing in the suite says so: index-nav.mjs rewrote
// the deployed front door into a design the other tests reject, and nav-measure.mjs crashed on every run.
// Both were deleted rather than repaired, and this is the check that stops the next one arriving quietly.
{
  const retiredPath = join(here, 'retired.json');
  const file = existsSync(retiredPath) ? JSON.parse(readFileSync(retiredPath, 'utf8')) : { retired: [] };
  const retired = file.retired || [];
  // A script named in a decision is accounted for whether or not the decision was to run it: the file records
  // what was decided, and "decided not to run, here is why" is as explicit as "retired".
  const decided = (file.decisions || []).flatMap((d) => d.scripts || []);
  const pending = [...((file.pending_decision && file.pending_decision.scripts) || []), ...decided];
  const suiteFiles = new Set(SUITES.map(([file]) => file));
  const suiteSources = [...suiteFiles].filter((f) => f !== 'run-all.mjs').map((f) => [f, readFileSync(join(here, f), 'utf8')]);
  const scripts = readdirSync(here).filter((n) => /\.(mjs|py)$/.test(n) && n !== 'run-all.mjs');
  if (pending.length) console.log(`run-all: ${pending.length} script(s) in tests/ are run by no suite and are listed in tests/retired.json as pending a decision`);
  const unaccounted = scripts.filter((n) => !suiteFiles.has(n) && !retired.includes(n) && !pending.includes(n)
    && !suiteSources.some(([f, src]) => f !== n && src.includes(n)));
  if (unaccounted.length) {
    console.error(`run-all: ${unaccounted.length} script(s) are neither run by this suite, loaded by a suite, nor listed in tests/retired.json: ${unaccounted.join(', ')}`);
    console.error('run-all: a script that is not run must be visibly retired rather than quietly present');
    process.exit(1);
  }
}

// One judge, used by the run and by the self-test: a suite passes on its exit code alone, never on
// what it printed. A suite that fails while printing nothing is still a failure.
// A suite that prints a failure count and still exits 0 is the vacuous check this lane keeps finding: served.mjs
// said "nothing to read back", hash-structural printed 36 disagreements, phone-first printed "7 of 44 pages
// fail". The exit code is the judge, so a passing suite whose own output counts failures above zero is a failure
// here, whatever it chose to return.
// Only a summary line counts: one that begins with the number ("7 check(s) failed") or reads "7 of 44 pages
// fail". A suite's running commentary can mention a failure and still be a pass - guards.mjs prints "3 case(s)
// failed once population was neutered" precisely because it is proving a mutant was caught - so the matcher is
// anchored rather than searching for the word anywhere.
const CLAIMS_FAILURES = [/^(\d+)\b[^\n]{0,40}\b(fail|fails|failed)\b/i, /\b(\d+) of \d+\b[^\n]{0,30}\b(fail|fails|failed)\b/i];
const claims = (out) => out.split('\n')
  .map((line) => { for (const re of CLAIMS_FAILURES) { const m = line.match(re); if (m) return Number(m[1]); } return null; })
  .filter((n) => Number.isFinite(n) && n > 0);

function judge(file, args) {
  try {
    const out = execFileSync('node', [file.startsWith('/') ? file : join(here, file), ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const counted = claims(out);
    if (counted.length) return { ok: false, last: `printed a failure count (${counted.join(', ')}) but exited 0: a report that counts failures is a check` };
    return { ok: true, last: out.trim().split('\n').filter(Boolean).pop() || '' };
  } catch (error) {
    const out = String(error.stdout || '') + String(error.stderr || '');
    return { ok: false, last: out.trim().split('\n').filter(Boolean).slice(-2).join(' / ') };
  }
}

// The positive control for the number that says "all pass". A failure count that can silently read
// zero is the least trustworthy number here, so the judge is run against cases that must fail before
// the run is allowed to report a clean sweep.
if (process.argv.includes('--selftest')) {
  const dir = tmpdir();
  const cases = [
    ['selftest-pass.mjs', 'process.exit(0);', true],
    ['selftest-fail-loud.mjs', 'console.log("boom"); process.exit(1);', false],
    ['selftest-fail-quiet.mjs', 'process.exit(1);', false],
    ['selftest-throws.mjs', 'throw new Error("boom");', false],
  ];
  let wrong = 0;
  for (const [name, source, wantOk] of cases) {
    const path = join(dir, name);
    writeFileSync(path, source);
    if (readFileSync(path, 'utf8') !== source) throw new Error(`runner self-test: ${name} did not land`);
    const got = judge(path, []);
    if (got.ok !== wantOk) { wrong += 1; console.log(`FAIL  ${name}: judged ${got.ok ? 'pass' : 'fail'}, expected ${wantOk ? 'pass' : 'fail'}`); }
  }
  if (wrong) { console.log(`\nrunner self-test: ${wrong} of ${cases.length} cases judged wrongly`); process.exit(1); }
  console.log(`runner self-test: ${cases.length} cases, a quiet failure and a thrown failure are both counted`);
  process.exit(0);
}

let failed = 0;
let ran = 0;
for (const [file, args, label] of SLICE) {
  const name = label || (args.length ? `${file} ${args.join(' ')}` : file);
  const { ok, last } = judge(file, args);
  ran += 1;
  if (!ok) failed += 1;
  console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${last ? ' — ' + last.slice(0, 160) : ''}`);
}

if (ran < EXPECTED) {
  console.log(`\nonly ${ran} of ${EXPECTED} suites ran`);
  process.exit(1);
}
console.log(`\n${ran - failed} of ${ran} suites passed`);
process.exit(failed === 0 ? 0 : 1);
