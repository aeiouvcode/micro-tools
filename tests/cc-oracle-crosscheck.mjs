// The engine against the exact-fraction oracle, as one standing check.
//
// cc-oracle.py is a 308-line second implementation of credit card interest written from the definitions in exact
// fractions; cc-crosscheck.mjs compares the page's engine against expectations in a cases file. Both existed and
// neither ran, because the two halves were never joined: the oracle writes the cases and the crosscheck reads them.
// This joins them, so the page's central promise - the arithmetic - rests on two independent implementations rather
// than on one implementation and a set of tests written by whoever wrote it.
//
// A disagreement here is the most important thing this lane can find: it means either the engine or the oracle is
// wrong, and one of them is what the page tells people they owe.
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// The path the other consumer of this case file reads, so one generation serves both checks.
const cases = '/tmp/cc-cases.json';
const oracle = execFileSync('python3', [join(here, 'cc-oracle.py'), cases], { encoding: 'utf8' });
const cross = execFileSync('node', [join(here, 'cc-crosscheck.mjs'), cases], { encoding: 'utf8' });
// The midpoint check reads the same case file: it is the one that proves the constructed half-paisa family exists and
// that the old float rounding got 10 of its 60 exact half-paisa totals wrong. Running both here means one generation
// and one verdict, rather than a case file that exists only when somebody remembers to make it.
const mid = execFileSync('node', [join(here, 'cc-midpoint.mjs')], { encoding: 'utf8' });
console.log(oracle.trim().split('\n').filter(Boolean).slice(-1)[0]);
console.log(cross.trim());
console.log(mid.trim().split('\n').filter(Boolean).slice(-1)[0]);
