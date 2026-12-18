// The identity of the tree a measurement was taken against: the digest of the working tree with one declared exclusion.
//
// ONE IMPLEMENTATION, because two derivations of one decision can disagree - the frames' capture time and the suite's
// stamp described the same ordering by different routes once, and the disagreement was the only thing that revealed a
// claim nobody was checking. The gate and the capture script both import this, so "the same tree" means one computation.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const NON_INPUT_PREFIXES = ['ledger-runs/'];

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
    .filter(([, path]) => !NON_INPUT_PREFIXES.some((p) => path.startsWith(p)));
  return createHash('sha256').update(rows.map(([meta, path]) => `${meta} ${path}`).join('\n')).digest('hex').slice(0, 8);
}
