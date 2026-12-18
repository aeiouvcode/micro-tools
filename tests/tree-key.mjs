// The identity of the tree a measurement was taken against: the digest of the working tree with one declared exclusion.
//
// ONE IMPLEMENTATION, because two derivations of one decision can disagree - the frames' capture time and the suite's
// stamp described the same ordering by different routes once, and the disagreement was the only thing that revealed a
// claim nobody was checking. The gate and the capture script both import this, so "the same tree" means one computation.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

// What the key does NOT cover, and why each entry is safe.
//
// ledger-runs/ is the record of the artifact: a key that moved every time a note changed would be a key nobody could use,
// and documenting a finding would invalidate the verdict about it. ROOT-LEVEL *.md is the same kind of thing - DELIVERY.md
// and README.md describe the artifact and no suite reads them - and the cost of not excluding them was measured: a
// one-paragraph documentation edit cost a full 163-row re-key, and a one-line wording fix was deferred three times
// because the tree was green. A doc change that costs a re-key is a doc change that does not happen.
//
// THE EXCLUSION IS ONLY SAFE WHILE ITS PREMISE IS TRUE, so the premise is asserted rather than assumed: gate-ledger checks
// that no file inside the exclusion appears in any suite's observed input list, and refuses to run when one does. A suite
// that read DELIVERY.md would turn this list into a lie, and nobody would notice until a doc edit shipped an unverified
// change.
const NON_INPUT_PREFIXES = ['ledger-runs/'];
const ROOT_DOC = /^[^/]+\.md$/;

export const isExcludedFromKey = (path) => NON_INPUT_PREFIXES.some((p) => path.startsWith(p)) || ROOT_DOC.test(path);

export function keyedTree(root) {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
  let tree;
  try {
    const sha = git('stash', 'create');
    tree = sha ? git('rev-parse', `${sha}^{tree}`) : git('write-tree');
  } catch {
    tree = git('write-tree');
  }
  const rows = git('ls-tree', '-r', tree).split('\n').filter(Boolean)
    .map((line) => line.split('\t'))
    .filter(([, path]) => !isExcludedFromKey(path));
  return createHash('sha256').update(rows.map(([meta, path]) => `${meta} ${path}`).join('\n')).digest('hex').slice(0, 8);
}
