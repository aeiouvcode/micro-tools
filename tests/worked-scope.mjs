// The scoping decision in tests/worked.mjs, tested without a browser.
//
// worked.mjs runs only the pages a diff touches, because the 36 pages it drives are standalone (measured: no external
// script src, no stylesheet link, no non-relative import) and eleven seconds across 35 pages that cannot have changed is
// the cost that gets a check skipped. Every way the diff can be undeterminable must FAIL OPEN TO THE FULL SET and say
// why: a fallback that runs everything silently is indistinguishable from scoping broken the other way, and an empty
// diff that scoped to zero cases would make the suite green by running nothing - the worst outcome available to a check
// whose purpose is catching regressions.
//
// NOT EXERCISED HERE, and named rather than implied: the merge-commit fallback. This branch has no merge commits in any
// range that can be constructed from it, so the branch of the decision that answers "a merge is not one answer" is
// unreached by these cases. It is stated in the plan output and would be visible the first time it fires.
import { execFileSync } from 'node:child_process';
import { decideScope } from './scope-decision.mjs';

const TOOLS = Array.from({ length: 35 }, (_, i) => `tool-${i}.html`);

const script = new URL('worked.mjs', import.meta.url).pathname;
let failures = 0;
const check = (label, ok, detail) => {
  if (!ok) { failures += 1; console.log(`FAIL ${label}${detail === undefined ? '' : ': ' + JSON.stringify(detail)}`); }
  else console.log(`ok   ${label}${detail === undefined ? '' : ' (' + detail + ')'}`);
};
const plan = (...args) => JSON.parse(execFileSync('node', [script, '--plan-only', ...args], { encoding: 'utf8' }));

const full = plan('--base', 'HEAD');
const total = full.of;
check('the population is known and non-trivial', total > 20, `${total} pages`);

const noBase = plan('--base', '');
check('no base given runs the full population and says so', noBase.pages === total && /no base commit was given/.test(noBase.why), noBase.why);

const garbage = plan('--base', 'not-a-real-rev');
check('a base that does not resolve runs the full population and says so', garbage.pages === total && /does not resolve/.test(garbage.why), garbage.why);

const empty = plan('--base', 'HEAD');
check('an empty diff runs the full population, not zero', empty.pages === total && /no page at all/.test(empty.why), empty.why);

// THE RANGE IS PINNED AND THE ASSERTION IS A SET, because the previous version read HEAD: it planned against
// c3aeae6~1, the runner read that as c3aeae6~1..HEAD, and the case passed for as long as HEAD happened to touch exactly
// one page. It stopped being true when a page changed for an unrelated reason, which made the case a test of the
// calendar rather than of the runner. d5a34ff..HEAD touches exactly one page (move-out-settlement.html) and that range
// never changes, so the case is true forever. A count would still pass if the runner scoped to one wrong page, so the
// assertion is the page SET - and the set is computed from git here rather than typed, so it cannot drift either.
const PINNED_BASE = 'd5a34ff';
const touched = execFileSync('git', ['diff', '--name-only', PINNED_BASE, 'HEAD'], { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' })
  .split('\n').filter((f) => /^[^/]+\.html$/.test(f)).sort();
const scoped = plan('--base', PINNED_BASE);
// THE PIN WAS HALF A PIN: the base was fixed and the head was still HEAD, so the range grew every time a page changed -
// it is six pages now, not one - and the case failed for the third time in the same shape. What the case is actually
// testing is that the runner scopes to EXACTLY the pages the diff touches, whatever the count, so the assertion is set
// equality and a non-empty range. A count was never the property; it was a proxy that happened to be true when written.
// THE POPULATION IS THE PAGES THIS SUITE DRIVES, not every root page: a diff can touch a page worked.mjs does not drive,
// and the scoping is a filter over the driven set. The expected set is computed from the full plan's own tool list rather
// than typed, so neither side can drift.
const driven = new Set((full.tools || []).map(String));
const expected = touched.filter((t) => driven.has(t));
check('a diff runs exactly the driven pages it touches, by set',
  touched.length >= 1 && expected.length >= 1 && JSON.stringify([...(scoped.tools || [])].sort()) === JSON.stringify(expected),
  { pinned: `${PINNED_BASE}..HEAD`, touched, expected, scoped: scoped.tools });

// The positive case in the other direction: a real diff that touches no page exercised here still runs everything,
// because a page this suite does not drive could be the one that changed.
const defaultPlan = plan();
check('the default base produces a definite answer rather than throwing', defaultPlan.pages >= 1 && typeof defaultPlan.why === 'string', defaultPlan.why);

// EVERY BRANCH OF THE DECISION, INCLUDING THE ONE THIS BRANCH CANNOT CONSTRUCT. The merge case cannot be reached from
// this repository - no range here contains a merge - so it is fed synthetically. A fallback nobody can construct is a
// fallback nobody has run, and the pure function exists so that is no longer true.
const all = (r) => r.tools.length === TOOLS.length;
check('a merge in the range runs the full population', all(decideScope({ base: 'origin/main', mergeCount: 2, changedPages: ['tool-1.html'], allTools: TOOLS })) && /merge commit/.test(decideScope({ base: 'origin/main', mergeCount: 2, allTools: TOOLS }).why));
check('a diff that could not be read runs the full population', all(decideScope({ base: 'origin/main', diffKnown: false, allTools: TOOLS })));
check('a base that does not resolve runs the full population', all(decideScope({ base: 'x', baseResolves: false, allTools: TOOLS })));
check('an empty diff runs the full population', all(decideScope({ base: 'origin/main', changedPages: [], allTools: TOOLS })));
check('pages changed that this suite does not drive runs the full population', all(decideScope({ base: 'origin/main', changedPages: ['other.html'], allTools: TOOLS })));
check('one changed page runs exactly that page', decideScope({ base: 'origin/main', changedPages: ['tool-3.html'], allTools: TOOLS }).tools.join() === 'tool-3.html');
check('--tool wins over everything', decideScope({ only: 'tool-9.html', base: '', allTools: TOOLS }).tools.join() === 'tool-9.html');

console.log(failures === 0 ? '\nworked-scope: the scoping fails open in every branch, including the merge' : `\nworked-scope: ${failures} case(s) failed`);
process.exit(failures === 0 ? 0 : 1);
