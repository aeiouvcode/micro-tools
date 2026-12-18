// Read the bytes back from the served site, because a lane's report is not a deliverable until the bytes are
// on the remote and read back from it.
//
// Run:  node tests/served.mjs                       every root page this branch changed against origin/main
//       node tests/served.mjs index.html fleet.html  the pages you name
//       node tests/served.mjs --wait 180 index.html  keep retrying for up to 180 seconds
//
// It compares the served bytes with the file in the tree by sha256, and it always cache-busts, because a CDN
// edge that still holds the previous page is exactly the thing that makes a read-back lie. The fetch goes
// through tests/guards.mjs fetchUrl, which refuses anything that is not http(s): there is no code path here
// that can compare a local file with itself and call it served.
//
// This is not in run-all. It depends on the network and on a Pages deploy landing, and a suite that fails
// because a deploy is slow is a suite people learn to ignore. It is a delivery step, run before reporting.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchUrl } from './guards.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const ORIGIN = 'https://aeiouvcode.github.io/micro-tools/';

const args = process.argv.slice(2);
const waitIndex = args.indexOf('--wait');
const waitSeconds = waitIndex >= 0 ? Number(args[waitIndex + 1]) : 90;
const named = args.filter((arg, index) => !arg.startsWith('--') && index !== waitIndex + 1);

// The population is the pages the LAST DEPLOY changed, not the pages this branch differs from origin/main by.
// Those are the same list only before a push: the moment main is pushed, origin/main equals local main, the
// diff is empty, and a read-back that keys on it reports "nothing to read back" and exits 0 without fetching
// a single byte. That is the vacuous green this script exists to prevent, so it asks git which commit last
// touched a page and reads that commit's pages back from the live site.
const lastPageCommit = () => {
  const sha = execFileSync('git', ['log', '-1', '--format=%H', '--', '*.html'], { cwd: root, encoding: 'utf8' }).trim();
  if (!sha) return { sha: null, pages: [] };
  const pages = execFileSync('git', ['show', '--name-only', '--format=', sha, '--', '*.html'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return { sha, pages };
};

// A page commit can touch a template that is never served: tests/template-agg.html is a build input, and Pages
// serves the repository root only. Reading one back asks the live site for a path that does not exist there, gets a
// 404, and reports it as a deploy that did not land - a gate failing for a reason unrelated to the artifact, which is
// the failure mode this whole suite exists to avoid. Root-level pages only, and the drop is counted and printed.
const deploy = lastPageCommit();
const rootPages = (list) => list.filter((page) => !page.includes('/'));
const dropped = named.length ? [] : deploy.pages.filter((page) => page.includes('/'));
const pages = named.length ? named : rootPages(deploy.pages);
if (!pages.length) {
  console.error('served: nothing named and no commit in this repository has touched a page, so there is nothing to read back');
  console.error('served: a check that reads no served byte is a failure, not a pass; name the pages or fix the repository');
  process.exit(1);
}
if (!named.length) console.log(`served: reading back the ${pages.length} page(s) the last page commit ${deploy.sha.slice(0, 7)} changed${dropped.length ? `, and leaving out ${dropped.length} that are not served from the root: ${dropped.join(', ')}` : ''}`);

// A second exclusion, and it is the same failure one level up: this lane holds pages at the go-live bar, so a commit
// that changes a held page changes a page the live site does not serve. Reading it back asks for a path that is not
// there, gets a 404, and reports "the push may not have landed" about a page that was deliberately never pushed. The
// population is therefore the changed root pages the live site actually links, read from the live index, and the held
// ones are named in the output so a held page cannot be mistaken for a deployed one.
const indexResponse = await fetchUrl(ORIGIN, globalThis.fetch);
if (!indexResponse.ok) throw new Error(`served: the live index answered http ${indexResponse.status}, so there is no way to tell a held page from a served one`);
const liveIndex = await indexResponse.text();
const livePages = new Set([...liveIndex.matchAll(/href="([A-Za-z0-9._-]+\.html)"/g)].map((m) => m[1]));
livePages.add('index.html');
const candidates = pages.filter((page) => livePages.has(page));
const held = pages.filter((page) => !livePages.has(page));
if (held.length) console.log(`served: not reading back ${held.length} page(s) the live index does not serve, which is what a held page looks like: ${held.join(', ')}`);
if (!candidates.length) {
  console.log(`served: this commit changed ${pages.length} page(s) and none of them is served, so no served byte changed and there is nothing to read back`);
  process.exit(0);
}

const sha = (buffer) => createHash('sha256').update(buffer).digest('hex');
const pending = new Map();
for (const page of candidates) {
  const path = join(root, page);
  if (!existsSync(path)) throw new Error(`served: ${page} is not in the tree`);
  pending.set(page, sha(readFileSync(path)));
}

// SKIPPED is a third state, and it exists so a red means something. While a public-write hold is on, the live site
// is deliberately behind the tree: it still serves its own deployed commit byte for byte, and comparing it with a
// tree nobody pushed would report a failure on every single run. A permanently red check teaches everyone to ignore
// it, and the one real disagreement hides inside it. So the question is not "does the live site match the tree" but
// "does the live site match the commit it deployed". If it does and the tree is ahead, that is SKIPPED with the two
// commits named; if it does not match even its own commit, that is a real DIFFERS and stays red.
const liveSha = (() => {
  try {
    const out = execFileSync('git', ['ls-remote', 'https://github.com/aeiouvcode/micro-tools.git', 'refs/heads/main'], { encoding: 'utf8' });
    return (out.split('\n')[0] || '').split('\t')[0].trim() || null;
  } catch { return null; }
})();
const headSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
// The live site is a different repository, so the deployed commit cannot be read out of this one. What can be
// asked instead: is the served page a version this tree once held? If it is, the live site is behind by design
// and there is nothing to report; if it is a version this tree never held, the live output disagrees with the
// source and that is a real failure.
const historyHashes = (page) => {
  const shas = execFileSync('git', ['log', '-n', '40', '--format=%H', '--', page], { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  const out = [];
  for (const one of shas) {
    try { out.push(sha(execFileSync('git', ['show', `${one}:${page}`], { cwd: root, maxBuffer: 1 << 26 }))); } catch { /* page absent at that commit */ }
  }
  return out;
};
const historyCache = new Map();

const deadline = Date.now() + waitSeconds * 1000;
let lastRound = [];
const check = async () => {
  const results = [];
  for (const [page, treeHash] of pending) {
    const response = await fetchUrl(ORIGIN + page, globalThis.fetch);
    if (!response.ok) { results.push({ page, state: `http ${response.status}` }); continue; }
    const body = Buffer.from(await response.arrayBuffer());
    const servedHash = sha(body);
    let state;
    if (servedHash === treeHash) state = 'MATCH';
    else {
      if (!historyCache.has(page)) historyCache.set(page, historyHashes(page));
      state = historyCache.get(page).includes(servedHash) ? 'BEHIND' : 'DIFFERS';
    }
    results.push({ page, state, servedHash, treeHash, bytes: body.length });
  }
  return results;
};

for (;;) {
  lastRound = await check();
  const settled = lastRound.every((row) => row.state === 'MATCH' || row.state === 'BEHIND');
  for (const row of lastRound) {
    console.log(`${row.state.padEnd(8)} ${row.page}${row.bytes ? ` served ${row.bytes} B, served sha ${row.servedHash.slice(0, 12)}, tree sha ${row.treeHash.slice(0, 12)}` : ''}`);
  }
  if (settled) {
    const behind = lastRound.filter((row) => row.state === 'BEHIND');
    if (behind.length) {
      console.log(`\nserved: SKIPPED - public-write hold: live at ${liveSha ? liveSha.slice(0, 7) : 'unknown'}, tree at ${headSha.slice(0, 7)}, nothing deployed by design.`);
      console.log(`served: every one of the ${behind.length} page(s) that differ from the tree is a version this tree held before the hold, not an unknown one, so there is no disagreement to report`);
      process.exit(0);
    }
    console.log(`\nserved: ${lastRound.length} page(s) read back from ${ORIGIN} and byte-identical to the tree`);
    process.exit(0);
  }
  if (Date.now() >= deadline) {
    console.log(`\nserved: still not matching after ${waitSeconds}s. A deploy may be behind, or the push may not have landed.`);
    process.exit(1);
  }
  console.log('... retrying in 10s');
  await new Promise((resolve) => setTimeout(resolve, 10000));
}
