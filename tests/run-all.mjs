// One number that covers the pages, rather than a number that covers some of them.
//
// Run:  node tests/run-all.mjs
//
// Each suite is run as its own process and judged on its exit code, so a suite that fails cannot be
// averaged away by the others. The floor is a count of suites that must have run: a run where nothing
// executed is a failure, not a pass.
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';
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
];
// A slice, for a runner that does not fit one shell window: --from N --count M over the same ordered list.
// The floor becomes the size of the slice, so a slice where nothing executed still fails. Slices are
// reported as slices; the number for the whole fleet is the sum of the slices, never one process.
const from = Math.max(1, Number(process.argv.includes('--from') ? process.argv[process.argv.indexOf('--from') + 1] : 1) || 1);
const count = process.argv.includes('--count') ? Number(process.argv[process.argv.indexOf('--count') + 1]) : SUITES.length;
const SLICE = SUITES.slice(from - 1, from - 1 + count);
const EXPECTED = Number(process.env.EXPECTED_SUITES || SLICE.length);
if (SLICE.length !== SUITES.length) console.log(`slice ${from}..${from + SLICE.length - 1} of ${SUITES.length} suites`);
if (SLICE.length === 0) { console.log('slice is empty: nothing to run, which is a failure rather than a pass'); process.exit(1); }

// One judge, used by the run and by the self-test: a suite passes on its exit code alone, never on
// what it printed. A suite that fails while printing nothing is still a failure.
function judge(file, args) {
  try {
    const out = execFileSync('node', [file.startsWith('/') ? file : join(here, file), ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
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
