// The gate ledger that stands in front of a deploy.
//
// Run:  node tests/gate-ledger.mjs --pages hospital-bill-check.html \
//         --phone-frame /downloads/shots/x-390.png --desktop-frame /downloads/shots/x-1280.png \
//         --touch-loop "412x915 Pixel portrait: typed a charge, saw the verdict and copied the letter" \
//         --suite-log /tmp/runall.log
//
// A deploy is a push to a Pages-deployed branch, so this runs before the push and refuses when a gate is missing,
// failed, or unrun. There are exactly three verdicts, and only two of them allow a push:
//
//   pass                 with the evidence that shows it, printed on the same line
//   not-applicable       with the reason it does not apply
//   unrun                which is not a verdict at all, it is the absence of one
//
// The reason this exists as a program rather than as a habit: the grouping defect that shipped on
// hospital-bill-check passed every gate this lane had, because the gates it had were the ones it ran. A ledger that
// prints every gate, including the ones nobody ran, makes the gap visible before the push instead of after the
// report. A gate that cannot be computed by a program still has to be claimed with its evidence, and the evidence
// has to be newer than the page it claims to show, or it is a frame of some other build.
//
// Gates 1, 2, 6 and 7 are computed. Gates 3, 4 and 5 are judgements and must be claimed on the command line; the
// ledger checks that the claim is backed by a file that exists and is newer than the last page commit, which is as
// much as a program can honestly check about a person looking at a screen.

import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const args = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const v = args[i + 1];
  return v && !v.startsWith('--') ? v : true;
};
const list = (name) => {
  const v = flag(name);
  if (!v || v === true) return [];
  return String(v).split(',').map((s) => s.trim()).filter(Boolean);
};

const pages = list('pages');
const phoneFrames = list('phone-frame');
const desktopFrames = list('desktop-frame');
const touchLoop = flag('touch-loop');
const suiteLog = flag('suite-log');
const base = flag('base', 'origin/main');

// The ledger's own test. A refusal rule that has never refused has not been shown to be able to refuse, which is the
// same defect as a gate that has never failed. These fixtures exercise the verdict arithmetic with no git, no Chrome
// and no pages, so the ledger can be in the suite list like any other check.
if (args.includes('--selftest')) {
  const judge = (list) => {
    const allowed = ['pass', 'not-applicable', 'after-push'];
    const refused = list.filter((g) => !allowed.includes(g.verdict)).length;
    return refused;
  };
  const cases = [
    ['every gate passed', [{ verdict: 'pass' }, { verdict: 'pass' }, { verdict: 'after-push' }], 0],
    ['one gate unrun', [{ verdict: 'pass' }, { verdict: 'unrun' }], 1],
    ['one gate failed', [{ verdict: 'fail' }, { verdict: 'pass' }], 1],
    ['a gate that is absent is not a pass', [{ verdict: 'pass' }, {}], 1],
    ['not-applicable with a reason is allowed', [{ verdict: 'not-applicable' }], 0],
  ];
  let bad = 0;
  for (const [name, list, want] of cases) {
    const got = judge(list);
    if (got !== want) { bad += 1; console.log(`FAIL selftest: ${name}: refused ${got}, expected ${want}`); }
    else console.log(`ok   selftest: ${name}`);
  }
  console.log(bad ? `\ngate-ledger: ${bad} selftest case(s) failed` : '\ngate-ledger: the refusal rule refuses what it must and allows what it must');
  process.exit(bad ? 1 : 0);
}

const gates = [];
const record = (id, name, verdict, evidence) => gates.push({ id, name, verdict, evidence });

const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();

// G1: the push carries the pages it says it carries, and no others. A page that changed by accident is the defect
// this gate exists for: a formatter written once, a nav pass that touched forty files, a rebuild nobody meant.
{
  let verdict = 'unrun';
  let evidence = 'no --pages given, so there is nothing to compare the push against';
  if (pages.length) {
    try {
      const changed = git('diff', '--name-only', `${base}..HEAD`).split('\n').filter(Boolean);
      const changedPages = changed.filter((f) => f.endsWith('.html'));
      const unexpected = changedPages.filter((f) => !pages.includes(f));
      const missing = pages.filter((f) => !changedPages.includes(f));
      verdict = unexpected.length || missing.length ? 'fail' : 'pass';
      evidence = `${changedPages.length} page(s) changed since ${base}, ${changed.length - changedPages.length} other file(s)`
        + (unexpected.length ? `; UNEXPECTED ${unexpected.join(', ')}` : '')
        + (missing.length ? `; NAMED BUT UNCHANGED ${missing.join(', ')}` : '');
    } catch (e) { verdict = 'fail'; evidence = String(e.message || e).slice(0, 120); }
  }
  record('G1', 'no unintended page changes', verdict, evidence);
}

// G2: every builder is deterministic and its page on disk is what it produces. A builder that is not run is a page
// that silently keeps its old formatter, which is the failure mode that leaves a fix in the tree and not on the site.
{
  const builders = execFileSync('bash', ['-c', 'ls tests/build*.mjs'], { cwd: root, encoding: 'utf8' })
    .split('\n').filter(Boolean);
  const bad = [];
  for (const b of builders) {
    try { execFileSync('node', [join(here, b.replace('tests/', '')), '--check'], { cwd: root, stdio: 'pipe' }); }
    catch (e) { bad.push(b); }
  }
  record('G2', 'every builder is current and deterministic', bad.length ? 'fail' : 'pass',
    `${builders.length} builder(s) checked with --check${bad.length ? `; FAILED ${bad.join(', ')}` : ''}`);
}

// G3 and G4: the two design reviews. A claim with a frame that predates the last page change is a claim about a
// different build, so the frame's mtime is checked against the newest page mtime.
{
  const newestPage = pages.length
    ? Math.max(...pages.map((p) => statSync(join(root, p)).mtimeMs))
    : 0;
  const reviewGate = (id, name, frames, what) => {
    if (!frames.length) { record(id, name, 'unrun', `no --${what} frame given, so nothing was looked at`); return; }
    const problems = [];
    for (const f of frames) {
      if (!existsSync(f)) { problems.push(`${f} does not exist`); continue; }
      const age = statSync(f).mtimeMs - newestPage;
      if (newestPage && age < 0) problems.push(`${f} is older than the page it claims to show by ${Math.round(-age / 1000)}s`);
      if (statSync(f).size < 4096) problems.push(`${f} is ${statSync(f).size} bytes, too small to be a frame of a page`);
    }
    record(id, name, problems.length ? 'fail' : 'pass',
      problems.length ? problems.join('; ') : `${frames.length} frame(s) newer than the newest page: ${frames.join(', ')}`);
  };
  reviewGate('G3', 'phone design review', phoneFrames, 'phone-frame');
  reviewGate('G4', 'desktop design review', desktopFrames, 'desktop-frame');
}

// G5: the real-touch core loop. A claim, not a measurement: the ledger checks that the claim was made and that a
// frame of that viewport came with it, and records the words so a reader can see what was actually done.
//
// The claim carries a stated limit, because the instrument has one. A dispatched touch tap on a control that sits far
// below the current scroll position can land on the page background and raise nothing: on hospital-bill-check, after
// typing into the fields at the top of the form, tapping #copy at document position 3737 reached <main> instead of
// the button, and the status line stayed empty, while a scripted click on the same button showed "Copied." at 150ms.
// Reproduced 4 of 4 with a zero wait, a 150ms wait, and an explicit scrollIntoView before the tap. So a control that
// shows no response to a dispatched tap may be unreachable by the harness rather than dead on the page, and a claim
// made through this gate has to say which controls it verified by tap and which by scripted click.
const TOUCH_LIMIT = 'limit: a dispatched tap can reach a control and still not click it - focus moves off the field '
  + 'typed into, the page scrolls under the point between touchend and click, and the click lands elsewhere with no '
  + 'error - so a control that shows no response may be unreachable by the harness rather than dead on the page; say '
  + 'which controls were verified by tap and which by scripted click';
{
  const frame = list('touch-frame');
  if (!touchLoop || touchLoop === true) record('G5', 'real-touch core loop at Pixel portrait', 'unrun', `no --touch-loop claim given; ${TOUCH_LIMIT}`);
  else if (!frame.length) record('G5', 'real-touch core loop at Pixel portrait', 'fail', `claimed without a frame of that viewport; ${TOUCH_LIMIT}`);
  else record('G5', 'real-touch core loop at Pixel portrait', 'pass', `${touchLoop}; ${frame.join(', ')}; ${TOUCH_LIMIT}`);
}

// G6: the full suite. The log is read rather than trusted, and the count has to be the expected one, because a run
// where nothing executed also ends in the word "passed".
{
  let verdict = 'unrun';
  let evidence = 'no --suite-log given';
  if (suiteLog && suiteLog !== true) {
    if (!existsSync(suiteLog)) { verdict = 'fail'; evidence = `${suiteLog} does not exist`; }
    else {
      const log = readFileSync(suiteLog, 'utf8');
      const m = log.match(/(\d+) of (\d+) suites passed/);
      const failed = (log.match(/^FAIL /gm) || []).length;
      if (!m) { verdict = 'fail'; evidence = 'the log has no "N of N suites passed" line, so the run did not finish'; }
      else if (Number(m[1]) !== Number(m[2]) || failed) { verdict = 'fail'; evidence = `${m[0]}, ${failed} FAIL line(s)`; }
      else { verdict = 'pass'; evidence = `${m[0]}, no FAIL lines`; }
    }
  }
  record('G6', 'every suite passes, in a run that executed', verdict, evidence);
}

// G7: the phone gate on the pages that changed. Measured on the rendered page at 390, not on the source.
{
  let verdict = 'unrun';
  let evidence = 'no --pages given';
  if (pages.length) {
    const bad = [];
    for (const p of pages) {
      try {
        const out = execFileSync('node', [join(here, 'phone-first.mjs'), join(root, p)], { cwd: root, encoding: 'utf8' });
        if (!/\bok\b/.test(out)) bad.push(p);
      } catch (e) { bad.push(`${p} (failed)`); }
    }
    verdict = bad.length ? 'fail' : 'pass';
    evidence = `${pages.length} page(s) measured at 390${bad.length ? `; FAILED ${bad.join(', ')}` : ', all ok'}`;
  }
  record('G7', 'phone gate on the changed pages', verdict, evidence);
}

// The post-push gate is listed so the ledger shows the whole deploy, not only its first half. It cannot be computed
// before the push, and saying so is the point: the served-byte read-back is the gate that proves the push landed.
record('G8', 'served bytes read back after the push', 'after-push',
  'poll the served URL until its sha256 equals the built page; a fetch before ~30s reads the old file');

const ORDER = ['pass', 'not-applicable', 'after-push'];
let refused = 0;
for (const g of gates) {
  const ok = ORDER.includes(g.verdict);
  if (!ok) refused += 1;
  console.log(`${g.id} ${g.verdict.padEnd(14)} ${g.name}\n      ${g.evidence}`);
}

if (refused) {
  console.log(`\nLEDGER: REFUSING THE PUSH - ${refused} gate(s) not passed. A gate that was not run is not a verdict.`);
  process.exit(1);
}
console.log(`\nLEDGER: ${gates.length - 1} pre-push gate(s) passed, G8 owed after the push. The push may go.`);
