// One number that covers the pages, rather than a number that covers some of them.
//
// Run:  node tests/run-all.mjs
//
// Each suite is run as its own process and judged on its exit code, so a suite that fails cannot be
// averaged away by the others. The floor is a count of suites that must have run: a run where nothing
// executed is a failure, not a pass.
import { execFileSync } from 'node:child_process';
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
  ['lq-letter.mjs', []],
  ['dm-letter.mjs', []],
  ['mo-letter.mjs', []],
  ['eb-letter.mjs', []],
  ['cc-letter.mjs', []],
  ['rd-letter.mjs', []],
  ['hb-letter.mjs', []],
  ['numerals.mjs', []],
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
];
const EXPECTED = Number(process.env.EXPECTED_SUITES || SUITES.length);

let failed = 0;
let ran = 0;
for (const [file, args, label] of SUITES) {
  const name = label || (args.length ? `${file} ${args.join(' ')}` : file);
  let ok = true;
  let last = '';
  try {
    const out = execFileSync('node', [join(here, file), ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    last = out.trim().split('\n').filter(Boolean).pop() || '';
  } catch (error) {
    ok = false;
    const out = String(error.stdout || '') + String(error.stderr || '');
    last = out.trim().split('\n').filter(Boolean).slice(-2).join(' / ');
  }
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
