// REPEATABILITY, WHICH REPLACES THE CACHE DIFF.
//
// The cache diff existed to catch a suite that declares fewer inputs than it reads: served from cache, it passes on a
// tree it was not run against. With the cache refused by the ledger, the same defect shows from the other side - an
// incomplete declared input set makes a suite NONDETERMINISTIC, so two passes of the same tree disagree. That is the
// stronger test, because it also catches order dependence and clock reads, which a cache diff never would.
//
// Usage: node scripts/repeatability.mjs [--from N] [--count M] [--repeat 2]
// Each pass uses its own throwaway suite cache, so nothing can be served from an earlier run.
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, dflt) => (process.argv.includes(name) ? Number(process.argv[process.argv.indexOf(name) + 1]) : dflt);
const from = arg('--from', 1);
const count = arg('--count', 8);
const repeat = arg('--repeat', 2);

const runs = [];
for (let i = 0; i < repeat; i += 1) {
  const dir = mkdtempSync(join(tmpdir(), 'repeat-'));
  const record = join(dir, 'record.json');
  const started = Date.now();
  let status = 0;
  try {
    execFileSync('node', [join(root, 'tests', 'run-all.mjs'), '--from', String(from), '--count', String(count)], {
      cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
      // PASS_INDEX, so a mutant does not have to create disagreement - the harness hands it over. A stateful mutant was
      // needed because a stateless one cannot disagree with itself, and a counter file inside the tree would be caught by
      // the tree key instead, proving the wrong path. This cannot dirty the tree and cannot leave a stale counter behind.
      env: { ...process.env, SUITE_CACHE: join(dir, 'cache.json'), SUITE_RECORD: record, PASS_INDEX: String(i + 1) },
    });
  } catch (e) { status = 1; }
  const rec = JSON.parse(readFileSync(record, 'utf8'));
  runs.push({ i: i + 1, status, rec, wall: Date.now() - started });
  console.log(`pass ${i + 1}: ${rec.ran} suite(s), ${rec.passed} passed, ${rec.failed} failed, provenance ${rec.provenance}, ${rec.durationMs} ms in the runner, ${status === 0 ? 'exit 0' : 'exit non-zero'}`);
}

const shape = (r) => JSON.stringify(r.rec.suites.map((s) => ({ name: s.name, ok: s.ok, provenance: s.provenance })));
const first = shape(runs[0]);
const disagreements = runs.slice(1).filter((r) => shape(r) !== first);
if (disagreements.length) {
  const a = runs[0].rec.suites;
  const b = disagreements[0].rec.suites;
  const differ = a.filter((s, idx) => !b[idx] || s.name !== b[idx].name || s.ok !== b[idx].ok).map((s) => s.name);
  console.log(`\nrepeatability: NOT REPEATABLE - ${differ.length} suite(s) disagree between passes: ${differ.slice(0, 6).join(', ')}`);
  console.log('A disagreement here is a finding about the SUITE, not about the change: it reads something it does not declare, or it depends on order or on the clock.');
  process.exit(1);
}
const walls = runs.map((r) => r.rec.durationMs);
const spread = Math.round(((Math.max(...walls) - Math.min(...walls)) / Math.max(...walls)) * 1000) / 10;
console.log(`\nrepeatability: ${runs[0].rec.ran} of ${runs[0].rec.ran} suite(s) agree on verdict and provenance across ${repeat} fresh passes; runner times ${walls.join(', ')} ms, spread ${spread}%`);
