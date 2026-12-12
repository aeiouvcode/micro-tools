// A hash that does not move when the footer date moves.
//
// Run:  node tests/hash-structural.mjs            every page in the repository
//       node tests/hash-structural.mjs --check    exit non-zero if a page's date line disagrees with git
//       node tests/hash-structural.mjs page.html
//
// The footer carries "Updated <d Month yyyy>", generated per page from the last commit that touched
// that page. That is the right thing to print and the wrong thing to hash: it changes by design, so a
// whole-page digest moves every day and a verification that compares digests looks like a regression
// every morning. It also means a digest cannot tell "the CSS changed" from "the date changed".
//
// So two numbers are reported separately:
//   structural  the sha256 of the page with the date normalised to a placeholder, which is what
//               "the page changed" should mean;
//   date        the date the page actually prints, checked against what nav.mjs would generate from
//               the repository's own history, so a stale or hand-edited date is caught on its own.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join, resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const DATE = /Updated (\d{1,2} [A-Z][a-z]+ \d{4})/;

function structuralHash(html) {
  const normalised = html.replace(/Updated \d{1,2} [A-Z][a-z]+ \d{4}/g, 'Updated <date>');
  return createHash('sha256').update(normalised, 'utf8').digest('hex');
}

function printedDate(html) {
  const m = html.match(DATE);
  return m ? m[1] : null;
}

// The date line is a last-updated claim, but its source of truth is tests/updated.json, not git. nav.mjs
// stamps a page's date only when that page's CONTENT moves, with the footer itself excluded from the
// comparison, so a re-stamped page or a footer-only commit leaves the printed date behind the commit date by
// design. Comparing against git therefore reported 36 of 44 pages as STALE when none of them were: the oracle
// was wrong, not the pages. A page with no entry falls back to git, which is how nav seeds a new page.
const manifest = (() => {
  try { return JSON.parse(readFileSync(join(here, 'updated.json'), 'utf8')); } catch { return {}; }
})();
const prettyDate = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null
    : `${d.getUTCDate()} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
function gitDate(file) {
  const key = basename(file);
  const entry = manifest[key] || manifest[String(key).replace(/\.html$/, '')];
  if (entry) {
    const stamped = typeof entry === 'string' ? prettyDate(entry) : prettyDate(entry.updated || entry.date || '');
    if (stamped) return stamped;
  }
  try {
    return execFileSync('git', ['log', '-1', '--format=%cd', '--date=format:%-d %B %Y', '--', key],
      { cwd: root, encoding: 'utf8' }).trim() || null;
  } catch {
    return null;
  }
}

const args = process.argv.slice(2);
const check = args.includes('--check');
const named = args.filter((a) => !a.startsWith('--'));
const pages = named.length ? named
  : readdirSync(root).filter((f) => f.endsWith('.html')).sort().map((f) => join(root, f));

let stale = 0;
let noDate = 0;
let unchecked = 0;
for (const p of pages) {
  const html = readFileSync(resolve(p), 'utf8');
  const printed = printedDate(html);
  const expected = gitDate(p);
  const h = structuralHash(html).slice(0, 16);
  if (!printed) {
    noDate++;
    console.log(`${basename(p).padEnd(42)} ${h}  no date line`);
    continue;
  }
  const agrees = expected === null ? null : expected === printed;
  if (agrees === false) stale++;
  // A page whose expected date cannot be determined is not a pass. That is how a probe page dated 1 January
  // 2020 came back green: it had no manifest entry and no git history, so the check said "git unavailable" and
  // moved on. Under --check an unknown expected date is a failure, because nothing was compared.
  if (agrees === null) { unchecked++; if (check) stale++; }
  const verdict = agrees === null ? 'UNCHECKED, no expected date in the manifest or in git' : agrees ? 'matches the manifest' : `STALE, expected ${expected}`;
  console.log(`${basename(p).padEnd(42)} ${h}  ${printed.padEnd(20)} ${verdict}`);
}
console.log(`\nhash-structural: ${pages.length} pages, ${stale} with a date that disagrees with tests/updated.json (git for pages it has never stamped), ${noDate} with no date line, ${unchecked} with no expected date to compare against`);
if (check && stale) process.exit(1);
