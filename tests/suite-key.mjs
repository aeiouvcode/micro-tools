// A suite's cache key, from its own inputs.
//
// The ledger's runner state used to be keyed to the whole tree, so rebuilding one page invalidated all 146 suites and
// a green ledger always described an older object. The key is too coarse, not the run too slow. Here each suite is
// keyed on the hash of its own file plus the files it actually touched on its last run, so a rebuild invalidates the
// suites that read the changed file and nothing else, and a pass names the inputs it covers.
//
// The touched set is observed, not assumed: tests/touch-hook.cjs records every path a suite (and any node child it
// spawns) reads, and the set is stored beside the state. Files a browser loads are not read by node, so the suite's
// own source literals naming an existing page or module are added as declared inputs - that is the one part of the
// set that comes from the suite's text rather than from a read, and each entry says how many of its inputs were
// declared rather than observed.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, statSync, unlinkSync } from 'node:fs';
import { join, dirname, relative, isAbsolute, resolve } from 'node:path';

// Hashing every input of every suite on every pass made the pass slow for a reason that had nothing to do with the
// tests: 147 suites over their whole input sets, index-cards.mjs alone hashing 63 files. The bytes only need reading
// when they may have changed, so a per-file hash is remembered against the file's size and mtime. Size and mtime are
// a HINT, never the key: a file whose mtime moved but whose bytes did not still hashes to the same value and its
// suites still hit the cache, and a file whose size and mtime match but whose bytes differ cannot happen without
// something writing in place and restoring the times, which is not what a build does.
const HASH_CACHE = process.env.SUITE_HASH_CACHE || '/tmp/gate-ledger-hash-cache.json';
let hashCache = {};
let hashCacheDirty = false;
try { hashCache = JSON.parse(readFileSync(HASH_CACHE, 'utf8')); } catch { hashCache = {}; }
let rehashed = 0;
let reused = 0;
export const hashFile = (p) => {
  try {
    const st = statSync(p);
    if (!st.isFile()) return 'not-a-file';
    const known = hashCache[p];
    if (known && known.size === st.size && known.mtimeMs === st.mtimeMs) { reused += 1; return known.hash; }
    const hash = createHash('sha256').update(readFileSync(p)).digest('hex').slice(0, 16);
    hashCache[p] = { size: st.size, mtimeMs: st.mtimeMs, hash };
    hashCacheDirty = true;
    rehashed += 1;
    return hash;
  } catch { return 'missing'; }
};
export const saveHashCache = () => {
  if (!hashCacheDirty) return { saved: false, reused, rehashed };
  try { writeFileSync(HASH_CACHE, JSON.stringify(hashCache)); } catch { return { saved: false, reused, rehashed }; }
  return { saved: true, reused, rehashed };
};
export const hashStats = () => ({ reused, rehashed });

const under = (root, p) => {
  const r = relative(root, p);
  return r && !r.startsWith('..') && !isAbsolute(r) ? r : null;
};

// Paths the suite names in its own source that exist in the repo. A browser loads a page without node reading it,
// so without this a page rebuild would not invalidate the suite that drives it.
export function declaredInputs(root, suitePath) {
  let src = '';
  try { src = readFileSync(suitePath, 'utf8'); } catch { return []; }
  const out = new Set();
  const re = /['"`]([^'"`\s]+\.(?:html|mjs|cjs|json|css))['"`]/g;
  for (const m of src.matchAll(re)) {
    // A literal is written relative to whichever base the author had in mind - the suite's own directory or the
    // repo root - so both are tried. Resolving only one base silently drops the page a suite drives, which would
    // put the whole tree back in the key by another name.
    for (const abs of isAbsolute(m[1]) ? [m[1]] : [resolve(dirname(suitePath), m[1]), resolve(root, m[1])]) {
      const rel = under(root, abs);
      if (rel && existsSync(abs)) out.add(rel);
    }
  }
  return [...out];
}

export function touchedFromLog(root, logPath, suiteRel) {
  const out = new Set([suiteRel]);
  if (!logPath || !existsSync(logPath)) return { files: [...out], observed: 0 };
  let observed = 0;
  for (const line of readFileSync(logPath, 'utf8').split('\n')) {
    const p = line.trim();
    if (!p || p === logPath) continue;
    const abs = isAbsolute(p) ? p : resolve(p);
    if (/node_modules|[\\/]\.git[\\/]|^\/tmp\/|^\/proc\//.test(abs)) continue;
    const rel = under(root, abs);
    if (rel && existsSync(abs) && statSync(abs).isFile()) { if (!out.has(rel)) observed += 1; out.add(rel); }
  }
  return { files: [...out].sort(), observed };
}

export function keyFor(root, suiteRel, files) {
  const rels = Array.isArray(files) ? files : Object.keys(files);
  const now = {};
  const changed = [];
  for (const rel of rels) {
    const h = hashFile(join(root, rel));
    now[rel] = h;
    if (!Array.isArray(files) && files[rel] !== undefined && files[rel] !== h) changed.push(rel);
  }
  const key = createHash('sha256')
    .update(JSON.stringify({ suite: suiteRel, files: now, node: process.version }))
    .digest('hex').slice(0, 16);
  return { key, files: now, changed };
}

// Which of a suite's inputs differ between two runs, by name, so an invalidation can say why rather than "inputs differ".
export function diffFiles(before, after) {
  const out = [];
  for (const rel of Object.keys(after)) if (before[rel] !== after[rel]) out.push(rel);
  for (const rel of Object.keys(before)) if (!(rel in after)) out.push(`${rel} (no longer read)`);
  return out;
}

export const dropLog = (p) => { try { unlinkSync(p); } catch { /* nothing to drop */ } };
