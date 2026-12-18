// The scoping decision for tests/worked.mjs, as a pure function of what git reported.
//
// It is pure so every branch can be reached with fabricated input: the merge case in particular cannot be constructed
// from this branch, and a fallback nobody can construct is a fallback nobody has run. The caller does the git reads and
// hands them over; this decides, and it decides in one direction only - when anything is uncertain, the FULL population
// runs. An empty scope is never a green.
export const ALL = 'all';

export function decideScope({ only = null, base = '', baseResolves = true, mergeCount = 0, diffKnown = true, changedPages = [], allTools = [] }) {
  if (only) return { tools: [only], why: `--tool ${only}`, fellBack: false };
  if (!base) return { tools: allTools, why: 'no base commit was given, so the full set runs', fellBack: true };
  if (!baseResolves) return { tools: allTools, why: `the base "${base}" does not resolve to a commit in this clone, so the full set runs`, fellBack: true };
  if (!diffKnown) return { tools: allTools, why: 'git could not produce a diff, so the full set runs', fellBack: true };
  if (mergeCount > 0) return { tools: allTools, why: `the range contains ${mergeCount} merge commit(s), where "the pages this diff touches" is not one answer, so the full set runs`, fellBack: true };
  const pages = changedPages.filter((f) => /^[^/]+\.html$/.test(f));
  if (!pages.length) return { tools: allTools, why: 'the diff touches no page at all, and an empty scope is not a green - the full set runs', fellBack: true };
  const touched = allTools.filter((t) => pages.includes(t));
  if (!touched.length) return { tools: allTools, why: `the diff touches ${pages.length} page(s), none of them exercised here, so the full set runs`, fellBack: true };
  return { tools: touched, why: `scoped to the ${touched.length} page(s) this diff touches against ${base}`, fellBack: false };
}
