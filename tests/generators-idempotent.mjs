// Every generator in this repo must have a fixed point: run it twice and the second run changes nothing.
//
// Run:  node tests/generators-idempotent.mjs
//
// Why this exists: the suite footer carried a date derived from the last commit that touched the page.
// The footer is part of the page, so committing a re-stamped page moved the input to its own content -
// the derivation had no fixed point, and nav --check could not see it, because on any single run the
// bytes match. Only running the generator twice says whether the process settles: the first nav run
// after that defect was fixed wrote 36 of 36 pages and the second wrote 0 of 36.
//
// So the standing property is: run every generator, snapshot the tree, run them all again, and require
// the tree to be byte-identical and nav to report that it wrote nothing. A generator that is merely
// deterministic passes this; a generator that reads something it also writes does not.
//
// This test writes to the tree by running the generators. It is safe only because it leaves the tree as
// it found it, which is exactly the property it asserts: if it ever fails, the run has modified the
// checkout, and the message says so.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

// The generators, in the order a page travels: a template is built into a page, then nav writes the
// footer into it. Running nav last is what makes the sequence a fixed point rather than a half-step.
const GENERATORS = [
  ['build.mjs', []],
  ['build-cc.mjs', []],
  ['build-dm.mjs', []],
  ['build-hb.mjs', []],
  ['nav.mjs', []],
];

const html = () => readdirSync(root).filter((name) => name.endsWith('.html')).sort();
const snapshot = () => {
  const out = {};
  for (const name of html()) out[name] = createHash('sha256').update(readFileSync(join(root, name))).digest('hex');
  return out;
};
const run = ([file, args]) => execFileSync('node', [join(here, file), ...args], { cwd: root, encoding: 'utf8' });

const problems = [];
const runAll = () => {
  let navOutput = '';
  for (const generator of GENERATORS) {
    const output = run(generator);
    if (generator[0] === 'nav.mjs') navOutput = output;
  }
  return navOutput;
};

// First pass: bring the tree to the generators' output and take that as the reference state.
runAll();
const first = snapshot();

// Second pass: nothing may move.
const navOutput = runAll();
const second = snapshot();

const changed = Object.keys(first).filter((name) => first[name] !== second[name]);
if (changed.length) problems.push(`${changed.length} page(s) changed on the second run: ${changed.slice(0, 6).join(', ')}`);

// A builder writes its page without the footer and nav puts the footer back, so the second pass
// legitimately rewrites those three pages and lands on the same bytes. The property that matters for
// nav alone is that a run with nothing in front of it writes nothing, so nav is run once more on its own.
const alone = /wrote the block into (\d+) of (\d+) pages/.exec(run(['nav.mjs', []]));
if (!alone) problems.push('nav did not report what it wrote when run on its own');
else if (Number(alone[1]) !== 0) problems.push(`nav wrote ${alone[1]} of ${alone[2]} pages with nothing in front of it; a generator with a fixed point writes none`);
if (!/wrote the block into (\d+) of (\d+) pages/.test(navOutput)) problems.push(`nav's in-pass run did not report what it wrote: ${navOutput.trim().split('\n')[0] || '(nothing)'}`);

const missing = Object.keys(first).filter((name) => !second[name]);
if (missing.length) problems.push(`the second run lost ${missing.length} page(s): ${missing.slice(0, 6).join(', ')}`);

for (const problem of problems) console.log(`FAIL  ${problem}`);
if (problems.length === 0) {
  console.log(`generators: ${GENERATORS.map(([file]) => file).join(', ')} - two full passes over ${Object.keys(first).length} pages, and the second pass changed none of them`);
} else {
  console.log('\nthe checkout has been modified by this run; restore it before committing');
}
process.exit(problems.length === 0 ? 0 : 1);
