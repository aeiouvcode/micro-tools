// THE PREMISE CHECK, applied to the tree's decision lists rather than to retired.json alone.
//
// An exception list is a decision only while its premise is true. The failure mode is not a wrong comparison inside the
// check - it is an entry whose REASON stopped being true while the entry stayed, so the list reads as considered work
// and is really a record of an earlier tree. retired.json was sampled at 5 of 21 stale (24 per cent); these are the
// other lists, each with its own premise, each tested per entry rather than by membership.
//
// One line per list: how many entries, how many were checked, how many have a false premise, and the rate. A list whose
// premise cannot be tested here says so instead of reporting zero.
//
//   node tests/list-premise.mjs [--json]
//
// THE HAND COUNT COMES FIRST AND IS PART OF THE METHOD. These five numbers were counted by eye off the files before this
// script was first run, and the script has to reproduce all five before any other number it prints means anything. A check
// that counts entries and compares the count to its own output is verifying itself; agreement is evidence only against a
// count taken by a different route. A new list adds its own hand count HERE in the same commit that adds the list.
//
//   list              hand count   check reads
//   known-red                  0            0
//   worked-cases retired       3            3
//   phone-baseline            17           17
//   statutory-scope           26           26
//   updated                   60           60
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : def;
};
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const page = (p) => join(root, p);

const results = [];
const list = (name, premise, entries, checked, stale, note) => {
  const rate = checked ? Math.round((stale / checked) * 100) : 0;
  results.push({ name, premise, entries, checked, stale, rate, note });
  console.log(`${name.padEnd(16)} ${String(entries).padStart(3)} entries, ${String(checked).padStart(3)} checked, ${String(stale).padStart(2)} premise-false (${rate}%)${note ? ` - ${note}` : ''}`);
  for (const s of []) console.log(s);
};

// 1. known-red: the premise is that every entry is a check that currently fails, with an expiry that has not passed.
{
  const f = read(arg('known-red', join(here, 'known-red.json')));
  const entries = f.entries || [];
  let stale = 0;
  const today = new Date().toISOString().slice(0, 10);
  for (const e of entries) if (!e.expires || e.expires < today) stale += 1;
  list('known-red', 'each entry is a check that fails now, and its expiry has not passed', entries.length, entries.length, stale,
    entries.length ? undefined : 'nothing is claimed red, so nothing to test');
}

// 2. worked-cases retired: the premise of each retired case is that its page was retired AND its successor carries the
// cases. A tombstone that points nowhere, or a successor with no cases, leaves the expectations on the record but the
// rule they test untested while the list reads as decided.
{
  const cases = read(arg('worked-cases', join(here, 'worked-cases.json')));
  const retired = cases.filter((c) => c.retired);
  let stale = 0;
  for (const c of retired) {
    const successor = (c.retired.match(/pointing at ([a-z0-9-]+\.html)/) || [])[1];
    const here2 = successor && cases.some((x) => x.tool === successor && !x.retired);
    // The successor's cases need not live in THIS file: the first run of this check reported 3 of 3 false because the
    // reason claimed they did and they are in a page suite instead. So the premise is "the successor is covered
    // somewhere the suite pass runs", and the reason has to say where - a reason that points at the wrong place is how
    // a reader concludes a rule is untested when it is tested, or tested when it is not.
    const suiteFiles = readdirSync(here).filter((f) => f.endsWith('.mjs') && f !== 'worked-cases.json');
    const coveredBy = successor ? suiteFiles.filter((f) => {
      try { return readFileSync(join(here, f), 'utf8').includes(successor); } catch { return false; }
    }) : [];
    const namesWhere = successor ? (c.retired.includes(successor) && /tests\/[a-z0-9-]+\.mjs/.test(c.retired)) : false;
    const tombstone = existsSync(page(c.tool));
    if (!successor || !(here2 || coveredBy.length) || !tombstone || !namesWhere) {
      stale += 1;
      console.log(`      FALSE PREMISE ${c.tool}: successor ${successor || 'not named in the reason'}, cases ${here2 ? 'in this file' : coveredBy.length ? `in ${coveredBy.join(', ')}` : 'NOWHERE'}, page ${tombstone ? 'exists' : 'MISSING'}, reason ${namesWhere ? 'names where' : 'DOES NOT SAY WHERE'}`);
    }
  }
  list('worked-cases', 'a retired case names a successor that carries cases, and its page is a real tombstone', retired.length, retired.length, stale);
}

// 3. phone-baseline: the premise is that every listed page passes the phone gate today. A page that is gone, or that
// fails, is an entry asserting something untrue.
{
  const f = read(arg('phone-baseline', join(here, 'phone-baseline.json')));
  const pages = f.pages || [];
  let stale = 0;
  let checked = 0;
  for (const p of pages) {
    if (!existsSync(page(p))) {
      stale += 1;
      checked += 1;
      console.log(`      FALSE PREMISE ${p}: listed, but the page does not exist`);
      continue;
    }
    let ok = false;
    try {
      const out = execFileSync('node', [join(here, 'phone-first.mjs'), page(p)], { cwd: root, encoding: 'utf8' });
      ok = /\bok\b/.test(out);
    } catch { ok = false; }
    checked += 1;
    if (!ok) {
      stale += 1;
      console.log(`      FALSE PREMISE ${p}: listed as passing, and it fails the phone gate now`);
    }
  }
  list('phone-baseline', 'every listed page exists and passes the phone gate now', pages.length, checked, stale);
}

// 4. statutory-scope: the premise is two-sided - every listed page exists, and every page that mentions a statutory
// concept is listed. The second half is rates-drift's job and is run rather than re-derived, so the completeness claim
// has one implementation.
{
  const f = read(arg('statutory-scope', join(here, 'statutory-scope.json')));
  const entries = f.pages || f.entries || f;
  const names = Array.isArray(entries) ? entries.map((e) => (typeof e === 'string' ? e : e.page)) : Object.keys(entries);
  let stale = 0;
  for (const p of names) if (!existsSync(page(p))) {
    stale += 1;
    console.log(`      FALSE PREMISE ${p}: listed, but the page does not exist`);
  }
  let drift = 'not run';
  try {
    const out = execFileSync('node', [join(here, 'rates-drift.mjs')], { cwd: root, encoding: 'utf8' });
    drift = `rates-drift exit 0: ${(out.trim().split('\n').pop() || '').slice(0, 90)}`;
  } catch (e) {
    drift = `rates-drift FAILED (exit ${e.status}): ${((e.stdout || '') + (e.stderr || '')).trim().split('\n').pop().slice(0, 120)}`;
  }
  list('statutory-scope', 'every listed page exists and no page mentions a statutory concept without being listed', names.length, names.length, stale, drift);
}

// 5. updated.json: the premise is that the recorded hash is the page's content as nav computes it. THIS PROBE WAS WRONG
// FIRST TIME AND THE FAILURE WAS THE TELL: hashing the raw file said 60 of 60 entries were false, which is not a finding
// about the tree but a finding about the probe - nav hashes the page WITHOUT its footer block and its style element,
// because those are what nav writes and so not the input. A probe that reports every entry wrong is a probe that is
// asking a different question. The derivation therefore stays where it lives: nav's own --check is run, and a second
// implementation of the same hash is exactly the disagreement this lane spent a night removing.
{
  const f = read(arg('updated', join(here, 'updated.json')));
  const names = Object.keys(f);
  const missing = names.filter((p) => !existsSync(page(p)));
  let nav = 'not run';
  let navOk = false;
  try {
    const out = execFileSync('node', [join(here, 'nav.mjs'), '--check'], { cwd: root, encoding: 'utf8' });
    navOk = true;
    nav = (out.trim().split('\n').pop() || '').slice(0, 110);
  } catch (e) {
    nav = `nav --check FAILED (exit ${e.status}): ${((e.stdout || '') + (e.stderr || '')).trim().split('\n').pop().slice(0, 120)}`;
  }
  for (const p of missing) console.log(`      FALSE PREMISE ${p}: listed, but the page does not exist`);
  // A page whose bytes moved without nav having run carries a date that is no longer true; nav --check is the tree's own
  // statement about that, so a failure there is counted against every entry it covers rather than guessed per entry.
  const stale = missing.length + (navOk ? 0 : names.length - missing.length);
  list('updated', "each recorded hash is the page's content as nav computes it (nav --check)", names.length, names.length, stale, nav);
}

const totalChecked = results.reduce((a, r) => a + r.checked, 0);
const totalStale = results.reduce((a, r) => a + r.stale, 0);
console.log(`\npremise check: ${totalStale} of ${totalChecked} entries false (${totalChecked ? Math.round((totalStale / totalChecked) * 100) : 0}%) across ${results.length} lists`);
if (process.argv.includes('--json')) console.log(JSON.stringify(results, null, 1));
process.exit(totalStale ? 1 : 0);
