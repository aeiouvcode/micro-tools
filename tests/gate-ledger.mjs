// The gate ledger: everything a deploy must clear, in two halves that can both actually be satisfied.
//
// BEFORE THE PUSH  (refuses the push unless every gate passes or is not-applicable with a reason)
//   G1  the diff carries the pages it names and no others
//   G2  every builder is current and deterministic
//   G3  phone design review, claimed, with a frame newer than the page
//   G4  desktop design review, same
//   G5  real-touch core loop at Pixel portrait, claimed, with a frame of that viewport
//   G6  no secret material in the diff
//   G7  every suite passes, in a run that executed (run-all --pre-push, which names what it leaves out)
//   G8  the phone gate passes on each changed page
//
// AFTER THE PUSH  (run separately; a failure here is an incident, not a decision)
//   P1  the served bytes match the build, polled until they do, with a budget
//
// Run:  node tests/gate-ledger.mjs --pages hospital-bill-check.html \
//         --phone-frame /downloads/shots/x-390.png --desktop-frame /downloads/shots/x-1280.png \
//         --touch-loop "..." --touch-frame /downloads/shots/x-pixel.png
//       node tests/gate-ledger.mjs --post-push --pages hospital-bill-check.html
//
// Why it is split. The first version of this ledger listed the served-byte read-back as a pre-push gate and built
// its suite gate on the full run-all, which includes a suite that reads the live site. Both of those can only pass
// after a push, so the ledger refused every push that changed a served byte. A gate that can never open is not a
// safety gate; it is a gate that teaches the operator to route around it, and that is what happened. The pre-push
// half now holds only what the build and the repository can establish, and the post-push half is the read-back with
// the action it demands.
//
// Three verdicts, and only two allow a push: pass with its evidence, not-applicable with a reason, and unrun, which
// is not a verdict at all but the absence of one.

import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { keyedTree as sharedKeyedTree } from './tree-key.mjs';
import { DECLARED_GATES, manifestMessage } from './gate-manifest.mjs';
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
// A list flag takes every value up to the next --flag, and each value may itself be comma-separated. The old
// version read only the first value, so `--pages a b c` named one page and called the other two unexpected, which
// made this gate impossible to satisfy by an invocation that looked correct.
const list = (name) => {
  const out = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] !== `--${name}`) continue;
    for (let j = i + 1; j < args.length && !args[j].startsWith('--'); j += 1) {
      for (const v of String(args[j]).split(',')) if (v.trim()) out.push(v.trim());
    }
  }
  return [...new Set(out)];
};
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// ---------------------------------------------------------------- post-push

if (args.includes('--post-push')) {
  const pages = list('pages');
  const budget = Number(flag('budget', 150)) || 150;
  if (!pages.length) { console.log('P1 unrun          no --pages given, so nothing was read back'); process.exit(1); }
  const pending = new Map(pages.map((p) => [p, sha256(readFileSync(join(root, p)))]));
  const t0 = Date.now();
  let window = null;
  for (let attempt = 1; ; attempt += 1) {
    for (const [page, want] of [...pending]) {
      let body = null;
      try {
        const url = `https://aeiouvcode.github.io/micro-tools/${page}?cb=${Date.now()}-${attempt}`;
        const r = await fetch(url, { cache: 'no-store' });
        body = Buffer.from(await r.arrayBuffer());
      } catch { /* a fetch that fails is not a match */ }
      if (body && sha256(body) === want) { pending.delete(page); window = Math.round((Date.now() - t0) / 1000); }
    }
    const secs = Math.round((Date.now() - t0) / 1000);
    console.log(`  t+${secs}s  ${pending.size} of ${pages.length} still to match${pending.size ? ': ' + [...pending.keys()].join(', ') : ''}`);
    if (!pending.size) break;
    if (secs > budget) break;
    await new Promise((r) => setTimeout(r, 6000));
  }
  if (pending.size) {
    console.log(`\nP1 FAIL           the served bytes do not match the build after ${budget}s: ${[...pending.keys()].join(', ')}`);
    console.log('INCIDENT: this is not a decision to make, it is an action to take. Revert the push and say so in the');
    console.log('next report: git revert --no-edit HEAD && git push origin HEAD:main, then re-run this gate on the revert.');
    process.exit(1);
  }
  console.log(`\nP1 pass           every page matched its built sha256 at t+${window}s (the CDN settles in 24-43s by measurement)`);
  process.exit(0);
}

// ---------------------------------------------------------------- the ledger's own test

if (args.includes('--selftest')) {
  const judge = (rows) => rows.filter((g) => !['pass', 'not-applicable'].includes(g.verdict)).length;
  const cases = [
    ['every gate passed', [{ verdict: 'pass' }, { verdict: 'pass' }], 0],
    ['one gate unrun', [{ verdict: 'pass' }, { verdict: 'unrun' }], 1],
    ['one gate failed', [{ verdict: 'fail' }, { verdict: 'pass' }], 1],
    ['a stale gate is not a pass', [{ verdict: 'stale' }, { verdict: 'pass' }], 1],
    ['a stale frame alone reads stale, not fail', [{ verdict: frameVerdict([{ kind: 'stale' }]) === 'stale' ? 'pass' : 'fail' }], 0],
    ['an unusable frame is fail even when it is also stale', [{ verdict: frameVerdict([{ kind: 'stale' }, { kind: 'defect' }]) === 'fail' ? 'pass' : 'fail' }], 0],
    ['a missing frame is fail, never stale', [{ verdict: frameVerdict([{ kind: 'defect' }]) === 'fail' ? 'pass' : 'fail' }], 0],
    ['no issues is a pass', [{ verdict: frameVerdict([]) === 'pass' ? 'pass' : 'fail' }], 0],
    ['a gate absent from the list is not a pass', [{ verdict: 'pass' }, {}], 1],
    ['not-applicable with a reason is allowed', [{ verdict: 'not-applicable' }], 0],
    // The bug this file was rebuilt for: a gate that cannot pass before a push must not be in the pre-push list.
    ['a post-push gate in the pre-push list refuses', [{ verdict: 'pass' }, { verdict: 'after-push' }], 1],
  ];
  // The resumable G7's two halves, asserted without a run. A mismatched state must be discarded AND the number
  // discarded must reach the evidence line: "no verdict" and "a verdict computed from zero slices" both look like
  // not-green, and only one of them is the guard working.
  const mismatched = loadRunnerState({ key: 'othertree|origin/main', rows: [{ index: 1 }, { index: 2 }, { index: 3 }] }, 'thistree|origin/main');
  cases.push(['a state from another tree is discarded', [{ verdict: mismatched.discarded === 3 && mismatched.state.rows.length === 0 ? 'pass' : 'fail' }], 0]);
  cases.push(['a state with no rows key is discarded, not trusted', [{ verdict: loadRunnerState({}, 'k').state.rows.length === 0 ? 'pass' : 'fail' }], 0]);
  // THE FORMAT CHANGE IS REFUSED BY NAME. A slice-shaped state cannot say which suites it covered, so resuming it as rows
  // would invent evidence; the refusal has to be a sentence, and it has to leave nothing behind to be mis-read.
  const oldFormat = loadRunnerState({ key: 'k', slices: [{ from: 1, ran: 4 }, { from: 5, ran: 4 }] }, 'k');
  cases.push(['a slice-shaped state is refused by name, not mis-read as rows',
    [{ verdict: oldFormat.state.rows.length === 0 && /old slice format \(2 slice\(s\)\)/.test(oldFormat.refusedFormat || '') ? 'pass' : 'fail' }], 0]);
  const line = runnerProgress({ passed: 0, ran: 0, total: 141, fromCall: 0, fromFile: 0, statePath: '/tmp/x.json', discarded: 29, tree: 'db1669d6ffff', base: 'origin/main' });
  cases.push(['the evidence line names the discarded count', [{ verdict: /, 29 discarded as measured on another tree/.test(line) && /0 of 141 suites measured as rows/.test(line) ? 'pass' : 'fail' }], 0]);
  cases.push(['the evidence line omits the count when nothing was discarded', [{ verdict: !/discarded/.test(runnerProgress({ passed: 5, ran: 5, total: 141, fromCall: 1, fromFile: 0, statePath: '/tmp/x.json', discarded: 0, tree: 'db1669d6ffff', base: 'origin/main' })) ? 'pass' : 'fail' }], 0]);
  // PROVENANCE. Each case is the guard the cache failure needed: a cached result must not be acceptable at all, and a
  // slice that says it measured but finished too fast for its own history must not be believed either.
  cases.push(['a slice whose record says cached is refused', [{ verdict: sliceProvenance({ provenance: 'cached', cached: 10, ran: 10, durationMs: 90000 }, []).ok ? 'fail' : 'pass' }], 0]);
  cases.push(['a slice with a mix of cached and measured is refused', [{ verdict: sliceProvenance({ provenance: 'mixed', cached: 3, ran: 10, durationMs: 90000 }, []).ok ? 'fail' : 'pass' }], 0]);
  cases.push(['a slice with no record at all is refused', [{ verdict: sliceProvenance(null, []).ok ? 'fail' : 'pass' }], 0]);
  cases.push(['a fully measured slice is accepted', [{ verdict: sliceProvenance({ provenance: 'measured', cached: 0, ran: 10, durationMs: 90000 }, [88000, 91000, 90000]).ok ? 'pass' : 'fail' }], 0]);
  cases.push(['a measured slice faster than its own history is refused', [{ verdict: sliceProvenance({ provenance: 'measured', cached: 0, ran: 10, durationMs: 2000 }, [88000, 91000, 90000]).ok ? 'fail' : 'pass' }], 0]);
  cases.push(['the floor needs three measured slices before it can refuse', [{ verdict: durationFloor([90000, 91000]) === 0 && durationFloor([90000, 91000, 92000]) > 0 ? 'pass' : 'fail' }], 0]);
  // A unit whose own history spans more than four times cannot be floored: a warm internal cache looks exactly like a
  // served cache in wall time, and refusing on that refuses real work. The floor may miss; it must never slander.
  cases.push(['a unit whose history spans more than four times has no floor', [{ verdict: durationFloor([2400, 90, 649]) === 0 && durationFloor([2400, 2400, 2400]) > 0 ? 'pass' : 'fail' }], 0]);
  // THE THREE KEY STATES. A dirty start is allowed because the key can describe it honestly; a tree that changes mid-run
  // is the state that corrupts a measurement, and it is only visible with a key taken at both ends.
  cases.push(['a stable key is accepted', [{ verdict: keyVerdict('abc12345', 'abc12345').ok ? 'pass' : 'fail' }], 0]);
  cases.push(['a key that changed mid-run is rejected', [{ verdict: keyVerdict('abc12345', 'def67890').ok ? 'fail' : 'pass' }], 0]);
  cases.push(['an unkeyable tree is rejected', [{ verdict: keyVerdict('', 'abc12345').ok ? 'fail' : 'pass' }], 0]);
  cases.push(['a state carrying a cached row discards that row', [{ verdict: (() => { const r = loadRunnerState({ key: 'k', rows: [{ index: 1, provenance: 'measured' }, { index: 11, provenance: 'cached' }] }, 'k'); return r.state.rows.length === 1 && r.discarded === 1 ? 'pass' : 'fail'; })() }], 0]);
  cases.push(['a state written before provenance existed is discarded, not trusted', [{ verdict: loadRunnerState({ key: 'k', rows: [{ index: 1 }] }, 'k').state.rows.length === 0 ? 'pass' : 'fail' }], 0]);
  let bad = 0;
  for (const [name, rows, want] of cases) {
    const got = judge(rows);
    if (got !== want) { bad += 1; console.log(`FAIL selftest: ${name}: refused ${got}, expected ${want}`); }
    else console.log(`ok   selftest: ${name}`);
  }
  console.log(bad ? `\ngate-ledger: ${bad} selftest case(s) failed` : '\ngate-ledger: the refusal rule refuses what it must and allows what it must');
  process.exit(bad ? 1 : 0);
}

// ---------------------------------------------------------------- pre-push

const pages = list('pages');
const phoneFrames = list('phone-frame');
const desktopFrames = list('desktop-frame');
const touchLoop = flag('touch-loop');
const touchFrame = list('touch-frame');
const base = flag('base', 'origin/main');

const gates = [];
// Each gate prints the moment it is decided, so a run cut off by a call ceiling still reports every gate it reached
// and the ones it did not reach are visibly absent from a list that was named at the start - a partial verdict rather
// than silence. The console degrades the same way the state does.
const record = (id, name, verdict, evidence) => {
  gates.push({ id, name, verdict, evidence });
  console.log(`${id} ${verdict.padEnd(14)} ${name}\n      ${evidence}`);
};
console.log(`gates pending at start: G1 G2 G3 G4 G5 G6 G7 G8 - each prints as it is decided, so a gate missing from the output was not reached`);

const enforceManifest = () => {
  const verdict = manifestMessage(DECLARED_GATES, gates.map((g) => g.id));
  if (verdict) {
    console.error(`gate-ledger: ${verdict}`);
    process.exitCode = 1;
  }
  return verdict;
};

// THE CALL SITE, TESTED IN ABOUT A SECOND. A manifest that is never reached, or whose result is printed but not
// consumed, proves nothing - and it is worse than no manifest, because it adds reassurance on top of the same silence.
// Proving it with a full gate run costs 100 seconds and a build, so it would be run rarely; instead this flag stubs the
// gates and goes through the real record(), the real gates array, the real enforceManifest() and the real exit status.
// --manifest-selftest spawns the three cases as child processes so each one's exit code is the process's own, not a
// value this script printed about itself.
const callSiteCheck = () => {
  const cases = [['full', 0, null], ['missing', 1, /NO LINE FOR G4/], ['extra', 1, /undeclared gate\(s\) G9/]];
  let bad = 0;
  for (const [name, wantExit, wantErr] of cases) {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--manifest-stub', name], { encoding: 'utf8' });
    const gotExit = r.status === 0 ? 0 : 1;
    const err = (r.stderr || '').trim();
    const ok = gotExit === wantExit && (wantErr ? wantErr.test(err) : err === '');
    if (!ok) bad += 1;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  call site, stub ${name}: exit ${r.status}, stderr ${err ? JSON.stringify(err.slice(0, 140)) : '(none)'}`);
  }
  return { bad, total: cases.length };
};

if (args.includes('--manifest-selftest')) {
  const { bad, total } = callSiteCheck();
  console.log(`call-site check: ${total - bad} of ${total} cases passed`);
  process.exit(bad ? 1 : 0);
}
if (args.includes('--manifest-stub')) {
  const which = flag('manifest-stub');
  const ids = DECLARED_GATES.filter((id) => !(which === 'missing' && id === 'G4'));
  for (const id of ids) record(id, 'stub gate for the call-site check', 'pass', 'stubbed, no build and no browser');
  if (which === 'extra') record('G9', 'stub gate for the call-site check', 'pass', 'stubbed, no build and no browser');
  console.log(`gates decided: ${gates.map((g) => g.id).join(' ')}`);
  enforceManifest();
  process.exit(process.exitCode || 0);
}

// THE PRECONDITION: the verdict machinery checks itself before the gates run, on every run including every part of a
// re-key. This is not a suite, so the suite count does not move; it is the runner refusing to produce a verdict through
// machinery it has not just proven. A guard that lives in a prompt runs when someone reads the prompt.
{
  const { bad, total } = callSiteCheck();
  if (bad) {
    console.error(`gate-ledger: REFUSING TO RUN - the verdict machinery failed its own call-site check (${total - bad} of ${total}). A ledger produced through machinery that cannot be trusted to report a missing gate is not a verdict.`);
    process.exit(1);
  }
  console.log(`manifest call-site check: ${total} of ${total} cases passed before any gate ran`);
}

// THE EXCLUSION'S PREMISE, ASSERTED. tests/tree-key.mjs leaves ledger-runs/ and root-level *.md out of the tree key,
// because a key that moved when a note or a doc changed is a key nobody could use and the cost of not excluding docs was
// measured tonight - a one-paragraph DELIVERY.md edit forced a full 163-row re-key. That is only safe while no suite
// READS an excluded file. A mention is not a read, so this errs toward refusing: if any suite names an excluded file, the
// run stops and asks for a decision rather than assuming the mention is harmless.
{
  const docs = readdirSync(root).filter((f) => /^[^/]+\.md$/.test(f));
  // A MENTION IS NOT A READ. The first version of this guard refused on any occurrence of a doc's name, and it refused
  // immediately: half the suites cite PRE-REGISTRATION.md in a comment, which is exactly what a suite should do and
  // exactly what does not make the file an input. So the guard looks for the file being OPENED - a readFileSync,
  // readFile, existsSync, import or require naming it, on a line that is not a comment - and prints the citation count
  // beside the verdict so a reader can see the difference between "named" and "read".
  const reads = [];
  const cited = [];
  for (const f of readdirSync(here)) {
    if (!f.endsWith('.mjs') || f === 'tree-key.mjs') continue;
    const lines = readFileSync(join(here, f), 'utf8').split('\n');
    for (const line of lines) {
      const code = line.split('//')[0];
      const isComment = line.trim().startsWith('//') || line.trim().startsWith('*');
      for (const d of docs) {
        if (!line.includes(d)) continue;
        if (!isComment && /readFileSync|readFile|existsSync|import |require\(/.test(code)) reads.push(`${f} reads ${d}`);
        else cited.push(`${f} cites ${d}`);
      }
    }
  }
  if (reads.length) {
    console.error(`gate-ledger: REFUSING TO RUN - the tree key excludes a file a suite READS, so the exclusion is a lie: ${reads.slice(0, 4).join('; ')}`);
    process.exit(1);
  }
  console.log(`tree-key exclusion: ${docs.length} root doc(s) excluded, ${cited.length} citation(s) of them in comments and none read`);
}

// The two halves of the resumable G7, pulled out so each can be asserted without spending a run. A guard proved only
// by a completed run is a guard that costs five calls to test and is therefore tested rarely; these two are pure, so
// the selftest can check them in milliseconds. loadRunnerState answers "is this state about this tree"; runnerProgress
// answers "does the evidence line say so, with the numbers".
function loadRunnerState(raw, key) {
  // A STATE THAT RECORDS SLICES IS A DIFFERENT FORMAT, AND IT IS REFUSED BY NAME RATHER THAN MIS-READ. A slice carries
  // an aggregate of N suites and cannot say WHICH suites it covered, so reading one as rows would invent per-suite
  // evidence nobody measured. The refusal is a sentence with the count in it, not a silent reset.
  if (raw && typeof raw === 'object' && Array.isArray(raw.slices) && !Array.isArray(raw.rows)) {
    return {
      state: { key, rows: [] }, discarded: 0,
      refusedFormat: `a state written in the old slice format (${raw.slices.length} slice(s)); a slice records an aggregate and cannot say which suites it covered, so it cannot be resumed as rows`,
    };
  }
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.rows)) return { state: { key, rows: [] }, discarded: 0 };
  if (raw.key !== key) return { state: { key, rows: [] }, discarded: raw.rows.length };
  // A slice carries the provenance of the run that produced it, and this gate only accepts slices that were measured.
  // A state file written before provenance existed, or by a run that served suites from cache, is discarded slice by
  // slice rather than trusted wholesale - the same treatment a state measured on another tree gets, for the same
  // reason: a verdict must be computed only from measurements of the object being certified.
  const measuredRows = raw.rows.filter((r) => r && r.provenance === 'measured');
  return { state: { ...raw, rows: measuredRows }, discarded: raw.rows.length - measuredRows.length };
}
// The refusal, as a function of the record rather than of a printed phrase. A slice is accepted only when its record
// says every suite in it executed against this tree AND it did not finish faster than its own measured history could
// allow. The duration floor exists because a cache reading announces itself in wall time even when every printed line
// is unremarkable: 8 of 10 suites in 2.0 seconds was the tell, and timing cannot be read past.
function durationFloor(priorMs) {
  const real = (Array.isArray(priorMs) ? priorMs : []).filter((n) => Number.isFinite(n) && n > 0);
  if (real.length < 3) return 0;
  // A UNIT WHOSE OWN HISTORY SPANS MORE THAN FOUR TIMES CANNOT BE FLOORED. The floor exists to catch a result that came
  // from a cache, and wall time is the only place that shows - but a suite with an internal cache of its own (page
  // hashes: 2,400 ms cold, 59 ms warm) is indistinguishable from a served one by time alone. Refusing on that would
  // refuse real work, which is the failure mode the floor must not have: it is allowed to miss, never to slander.
  const min = Math.min(...real); const max = Math.max(...real);
  if (max > min * 4) return 0;
  const sorted = [...real].sort((a, b) => a - b);
  return Math.round(sorted[Math.floor(sorted.length / 2)] * 0.5);
}
function sliceProvenance(rec, priorMs) {
  if (!rec || typeof rec !== 'object') return { ok: false, why: 'the runner wrote no provenance record, so what this slice measured is unknown' };
  if (rec.provenance !== 'measured' || rec.cached) {
    return { ok: false, why: `${rec.cached || '?'} of ${rec.ran} suite(s) in this slice came from cache, so it certifies an earlier tree rather than this one` };
  }
  const floor = durationFloor(priorMs);
  if (floor && Number(rec.durationMs) < floor) {
    return { ok: false, why: `the slice finished in ${rec.durationMs} ms, under the ${floor} ms floor derived from its own measured history, so it did not run what it says it ran` };
  }
  return { ok: true, why: '' };
}
function keyVerdict(start, end) {
  if (!start) return { ok: false, state: 'unkeyable', why: 'no key could be computed for the working tree, so nothing names what ran' };
  if (start !== end) return { ok: false, state: 'changed-mid-run', why: `the working tree changed during the pass: ${String(start).slice(0, 8)} at the start, ${String(end).slice(0, 8)} after the last slice, so the slices measured two different trees` };
  return { ok: true, state: 'keyed-and-stable', why: '' };
}
function runnerProgress(x) {
  return `${x.passed} of ${x.total} suites measured as rows; ${x.fromCall} run in this call, ${x.fromFile} resumed from ${x.statePath}`
    + (x.discarded ? `, ${x.discarded} discarded as measured on another tree` : '')
    + (x.refusedFormat ? `; REFUSED a state file: ${x.refusedFormat}` : '')
    + `; state keyed to tree ${x.tree.slice(0, 8)} and base ${x.base}`
    + (x.uncached ? '; UNCACHED pass, every suite executed' : '')
    + (x.cache ? `; suite cache: ${x.cache}` : '')
    + (x.declaredHeavy ? `; ${x.declaredHeavy}` : '')
    + (x.diffLine ? `; cached vs fresh: ${x.diffLine}` : '')
    + (x.calls && x.calls.length ? `; ${x.calls.length} call(s) in this run, ${x.calls.filter((c) => !c.recorded).length} recorded nothing${x.calls.filter((c) => !c.recorded).length ? ' (a zero-record call is its own event, not a retry that happened to work)' : ''}` : '')
    + (x.wholeRun ? `; whole run: ${x.wholeRun}` : '');
}

// G1: the push carries the pages it says it carries, and no others.
{
  let verdict = 'unrun';
  let evidence = 'no --pages given, so there is nothing to compare the push against';
  if (pages.length) {
    try {
      const changed = git('diff', '--name-only', `${base}..HEAD`).split('\n').filter(Boolean);
      // A served page is a root-level .html file. The templates under tests/ are .html too and are never served as
      // pages, so counting them made this gate report a template as an unexpected page change.
      const changedPages = changed.filter((f) => f.endsWith('.html') && !f.includes('/'));
      const unexpected = changedPages.filter((f) => !pages.includes(f));
      const missing = pages.filter((f) => !changedPages.includes(f));
      verdict = unexpected.length || missing.length ? 'fail' : 'pass';
      // Print the set, the base and the diff form, not just a count and a list of surprises. A gate that says "62
      // changed" and names only what it did not expect cannot be satisfied except by guessing at which of several
      // plausible diffs it means, and a gate satisfied by guessing is a ritual.
      const form = `git diff --name-only ${base}..HEAD, root-level .html only`;
      evidence = `${changedPages.length} page(s) changed (${form}), ${changed.length - changedPages.length} other file(s)`
        + (verdict === 'pass' ? `; the named set and the changed set are the same ${pages.length} page(s)` : '')
        + (unexpected.length ? `; CHANGED BUT NOT NAMED ${unexpected.join(', ')}` : '')
        + (missing.length ? `; NAMED BUT NOT CHANGED ${missing.join(', ')}` : '')
        + `; named ${pages.length}, changed ${changedPages.length}`;
    } catch (e) { verdict = 'fail'; evidence = String(e.message || e).slice(0, 120); }
  }
  record('G1', 'the diff carries the pages it names and no others', verdict, evidence);
}

// G2: every builder is current and deterministic.
{
  const builders = readdirSync(here).filter((f) => /^build.*\.mjs$/.test(f)).sort();
  const bad = [];
  for (const b of builders) {
    try { execFileSync('node', [join(here, b), '--check'], { cwd: root, stdio: 'pipe' }); } catch { bad.push(b); }
  }
  record('G2', 'every builder is current and deterministic', bad.length ? 'fail' : 'pass',
    `${builders.length} builder(s) checked with --check${bad.length ? `; FAILED ${bad.join(', ')}` : ''}`);
}

// G3, G4, G5: the three judgements, each requiring a claim and a frame that is newer than the page it claims to show.
const SUITE_STAMP = '/tmp/gate-ledger-suites.stamp';
// The tree the gates are being decided against, computed once by the one shared implementation.
const treeNow = sharedKeyedTree(root);
const newestPage = pages.length ? Math.max(...pages.map((p) => statSync(join(root, p)).mtimeMs)) : 0;
// A stale frame and a bad frame are different failures and must not share a verdict. A frame captured before the page
// changed says nothing about the page as it is now: the reader has to re-capture, not go hunting a defect. A frame
// that is missing or too small says the review never happened. Reporting both as FAIL lets a stale frame read as a
// page defect, and lets a real defect hide behind a frame nobody re-captured. So: STALE when age is the only problem,
// FAIL when the frame itself is unusable, and FAIL wins when both hold.
function frameVerdict(issues) {
  if (issues.some((i) => i.kind === 'defect')) return 'fail';
  if (issues.some((i) => i.kind === 'stale')) return 'stale';
  return 'pass';
}
const reviewGate = (id, name, frames, what) => {
  if (!frames.length) { record(id, name, 'unrun', `no --${what} given, so nothing was looked at`); return; }
  const stampT = existsSync(SUITE_STAMP) ? statSync(SUITE_STAMP).mtimeMs : 0;
  const issues = [];
  for (const f of frames) {
    if (!existsSync(f)) { issues.push({ kind: 'defect', text: `${f} does not exist` }); continue; }
    const age = statSync(f).mtimeMs - newestPage;
    if (newestPage && age < 0) issues.push({ kind: 'stale', text: `${f} was captured ${Math.round(-age / 1000)}s BEFORE the page it claims to show, so it shows an older page - re-capture it after the suite run; this is not a page defect` });
    // AND AFTER THE SUITE STAMP, which is the claim the evidence line now makes. Until this was checked, a frame older
    // than the run it was offered as evidence for passed - the ordering was printed and never verified, which is the
    // "a claim the check does not make" shape: the wording said "after the suite stamp" while the gate compared the
    // frame only against the newest page.
    if (stampT && statSync(f).mtimeMs < stampT) issues.push({ kind: 'stale', text: `${f} was captured ${Math.round((stampT - statSync(f).mtimeMs) / 1000)}s BEFORE the suite run finished, so it is a frame of an earlier run - re-capture after the run; this is not a page defect` });
    // AND THE TREE IT WAS CAPTURED AGAINST. Ordering answers "did I look after you finished"; identity answers "did I look
    // at what you tested". A frame captured two seconds after a suite on a tree that has since moved satisfies the first
    // and falsifies the second, so the capture writes its tree key beside the frame and this requires it to be equal.
    const keyPath = `${f}.key`;
    if (!existsSync(keyPath)) issues.push({ kind: 'defect', text: `${f} carries no tree key, so what it was captured against is unknown - re-capture with scripts/capture-frames.mjs` });
    else {
      const captured = readFileSync(keyPath, 'utf8').trim();
      if (captured !== treeNow) issues.push({ kind: 'stale', text: `${f} was captured against tree ${captured} and the suites ran against ${treeNow}, so it shows a different tree than the one tested - re-capture after the run` });
    }
    if (statSync(f).size < 4096) issues.push({ kind: 'defect', text: `${f} is ${statSync(f).size} bytes, too small to be a frame of a page` });
  }
  // THE FRAME'S OWN TIME, BESIDE THE STAMP IT IS BEING COMPARED AGAINST. The ordering claim used to be bounded by two
  // other numbers - the newest page and the suite stamp - so a reader could only INFER that the frames postdate the
  // suite. A stale frame presented as evidence of a fresh suite is exactly what this gate exists to prevent, and two
  // bounding timestamps cannot detect it; the frame's own capture time turns "captured after" into something checkable.
  const iso = (t) => (t ? new Date(t).toISOString().replace('T', ' ').slice(0, 19) + 'Z' : 'none');
  const detail = frames.map((f) => `${f} captured ${iso(existsSync(f) ? statSync(f).mtimeMs : 0)} against tree ${existsSync(`${f}.key`) ? readFileSync(`${f}.key`, 'utf8').trim() : 'none'}`).join(', ');
  record(id, name, frameVerdict(issues), issues.length ? issues.map((i) => i.text).join('; ')
    : `${frames.length} frame(s) newer than the newest page and after the suite stamp ${iso(stampT)}, suites on tree ${treeNow}: ${detail}`);
};
reviewGate('G3', 'phone design review', phoneFrames, 'phone-frame');
reviewGate('G4', 'desktop design review', desktopFrames, 'desktop-frame');
{
  // A dispatched tap can reach a control and still not click it: focus moves off the field typed into, the page
  // scrolls under the point between touchend and click, and the click lands elsewhere with no error. So a control
  // that shows no response may be unreachable by the harness rather than dead, and the claim says which controls
  // were verified by tap and which by scripted click.
  const limit = 'limit: a dispatched tap can reach a control and still not click it, so a control that shows no '
    + 'response may be unreachable by the harness rather than dead; say which controls were verified by tap and which '
    + 'by scripted click';
  if (!touchLoop || touchLoop === true) record('G5', 'real-touch core loop at Pixel portrait', 'unrun', `no --touch-loop claim given; ${limit}`);
  else if (!touchFrame.length) record('G5', 'real-touch core loop at Pixel portrait', 'fail', `claimed without a frame of that viewport; ${limit}`);
  else record('G5', 'real-touch core loop at Pixel portrait', 'pass', `${touchLoop}; ${touchFrame.join(', ')}; ${limit}`);
}

// G6: no secret material in the diff. The repository is public, so a token pasted into a page is a token published.
{
  const PATTERNS = [
    [/x-access-token:[A-Za-z0-9_-]{8,}/, 'a git access token'],
    [/gh[pousr]_[A-Za-z0-9]{20,}/, 'a GitHub token'],
    [/sk-[A-Za-z0-9]{20,}/, 'an API secret key'],
    [/AKIA[0-9A-Z]{16}/, 'an AWS access key id'],
    [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
    [/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, 'a JWT'],
  ];
  let verdict = 'pass';
  const hits = [];
  let scanned = 0;
  try {
    const changed = git('diff', '--name-only', `${base}..HEAD`).split('\n').filter(Boolean);
    for (const f of changed) {
      const full = join(root, f);
      if (!existsSync(full) || statSync(full).size > 2 * 1024 * 1024) continue;
      const text = readFileSync(full, 'utf8');
      scanned += 1;
      for (const [re, what] of PATTERNS) if (re.test(text)) hits.push(`${f}: ${what}`);
    }
  } catch (e) { verdict = 'fail'; hits.push(String(e.message || e).slice(0, 80)); }
  if (hits.length) verdict = 'fail';
  record('G6', 'no secret material in the diff', verdict, hits.length ? hits.join('; ') : `${scanned} changed file(s) scanned, none matched a credential pattern`);
}

// G7: every suite passes, in a run that executed. The run is --pre-push, which leaves out the one suite that reads
// the deployed site and prints what it left out, so this gate can actually open before a push.
{
  // A GATE THAT CANNOT COMPLETE INSIDE ITS CEILING REPORTS UNKNOWN, NEVER PASS - and never FAIL either, because a
  // timeout says nothing about the suites and a FAIL line invites a hunt for a defect that was never measured. The
  // rule came from a run where this gate was killed at the call ceiling and the only two outcomes it had were pass
  // and timeout, which reads as pass.
  //
  // Two ways to run it. --runner-slices N runs run-all.mjs in slices of N suites and aggregates the verdicts, which
  // is how a runner that cannot finish in one call still gets a verdict. Without it, one --pre-push run is made.
  let verdict = 'unrun';
  let evidence = 'the suite run did not complete';
  const sliceArg = args.includes('--runner-slices') ? Number(args[args.indexOf('--runner-slices') + 1]) : 0;
  const timedOut = (e) => Boolean(e && (e.signal === 'SIGTERM' || e.code === 'ETIMEDOUT' || e.killed));
  const judge = (out) => {
    const m = out.match(/(\d+) of (\d+) suites passed/);
    const failed = (out.match(/^FAIL /gm) || []).length;
    return { m, failed };
  };
  try {
    if (sliceArg > 0) {
      // RESUMABLE. A slice that finishes writes its counts to a state file, so a run killed at a call ceiling
      // resumes at the last completed slice instead of starting again - which is the only way a gate that needs
      // five calls can ever reach a verdict here. The file is keyed to the tree it measured (HEAD and the diff
      // base), so a resumed run can never append a slice measured on a different tree and then compute a verdict
      // across both, and the evidence line says how many slices came from the file and how many from this call, so
      // a slow PASS cannot later be mistaken for a fast one.
      const statePath = String(flag('runner-state', '/tmp/gate-ledger-runner.json'));
      // Keyed to the TREE, not HEAD. Committing moves HEAD, so a HEAD-keyed state invalidated itself the moment
      // progress was recorded in the same run - the slices measure content, not a commit. git write-tree returns
      // the content id of the index, which is the same before and after a commit that changes nothing, so the
      // sequence "slice to completion, then commit" costs nothing. The state lives in /tmp and is never in the tree,
      // so writing progress cannot invalidate progress.
      // THE KEY MUST DESCRIBE THE WORKING TREE, NOT THE INDEX. git write-tree writes the INDEX, so anything modified and
      // unstaged was invisible to the key while the suites ran against the disk - which is how a verdict came to name a
      // tree that did not contain a page's nav block. git stash create produces a commit of the working tree without
      // touching the index or the stash list, and its tree is the object that actually ran; on a clean tree it prints
      // nothing and the index tree is the same thing. Untracked files are not in it, which is stated rather than assumed:
      // a new file that no committed page references is not part of what the suites measure.
      // The slice size is part of the key. A state measured with slices of 10 and resumed with slices of 4 counted
      // some suites twice - the counts said 172 of 146 - because a slice records an aggregate, not per-suite rows,
      // so overlapping ranges cannot be de-duplicated after the fact. Changing the slice size therefore discards the
      // state and says so, which is the same treatment a different tree gets.
      // THE KEY IS THE FILES THE SUITES READ, NOT THE WHOLE TREE. A run record under ledger-runs/ is not an input to
      // any check, and keying on it destroyed eight suites of valid measurement when a findings file was committed
      // mid-run. The exclusion is DECLARED here, one line, rather than inferred - anything a suite reads stays in the
      // key - and the direction of that mistake is worth keeping in view: an over-broad key never produces a wrong
      // answer, it only destroys right ones, which is why it survives.
      // ONE IMPLEMENTATION, shared with the frame capture, so "the same tree" is one computation rather than two that
      // are supposed to agree. See tests/tree-key.mjs.
      // The digest of what the suites read is the tree this pass is keyed to, so the stability check below asks
      // whether the files that MATTER changed, not whether the repository did.
      const tree = sharedKeyedTree(root);
      // THE SLICE SIZE IS NOT IN THE KEY ANY MORE, because the state is rows keyed by suite rather than slices: any
      // subset resumes, so how many suites a call asks for is a scheduling choice and not part of what a row says.
      const key = `${tree}|${base}`;
      const total = Number((readFileSync(join(here, 'run-all.mjs'), 'utf8').match(/const EXPECTED_SUITES = (\d+);/) || [])[1] || 0);
      // AN UNCACHED FULL PASS IS AN INVARIANT, NOT AN ACCIDENT. A declared input the suite reads but does not name
      // makes the cache serve a stale pass with nothing to show for it - the one failure of this design that a digest
      // cannot catch. So --runner-uncached runs every suite for real against a throwaway cache and diffs the verdicts
      // against the cached ones: any suite whose verdict differs between cached and fresh has an incomplete declared
      // set, and that diff is the only thing that finds it. The last full pass before a ship is uncached.
      const uncached = true;
      const gatesOnly = args.includes('--gates-only');
      const suitesOnly = args.includes('--suites-only');
      const cachedPath = process.env.SUITE_CACHE || '/tmp/gate-ledger-suite-cache.json';
      const uncachedPath = `/tmp/gate-ledger-uncached-${Date.now()}.json`;
      // THE LEDGER REFUSES A CACHED RESULT BY CONSTRUCTION, NOT BY READING A WORD. It used to accept whatever the
      // runner served, so a green here could certify a tree the suites had never been run against - "154 green at this
      // tip" was a reading of the cache. Two changes make that unrepresentable rather than merely unlikely. Every slice
      // now runs against a throwaway cache, so no suite can be served from a result measured on an earlier tree; and
      // the runner writes a record whose provenance is a FIELD, which this gate refuses unless every suite in the slice
      // was measured. --runner-uncached is kept as a no-op so an old command still means what it says.
      const runnerEnv = { ...process.env, SUITE_CACHE: uncachedPath };
      const fresh = args.includes('--runner-reset');
      // THE FLOOR IS PER SLICE, NOT PER RUN. A slice is a fixed range of the suite list, so its own past durations are
      // comparable and another slice's are not: the first attempt took the median of every earlier slice, which refused
      // a slice that really ran because it happened to hold ten fast suites after nine slow ones. History is therefore
      // keyed by slice, kept across trees (a duration is a property of the work, not of the tree), and the floor only
      // exists once that slice has three measured runs of its own.
      const historyPath = String(flag('runner-history', '/tmp/gate-ledger-slice-history.json'));
      let history = {};
      try { history = JSON.parse(readFileSync(historyPath, 'utf8')); } catch { history = {}; }
      // THE HISTORY IS KEYED BY WHAT THE CHUNK COVERED, not by where it started. Once a chunk can start at any suite and
      // run any number of them, "slice1:from31" no longer names a fixed unit, and a floor computed across two different
      // units is a number about nothing.
      const historyKey = (f, n) => `from${f}count${n}`;
      const loaded = loadRunnerState(!fresh && existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : null, key);
      const st = loaded.state;
      const discarded = loaded.discarded;
      const refusedFormat = loaded.refusedFormat;
      const done = new Set(st.rows.map((r) => r.index));
      let fromCall = 0; let fromFile = st.rows.length; let stopped = ''; let refusedSlice = '';
      // A BOUNDED CALL, so a pass can stop between slices instead of being killed inside one. A killed run never reaches
      // its end key, which is why the mid-run rejection could not be observed without it.
      const maxSlices = Number(args.includes('--runner-max-slices') ? args[args.indexOf('--runner-max-slices') + 1] : 0);
      // A CALL THAT RECORDS NOTHING IS A DIFFERENT DEFECT FROM A SLOW SLICE: a slow slice takes time, a silent call takes
      // time and produces no evidence, and folding the second into the first hides it behind a sizing argument.
      const callLog = [];
      // THE WORK IS THE SUITES THAT HAVE NO ROW, NOT THE SLICES AFTER THE LAST ONE. Chunks are built from the gaps, so a
      // state measured one suite per call resumes just as well when a later call asks for four.
      const chunks = [];
      if (total && !gatesOnly) {
        for (let i = 1; i <= total; i += 1) {
          if (done.has(i)) continue;
          const last = chunks[chunks.length - 1];
          if (last && i === last.from + last.count && last.count < sliceArg) last.count += 1;
          else chunks.push({ from: i, count: 1 });
        }
      }
      for (const chunk of chunks) {
        const from = chunk.from;
        if (maxSlices && fromCall >= maxSlices) { stopped = `stopped after ${fromCall} call(s) by --runner-max-slices ${maxSlices}`; break; }
        const callStarted = Date.now();
        const recordedBefore = st.rows.length;
        const recordPath = `/tmp/gate-ledger-record-${process.pid}-${from}.json`;
        const out = execFileSync('node', [join(here, 'run-all.mjs'), '--from', String(from), '--count', String(chunk.count)], { cwd: root, encoding: 'utf8', timeout: 600000, env: { ...runnerEnv, SUITE_RECORD: recordPath } });
        // LOGGED BEFORE THE SUMMARY IS JUDGED, so a call that produced no evidence is counted as such rather than vanishing.
        const callEntry = { from, ms: Date.now() - callStarted, recorded: 0 };
        callLog.push(callEntry);
        const { m, failed } = judge(out);
        if (!m) { stopped = `slice ${from} printed no summary line`; break; }
        let rec = null;
        try { rec = JSON.parse(readFileSync(recordPath, 'utf8')); } catch { rec = null; }
        const prov = sliceProvenance(rec, history[historyKey(from, chunk.count)] || []);
        if (!prov.ok) { refusedSlice = `slice ${from}: ${prov.why}`; break; }
        history[historyKey(from, chunk.count)] = [...(history[historyKey(from, chunk.count)] || []), Number(rec.durationMs)].slice(-10);
        try { writeFileSync(historyPath, JSON.stringify(history)); } catch { /* a history that cannot be written only weakens the floor */ }
        // The runner's own cache line is carried into the state, so a reader of the state can see how much of a
        // green run was measured now and how much was served from a suite whose inputs had not changed.
        const cacheLine = (out.match(/suite cache: (.*)/) || [])[1] || '';
        // ONE ROW PER SUITE, carrying the suite's own name, verdict, provenance and time - the row a later pass can
        // resume against on its own, and the column that makes a quietly slow suite visible as a number.
        const recorded = Array.isArray(rec.suites) ? rec.suites : [];
        for (let k = 0; k < recorded.length; k += 1) {
          const suite = recorded[k];
          st.rows.push({
            index: from + k,
            name: String(suite && suite.name || ''),
            ok: Boolean(suite && suite.ok),
            provenance: String(suite && suite.provenance || 'unknown'),
            ms: Number(suite && suite.ms || 0),
            at: new Date().toISOString(),
          });
        }
        st.lastCacheLine = cacheLine;
        writeFileSync(statePath, JSON.stringify(st, null, 1));
        callEntry.recorded = st.rows.length - recordedBefore;
        fromCall += 1;
      }
      // THE END KEY, because a dirty START is not the hazard - a tree that changes DURING the pass is: a file edited at
      // slice twenty makes the first half and the second half measure different trees, and a start-only check cannot see
      // it. Three states follow from the two keys, and the middle one is the one that matters.
      const keyAtEnd = sharedKeyedTree(root);
      const keyState = keyVerdict(tree, keyAtEnd);
      const ran = st.rows.length;
      const passed = st.rows.filter((r) => r.ok).length;
      const fails = st.rows.filter((r) => !r.ok).length;
      const complete = total > 0 && new Set(st.rows.map((r) => r.index)).size >= total;
      const cacheLine = st.lastCacheLine || '';
      // A suite leaning mostly on declared inputs is the one whose cache cannot be trusted, so the fraction is printed
      // rather than left to argue about.
      let declaredHeavy = '';
      try {
        const cacheFile = JSON.parse(readFileSync(uncached ? uncachedPath : cachedPath, 'utf8'));
        const heavy = Object.entries(cacheFile)
          .filter(([, v]) => v && v.files && v.declared >= 2 && v.declared * 2 >= Object.keys(v.files).length)
          .map(([k, v]) => `${k} ${v.declared}/${Object.keys(v.files).length}`);
        if (heavy.length) declaredHeavy = `${heavy.length} suite(s) lean on declared inputs: ${heavy.slice(0, 3).join(', ')}${heavy.length > 3 ? ', ...' : ''}`;
      } catch { declaredHeavy = 'no per-suite cache to read, so no declared-input fraction is known'; }
      let diffLine = '';
      if (uncached) {
        try {
          const a = JSON.parse(readFileSync(cachedPath, 'utf8'));
          const b = JSON.parse(readFileSync(uncachedPath, 'utf8'));
          const differ = Object.keys(b).filter((k) => a[k] && a[k].ok !== b[k].ok);
          diffLine = differ.length
            ? `${differ.length} suite(s) changed verdict between cached and fresh, so their declared set is incomplete: ${differ.slice(0, 4).join(', ')}`
            : 'cached and fresh verdicts agree on every suite that ran both ways';
        } catch { diffLine = 'no cached run to diff against, so this uncached pass stands alone'; }
      }
      // The cache line from run-all is per slice. A per-slice count cannot answer how many suites are cacheable, which
      // is the number the guard exists to report, so the whole-run counts come from the cache file itself.
      let wholeRun = '';
      try {
        const cacheFile = JSON.parse(readFileSync(uncached ? uncachedPath : cachedPath, 'utf8'));
        const names = Object.keys(cacheFile);
        const byConstruction = names.filter((n) => cacheFile[n] && cacheFile[n].cacheable === false).length;
        wholeRun = `${names.length - byConstruction} of ${names.length} suite(s) cacheable, ${byConstruction} uncached by construction`;
      } catch { wholeRun = 'no cache file, so the whole-run cacheable count is unknown'; }
      const progress = runnerProgress({ passed, ran, total, fromCall, fromFile, statePath, discarded, refusedFormat, tree, base, cache: cacheLine, declaredHeavy, diffLine, uncached, wholeRun, calls: callLog });
      if (suitesOnly) {
        console.log(`\nSUITES ONLY, gates not run: ${progress}`);
        // A refused slice is not a verdict that can wait for the gates: in this mode the gate that would report it is
        // never reached, so the refusal has to be the exit status or a partial run would read as an ordinary one.
        if (refusedSlice) { console.log(`REFUSED ${refusedSlice} - the ledger accepts only measurements of this tree`); process.exit(1); }
        if (!keyState.ok) { console.log(`KEY ${keyState.state.toUpperCase()}: ${keyState.why}`); process.exit(1); }
        process.exit(0);
      }
      // THE KEY OUTRANKS EVERYTHING ELSE: a pass that measured two different trees is not a partial verdict, it is a
      // rejected one, and it must say so even when the call was also cut short.
      if (!keyState.ok) { verdict = 'fail'; evidence = `${progress}; KEY ${keyState.state.toUpperCase()}: ${keyState.why}`; }
      else if (stopped) { verdict = 'unknown'; evidence = `slice run stopped early: ${stopped}; ${progress}`; }
      else if (refusedSlice) { verdict = 'fail'; evidence = `${progress}; REFUSED ${refusedSlice} - the ledger accepts only measurements of this tree`; }
      else if (fails) { verdict = 'fail'; evidence = `${progress}; ${fails} FAIL line(s)`; }
      else if (!complete) { verdict = 'unknown'; evidence = `${progress}; NOT COMPLETE, so nothing about the suites is established yet - run again to resume`; }
      else { verdict = 'pass'; evidence = `${progress}; no FAIL lines`; }
    } else {
      const ceiling = Number(args.includes('--runner-ceiling') ? args[args.indexOf('--runner-ceiling') + 1] : 900000);
      const out = execFileSync('node', [join(here, 'run-all.mjs'), '--pre-push'], { cwd: root, encoding: 'utf8', timeout: ceiling });
      const { m, failed } = judge(out);
      const skipped = (out.match(/pre-push: .* left out .*/) || [''])[0];
      if (!m) { verdict = 'fail'; evidence = 'the run printed no "N of N suites passed" line, so it did not finish'; }
      else if (Number(m[1]) !== Number(m[2]) || failed) { verdict = 'fail'; evidence = `${m[0]}, ${failed} FAIL line(s)`; }
      else { verdict = 'pass'; evidence = `${m[0]}, no FAIL lines; ${skipped}`; }
    }
  } catch (e) {
    if (timedOut(e)) { verdict = 'unknown'; evidence = `the runner did not finish inside its ceiling (${String(e.signal || e.code || 'killed')}); nothing about the suites is established`; }
    else {
      // THE CHILD'S OWN WORDS, NOT execFileSync's. This used to report e.message, which for a non-zero exit is the single
      // line "Command failed: node ... --from 163 --count 1" - a failure that carries no reason, which is a runner you
      // cannot debug and which forced a hand run to find out what the suite had said. The exit status and the last three
      // lines of the child's output are the minimum a failure has to carry.
      const tail = String((e.stdout || '') + (e.stderr || '')).trim().split('\n').filter(Boolean).slice(-3).join(' / ');
      verdict = 'fail';
      evidence = `exit ${e.status === undefined ? '?' : e.status}${tail ? ': ' + tail.slice(-260) : ' with no output'}`;
    }
  }
  record('G7', 'every suite passes, in a run that executed', verdict, evidence);
}

// G8: the phone gate on the pages that changed, measured on the rendered page at 390.
{
  let verdict = 'unrun';
  let evidence = 'no --pages given';
  if (pages.length) {
    const bad = [];
    for (const p of pages) {
      try {
        const out = execFileSync('node', [join(here, 'phone-first.mjs'), join(root, p)], { cwd: root, encoding: 'utf8' });
        if (!/\bok\b/.test(out)) bad.push(p);
      } catch { bad.push(`${p} (failed)`); }
    }
    verdict = bad.length ? 'fail' : 'pass';
    evidence = `${pages.length} page(s) measured at 390${bad.length ? `; FAILED ${bad.join(', ')}` : ', all ok'}`;
  }
  record('G8', 'the phone gate on each changed page', verdict, evidence);
}

let refused = 0;
for (const g of gates) if (!['pass', 'not-applicable'].includes(g.verdict)) refused += 1;
// EVERY DECLARED GATE MUST PRODUCE A LINE. See tests/gate-manifest.mjs for why. A function rather than an inline block
// because --manifest-selftest must reach THIS code, not a copy of it: a guard tested through its own duplicate is a
// guard whose wiring is still unproven.
enforceManifest();
console.log(`\ngates decided: ${gates.map((g) => g.id).join(' ')} of G1 G2 G3 G4 G5 G6 G7 G8`);
console.log('\nPOST-PUSH, owed after the push and not counted here: P1 served bytes match the build, polled to a budget.');
if (refused) {
  console.log(`\nLEDGER: REFUSING THE PUSH - ${refused} gate(s) not passed. A gate that was not run is not a verdict.`);
  process.exit(1);
}
// THE PASS LINE CARRIES THREE NUMBERS, because a claim that names no artifact is a claim a reader has to trust.
// The app tree is what the suites ran on; the gate hash is the machinery that decided, so a verdict can be traced to the
// code that produced it rather than to "the ledger, lately"; the frame tree is what the frames show. The last two must
// equal the first - G3 and G4 already enforce the frames, and the check below makes the printed line say so rather than
// leaving a reader to compare three hex strings by eye.
{
  const gateHash = createHash('sha256')
    .update(readFileSync(join(here, 'gate-ledger.mjs')))
    .update(readFileSync(join(here, 'gate-manifest.mjs')))
    .update(readFileSync(join(here, 'tree-key.mjs')))
    .digest('hex')
    .slice(0, 8);
  // THE EVIDENCE IS NOT COVERED BY THE KEY IT CERTIFIES. ledger-runs/ is excluded from the tree key - right, because a
  // key that moved every time a note changed would be a key nobody could use - but that means the ledger can be edited
  // while the gate at a given tree still passes. So the ledger gets its own hash beside the tree's: one number for the
  // artifact and one for the account of it, and a reader can see whether either moved. Recorded as a gap on 18 December
  // in ledger-runs/DECISION-2026-12-18-letter-reference.md; this closes it.
  const ledgerHash = (() => {
    const dir = join(root, 'ledger-runs');
    if (!existsSync(dir)) return 'none';
    const files = [];
    const walk = (d) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const f = join(d, e.name);
        if (e.isDirectory()) walk(f); else files.push(f);
      }
    };
    walk(dir);
    files.sort();
    const h = createHash('sha256');
    for (const f of files) h.update(f.slice(root.length + 1)).update(readFileSync(f));
    return h.digest('hex').slice(0, 8);
  })();
  const frameKey = (f) => (f && existsSync(`${f}.key`) ? readFileSync(`${f}.key`, 'utf8').trim() : 'none');
  const frames = [...phoneFrames, ...desktopFrames, ...touchFrame].map(frameKey);
  const framesAgree = frames.length > 0 && frames.every((k) => k === treeNow);
  console.log(`\nLEDGER: ${gates.length} pre-push gate(s) passed. app tree ${treeNow}, gate hash ${gateHash}, ledger ${ledgerHash}, frames captured against tree ${frames.length ? [...new Set(frames)].join('/') : 'none'}${framesAgree ? ' (the frames agree with the app tree)' : ' - THE FRAMES DO NOT AGREE WITH THE APP TREE'}. The push may go, and P1 is owed the moment it lands.`);
  if (!framesAgree) process.exitCode = 1;
}
