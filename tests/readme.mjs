// README.md, generated from the front door so the repository page links every tool and cannot go stale.
//
// Run:  node tests/readme.mjs           write README.md
//       node tests/readme.mjs --check   fail if it is stale
//
// Why this exists: on 12 December 2026 the repository had no README at all, no topics, and nothing anywhere
// linking to the Pages site, while a comparable fleet on the same host was indexed and this one was not.
// A repository page that says nothing and links nowhere gives a crawler nothing to follow and a reader
// nothing to click. This is the cheapest half of that fix; the other half is a link from outside.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const SITE = 'https://aeiouvcode.github.io/micro-tools/';

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

const index = readFileSync(join(root, 'index.html'), 'utf8');
const listed = [...new Set([...index.matchAll(/href="([^"#?]+\.html)"/g)].map((m) => m[1]))].sort();
const pages = readdirSync(root).filter((name) => name.endsWith('.html') && name !== 'index.html').sort();
const unlisted = pages.filter((name) => !listed.includes(name));

const meta = (page) => {
  const html = readFileSync(join(root, page), 'utf8');
  const title = (/<title>([^<]+)<\/title>/.exec(html) || [])[1] || '';
  const description = (/<meta name="description" content="([^"]+)"/.exec(html) || [])[1] || '';
  const firstSentence = (description.split(/(?<=\.)\s/)[0] || description).replace(/\s+/g, ' ').trim();
  return { title: title.replace(/\s+/g, ' ').trim(), firstSentence };
};

const rows = listed.map((page) => {
  const m = meta(page);
  return { page, ...m };
});

const missingTitle = rows.filter((r) => !r.title);
check('every listed page has a title to use as its label', missingTitle.length === 0, missingTitle.map((r) => r.page));
const missingDescription = rows.filter((r) => !r.firstSentence);
check('every listed page has a description to use as its line', missingDescription.length === 0, missingDescription.map((r) => r.page));

const readme = [
  '# micro-tools',
  '',
  `${rows.length} small, self-contained tools that run entirely in the browser: no backend, no accounts, no uploads, no tracking. Every page is one HTML file, and every figure that comes from a statute or a regulator carries its source and the date it was checked.`,
  '',
  `**Start here: ${SITE}**`,
  '',
  ...rows.map((r) => `- [${r.title}](${SITE}${r.page}) - ${r.firstSentence}`),
  '',
  '## How these are checked',
  '',
  'Each tool states its predictions before its code, then measures them: served bytes read back against the tree, an independent arithmetic oracle where a calculation is involved, and a suite that fails when a page drifts from its source. The suites live in `tests/` and run with `node tests/run-all.mjs`.',
  '',
].join('\n');

{
  const links = [...readme.matchAll(/\]\((https:\/\/aeiouvcode\.github\.io\/micro-tools\/[^)]+)\)/g)].map((m) => m[1]);
  check('the README links every listed page exactly once', links.length === listed.length && new Set(links).size === links.length, { links: links.length, listed: listed.length });
  const held = unlisted.filter((page) => readme.includes(page));
  check('the README does not link a page the front door holds back', held.length === 0, held);
  check('the README leads with the site URL', readme.includes(`**Start here: ${SITE}**`), null);
}

const target = join(root, 'README.md');
if (process.argv.includes('--check')) {
  if (!existsSync(target)) { check('README.md exists', false, 'missing: run node tests/readme.mjs'); }
  else check('README.md on disk is what the generator produces', readFileSync(target, 'utf8') === readme, { disk: readFileSync(target, 'utf8').length, generated: readme.length });
  const rebuilt = rows.map((r) => `- [${r.title}](${SITE}${r.page}) - ${r.firstSentence}`).join('\n');
  check('regenerating from the pages produces the same list', readme.includes(rebuilt), null);
  console.log(fails === 0 ? `\nreadme: ${rows.length} tools linked, every one with its description` : `\nreadme: ${fails} check(s) failed`);
  process.exit(fails === 0 ? 0 : 1);
} else {
  writeFileSync(target, readme);
  console.log(`readme: wrote README.md linking ${rows.length} tools`);
  if (fails) process.exit(1);
}
