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

const deploy = lastPageCommit();
const pages = named.length ? named : deploy.pages;
if (!pages.length) {
  console.error('served: nothing named and no commit in this repository has touched a page, so there is nothing to read back');
  console.error('served: a check that reads no served byte is a failure, not a pass; name the pages or fix the repository');
  process.exit(1);
}
if (!named.length) console.log(`served: reading back the ${pages.length} page(s) the last page commit ${deploy.sha.slice(0, 7)} changed`);

const sha = (buffer) => createHash('sha256').update(buffer).digest('hex');
const pending = new Map();
for (const page of pages) {
  const path = join(root, page);
  if (!existsSync(path)) throw new Error(`served: ${page} is not in the tree`);
  pending.set(page, sha(readFileSync(path)));
}

const deadline = Date.now() + waitSeconds * 1000;
let lastRound = [];
const check = async () => {
  const results = [];
  for (const [page, treeHash] of pending) {
    const response = await fetchUrl(ORIGIN + page, globalThis.fetch);
    if (!response.ok) { results.push({ page, state: `http ${response.status}` }); continue; }
    const body = Buffer.from(await response.arrayBuffer());
    const servedHash = sha(body);
    results.push({ page, state: servedHash === treeHash ? 'MATCH' : 'DIFFERS', servedHash, treeHash, bytes: body.length });
  }
  return results;
};

for (;;) {
  lastRound = await check();
  const settled = lastRound.every((row) => row.state === 'MATCH');
  for (const row of lastRound) {
    console.log(`${row.state.padEnd(8)} ${row.page}${row.bytes ? ` served ${row.bytes} B, served sha ${row.servedHash.slice(0, 12)}, tree sha ${row.treeHash.slice(0, 12)}` : ''}`);
  }
  if (settled) {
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
