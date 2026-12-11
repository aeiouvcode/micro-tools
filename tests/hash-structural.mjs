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

function gitDate(file) {
  try {
    return execFileSync('git', ['log', '-1', '--format=%cd', '--date=format:%-d %B %Y', '--', basename(file)],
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
  const verdict = agrees === null ? 'git unavailable' : agrees ? 'matches git' : `STALE, git says ${expected}`;
  console.log(`${basename(p).padEnd(42)} ${h}  ${printed.padEnd(20)} ${verdict}`);
}
console.log(`\nhash-structural: ${pages.length} pages, ${stale} with a date that disagrees with git, ${noDate} with no date line`);
if (check && stale) process.exit(1);
