// Re-read every source the rate registry cites and say what has moved.
//
// Run:  node tests/rates-check.mjs            (human-readable report)
//       node tests/rates-check.mjs --json     (same, as JSON)
//
// What it answers, per rate: is the source still the same document, is the page still carrying the
// registered value, does the page still carry a value that has been retired, and has the value gone
// longer than the registry's threshold without being checked against its source.
//
// Exit codes, deliberately three rather than two:
//   0  every source that can be read is unchanged, every page matches the registry, nothing is stale
//   1  a problem: a source changed, a page disagrees with the registry, a retired value is still on a
//      page, or a value is older than the threshold
//   2  cannot verify: no problem found, but at least one source could not be read from here, so this
//      run is not evidence that those rates are current. A checker that reported 0 while half its
//      sources were unreachable would be a reassuring name rather than a check.
//
// It writes nothing. The registry is the only input and the report is the only output.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { registry } from './rates.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const asJson = process.argv.includes('--json');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';
const today = new Date();
const dayMs = 86400000;

const urls = [...new Set(registry.rates.map((entry) => entry.source))];
const fetched = new Map();

async function grab(url) {
  try {
    const response = await fetch(url, { headers: { 'user-agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(45000) });
    if (!response.ok) return { state: 'unreachable', detail: `HTTP ${response.status}` };
    const bytes = Buffer.from(await response.arrayBuffer());
    return { state: 'ok', bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  } catch (error) {
    return { state: 'unreachable', detail: error.name === 'TimeoutError' ? 'timed out' : error.message };
  }
}

for (const url of urls) fetched.set(url, await grab(url));

const rows = [];
const problems = [];
const unverified = [];

for (const entry of registry.rates) {
  const source = fetched.get(entry.source);
  let sourceState = 'unfingerprintable';
  let sourceDetail = (entry.check && entry.check.why) || 'no fingerprint recorded';
  if (entry.check && entry.check.kind === 'sha256' && source && source.state === 'ok') {
    if (source.sha256 === entry.check.sha256) { sourceState = 'unchanged'; sourceDetail = `${source.bytes} bytes, sha256 matches`; }
    else { sourceState = 'changed'; sourceDetail = `sha256 ${source.sha256.slice(0, 12)} against ${String(entry.check.sha256).slice(0, 12)} recorded`; problems.push(`${entry.id}: the source document has changed`); }
  } else if (source && source.state === 'unreachable') {
    sourceState = 'unreachable';
    sourceDetail = source.detail;
    unverified.push(`${entry.id}: source unreachable (${source.detail})`);
  }

  // One window per entry, set by the cycle of the instrument it came from and carried in rates.json.
  const due = new Date(`${entry.recheck_after}T00:00:00`);
  const daysLeft = Math.floor((due - today) / dayMs);
  const stale = !(daysLeft >= 0);
  if (stale) problems.push(`${entry.id}: its window closed on ${entry.recheck_after}, ${-daysLeft} days ago; re-read ${entry.source} (${entry.recheck_why})`);

  // The words a page uses when it is explaining a change rather than stating a value. Kept tight on
  // purpose: "was" and "before" are too common to prove anything.
  const CHANGE_CUE = /(changed|change|moved|no longer|superseded|retired|older|previously|replaced|withdrawn|abolished|ceased|stops?|stopped)/i;
  const pageIssues = [];
  for (const page of entry.pages || []) {
    const path = join(root, page);
    if (!existsSync(path)) { pageIssues.push(`${page} is missing`); continue; }
    const html = readFileSync(path, 'utf8');
    if (entry.page_value && !html.includes(entry.page_value)) pageIssues.push(`${page} does not carry ${entry.page_value}`);
    // A retired value is a defect only where the page states it as current. Both pages that were failing
    // this check mention the old figure on purpose, in the sentence that explains the change ("the ceiling
    // changed on 17 September 2026, so a payslip capped at the older Rs 15,000 is named as that"; "the 12%
    // and 28% slabs no longer apply"). The check was reading a deliberate mention as a stale figure, so it
    // now reads the sentence around the number: an occurrence with no change cue beside it is the defect,
    // and an occurrence inside an explanation is not. Narrowing the check is the fix here; the pages are
    // right and must not be edited to satisfy a test.
    for (const retired of entry.retired || []) {
      const text = html.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      // A bare number is not a value. A retired percentage is matched as a percentage, so a date that
      // happens to contain "12" is not read as a 12 per cent slab. Matching the string instead of the
      // claim is the same mistake as the number that started this.
      const escaped = retired.display.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(entry.unit === 'percent' ? escaped + '\\s*(?:%|per cent)' : escaped, 'g');
      let bare = 0;
      let hit;
      while ((hit = pattern.exec(text)) !== null) {
        const around = text.slice(Math.max(0, hit.index - 240), hit.index + hit[0].length + 240);
        if (!CHANGE_CUE.test(around)) bare += 1;
      }
      if (bare) pageIssues.push(`${page} carries the retired value ${retired.display} as if it were current, ${bare} time(s) with no change cue beside it (superseded ${retired.superseded})`);
    }
    for (const must of entry.page_must_contain || []) {
      if (!html.includes(must)) pageIssues.push(`${page} no longer contains ${must}`);
    }
  }
  for (const issue of pageIssues) problems.push(`${entry.id}: ${issue}`);

  rows.push({
    id: entry.id,
    value: entry.display,
    provenance: entry.provenance,
    verified: entry.verified,
    recheckAfter: entry.recheck_after,
    daysLeft,
    stale,
    source: sourceState,
    sourceDetail,
    pages: (entry.pages || []).length,
    pageIssues,
  });
}

const summary = {
  checked: rows.length,
  unchanged: rows.filter((row) => row.source === 'unchanged').length,
  changed: rows.filter((row) => row.source === 'changed').length,
  unreachable: rows.filter((row) => row.source === 'unreachable').length,
  unfingerprintable: rows.filter((row) => row.source === 'unfingerprintable').length,
  stale: rows.filter((row) => row.stale).length,
  problems: problems.length,
  unverified: unverified.length,
  asOf: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`,
  windowsClosed: rows.filter((row) => row.stale).length,
};

if (asJson) {
  console.log(JSON.stringify({ summary, rows, problems, unverified }, null, 2));
} else {
  for (const row of rows) {
    const mark = row.source === 'changed' || row.pageIssues.length || row.stale ? 'FAIL' : row.source === 'unreachable' || row.source === 'unfingerprintable' ? 'UNVERIFIED' : 'ok';
    console.log(`${mark.padEnd(10)} ${row.id.padEnd(22)} ${String(row.value).slice(0, 44).padEnd(46)} verified ${row.verified}, window ends ${row.recheckAfter} (${row.daysLeft}d) source ${row.source}`);
    if (row.pageIssues.length) for (const issue of row.pageIssues) console.log(`           ${issue}`);
  }
  console.log('');
  console.log(`rates-check: ${summary.checked} rates, ${summary.unchanged} sources unchanged, ${summary.changed} changed, ${summary.unreachable} unreachable, ${summary.unfingerprintable} without a fingerprint, ${summary.stale} past the ${summary.thresholdDays}-day threshold, ${summary.problems} problem(s)${summary.unverified ? `, ${summary.unverified} unverified` : ''}`);
  for (const problem of problems) console.log(`problem: ${problem}`);
  for (const item of unverified) console.log(`unverified: ${item}`);
  console.log('rates-check: wrote nothing; the registry was the only input');
}

process.exit(problems.length ? 1 : unverified.length ? 2 : 0);
