// CALL SITES THAT OUTLIVE THEIR TARGET.
//
// The dead helper is a function nobody calls; this is its mirror - a call to an element that is no longer in the
// document. No call-site grep finds it, because the call site is present and correct. deposit-maturity-check.html set
// .disabled and .textContent on two ids that had been removed from its markup, on every render, and nobody noticed
// until the copy control was restored and the next id down threw.
//
// Complete string literals only: byId('err-' + i) is a prefix, not a missing element, and counting it was the first
// version's false positive on nine pages.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = readdirSync(root).filter((f) => f.endsWith('.html'));
const PREFIXED = /byId\(\s*'[^']*'\s*\+/; // noted so a prefixed call is never silently treated as an orphan
const rows = [];
for (const f of files) {
  const src = readFileSync(join(root, f), 'utf8');
  const scripts = (src.match(/<script[\s\S]*?<\/script>/g) || []).join('\n');
  const ids = new Set([...(src.match(/id="([^"]+)"/g) || []).map((m) => m.slice(4, -1))]);
  const calls = new Set();
  for (const re of [/byId\(\s*'([^']+)'\s*\)/g, /byId\(\s*"([^"]+)"\s*\)/g, /getElementById\(\s*'([^']+)'\s*\)/g, /getElementById\(\s*"([^"]+)"\s*\)/g]) {
    for (const m of scripts.matchAll(re)) calls.add(m[1]);
  }
  const orphans = [...calls].filter((id) => !ids.has(id)).sort();
  if (orphans.length) rows.push({ page: f, orphans, calls: calls.size, prefixed: PREFIXED.test(scripts) });
}
console.log(`orphan-ids: ${files.length} page(s) scanned, ${rows.length} with a call to an id that is not in the document`);
for (const r of rows) console.log(`  ${r.page}: ${r.orphans.length} of ${r.calls} -> ${r.orphans.join(', ')}${r.prefixed ? ' (page also builds ids by concatenation)' : ''}`);
process.exit(rows.length ? 1 : 0);
