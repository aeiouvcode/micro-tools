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

import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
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
    ['a gate absent from the list is not a pass', [{ verdict: 'pass' }, {}], 1],
    ['not-applicable with a reason is allowed', [{ verdict: 'not-applicable' }], 0],
    // The bug this file was rebuilt for: a gate that cannot pass before a push must not be in the pre-push list.
    ['a post-push gate in the pre-push list refuses', [{ verdict: 'pass' }, { verdict: 'after-push' }], 1],
  ];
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
const record = (id, name, verdict, evidence) => gates.push({ id, name, verdict, evidence });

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
      evidence = `${changedPages.length} page(s) changed since ${base}, ${changed.length - changedPages.length} other file(s)`
        + (unexpected.length ? `; UNEXPECTED ${unexpected.join(', ')}` : '')
        + (missing.length ? `; NAMED BUT UNCHANGED ${missing.join(', ')}` : '');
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
const newestPage = pages.length ? Math.max(...pages.map((p) => statSync(join(root, p)).mtimeMs)) : 0;
const reviewGate = (id, name, frames, what) => {
  if (!frames.length) { record(id, name, 'unrun', `no --${what} given, so nothing was looked at`); return; }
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
  let verdict = 'unrun';
  let evidence = 'the suite run did not complete';
  try {
    const out = execFileSync('node', [join(here, 'run-all.mjs'), '--pre-push'], { cwd: root, encoding: 'utf8', timeout: 900000 });
    const m = out.match(/(\d+) of (\d+) suites passed/);
    const failed = (out.match(/^FAIL /gm) || []).length;
    const skipped = (out.match(/pre-push: .* left out .*/) || [''])[0];
    if (!m) { verdict = 'fail'; evidence = 'the run printed no "N of N suites passed" line, so it did not finish'; }
    else if (Number(m[1]) !== Number(m[2]) || failed) { verdict = 'fail'; evidence = `${m[0]}, ${failed} FAIL line(s)`; }
    else { verdict = 'pass'; evidence = `${m[0]}, no FAIL lines; ${skipped}`; }
  } catch (e) { verdict = 'fail'; evidence = String((e.stdout || '') + (e.message || e)).slice(-200); }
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
for (const g of gates) {
  if (!['pass', 'not-applicable'].includes(g.verdict)) refused += 1;
  console.log(`${g.id} ${g.verdict.padEnd(14)} ${g.name}\n      ${g.evidence}`);
}
console.log('\nPOST-PUSH, owed after the push and not counted here: P1 served bytes match the build, polled to a budget.');
if (refused) {
  console.log(`\nLEDGER: REFUSING THE PUSH - ${refused} gate(s) not passed. A gate that was not run is not a verdict.`);
  process.exit(1);
}
console.log(`\nLEDGER: ${gates.length} pre-push gate(s) passed. The push may go, and P1 is owed the moment it lands.`);
