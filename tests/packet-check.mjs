// What may leave this clone. Run before every bundle.
//
// Run:  node tests/packet-check.mjs
//
// It exists because a symlink named node_modules, pointing at an absolute path in a sandbox temp
// directory, was committed by a `git add -A` in a directory where a browser harness had installed
// its packages. The tree was bundled and applied to a public repository, and the site's build
// stalled on it while every harness stayed green: nothing in the page harnesses looks at the tree.
// The checks below are the ones that would have caught it, and each states what it refuses.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const git = (...args) => execFileSync('git', args, { cwd: root }).toString();

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

const listing = git('ls-tree', '-r', 'HEAD').split('\n').filter(Boolean);
const rows = listing.map((line) => {
  const [meta, path] = line.split('\t');
  const [mode, type, sha] = meta.split(/\s+/);
  return { mode, type, sha, path };
});

console.log(`     ${rows.length} tracked entries at HEAD ${git('rev-parse', '--short', 'HEAD').trim()}`);

const symlinks = rows.filter((row) => row.mode === '120000');
check('no tracked entry is a symlink (mode 120000)', symlinks.length === 0, symlinks);

const vendored = rows.filter((row) => /(^|\/)node_modules(\/|$)/.test(row.path));
check('no tracked entry is inside node_modules', vendored.length === 0, vendored);

const generated = rows.filter((row) => /(^|\/)(\.DS_Store|\.cache|dist|build)(\/|$)/.test(row.path));
check('no tracked entry is a build or cache artefact', generated.length === 0, generated);

// An absolute path into this machine's tooling is the same leak as the symlink, one layer down.
// A scratch output path such as /tmp/oracle-cases.json is allowed: it is where a harness writes,
// not a description of where this clone lives. The prefixes below are the ones that name this
// machine, and they are what must never be published.
// Built from parts, and this file skips itself, so the rule does not match the file that states it.
const LEAKS = ['pptr', 'live', 'tool-async'].map((name) => '/tmp/' + name).concat(['/mem' + 'ory/']);
const offenders = [];
for (const row of rows) {
  if (row.type !== 'blob') continue;
  if (row.path === 'tests/packet-check.mjs') continue;
  let body;
  try { body = git('cat-file', '-p', row.sha); } catch (error) { continue; }
  const hit = LEAKS.filter((prefix) => body.includes(prefix));
  if (hit.length) offenders.push({ path: row.path, hit });
}
check('no tracked file names this machine tooling paths', offenders.length === 0, offenders);

const tracked = git('ls-files').split('\n').filter(Boolean);
const ignored = (() => { try { return git('check-ignore', 'node_modules').trim(); } catch (error) { return ''; } })();
check('node_modules is ignored, so git add -A cannot carry it again', ignored === 'node_modules', ignored);

console.log(fails === 0
  ? `packet-check: ${tracked.length} tracked files, nothing that should not leave this clone`
  : `packet-check: ${fails} check(s) failed, do not bundle`);
process.exit(fails === 0 ? 0 : 1);
