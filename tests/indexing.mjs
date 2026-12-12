// Reach, as far as it can be measured from inside the repository.
//
// Run:  node tests/indexing.mjs
//
// A search engine cannot be queried from a suite, so this does not pretend to check ranking. It checks
// that the hand-kept record is complete, honest and current, and it prints the table so the numbers are
// visible rather than buried: indexed counts, ranked counts, and the age of the last check. An entry
// that claims "yes" must carry evidence; a record older than thirty days fails, because a stale reach
// record reads exactly like a good one.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const STALE_DAYS = 30;

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

const record = JSON.parse(readFileSync(join(here, 'indexing.json'), 'utf8'));
const index = readFileSync(join(root, 'index.html'), 'utf8');
const listed = [...new Set([...index.matchAll(/href="([^"#?]+\.html)"/g)].map((m) => m[1]))].sort();
const entries = Object.keys(record.pages).sort();

check('every page the front door lists has a reach entry', listed.every((p) => entries.includes(p)), listed.filter((p) => !entries.includes(p)));
check('and the record names no page the front door does not list', entries.every((p) => listed.includes(p)), entries.filter((p) => !listed.includes(p)));

const VALID = ['yes', 'no', 'unchecked'];
const bad = entries.filter((p) => {
  const e = record.pages[p];
  return !e.canonical || !VALID.includes(e.indexed) || !VALID.includes(e.ranks_for_query) || !e.checked || !e.evidence;
});
check('every entry carries a canonical URL, both verdicts, a check date and its evidence', bad.length === 0, bad.map((p) => record.pages[p]));

const unevidenced = entries.filter((p) => record.pages[p].indexed === 'yes' && !/query|search|returned|appeared/i.test(record.pages[p].evidence));
check('no entry claims to be indexed without saying what showed it', unevidenced.length === 0, unevidenced);

const ageDays = Math.round((Date.now() - new Date(record.checked + 'T00:00:00Z').getTime()) / 86400000);
check(`the record was checked within ${STALE_DAYS} days`, ageDays <= STALE_DAYS, { checked: record.checked, ageDays });

const tally = (field) => entries.reduce((acc, p) => { const v = record.pages[p][field]; acc[v] = (acc[v] || 0) + 1; return acc; }, {});
const indexed = tally('indexed');
const ranked = tally('ranks_for_query');

console.log(`
reach, checked ${record.checked} (${ageDays} days ago), ${entries.length} pages:
  indexed:          ${JSON.stringify(indexed)}
  ranks for query:  ${JSON.stringify(ranked)}
  fleet evidence:   ${record.fleet_evidence}
An indexed page is a precondition for a visitor, not evidence of one. A page that ranks for the question it
answers is the first signal that anyone outside can find the tool at all.`);

check('the record does not claim reach it has not shown', (indexed.yes || 0) === 0 || /query|search|returned|appeared/i.test(record.fleet_evidence || ''), record.fleet_evidence);

console.log(fails === 0 ? '\nindexing: the reach record is complete, evidenced and current' : `\nindexing: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
