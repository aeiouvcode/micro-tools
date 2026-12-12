// sitemap.xml and robots.txt, generated from the same list the front door uses.
//
// Run:  node tests/sitemap.mjs           write both files
//       node tests/sitemap.mjs --check   fail if either file is stale
//
// Why generated: a hand-kept sitemap goes stale the first time a page is added, and nothing notices.
// The list is read from index.html - the front door - so the two cannot disagree by construction, and
// the check below asserts that equality anyway rather than trusting the construction.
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

// ---- the one list ----
const index = readFileSync(join(root, 'index.html'), 'utf8');
const listed = [...new Set([...index.matchAll(/href="([^"#?]+\.html)"/g)].map((m) => m[1]))].sort();
const pages = readdirSync(root).filter((name) => name.endsWith('.html') && name !== 'index.html').sort();
const unlisted = pages.filter((name) => !listed.includes(name));

const updated = existsSync(join(root, 'tests', 'updated.json'))
  ? JSON.parse(readFileSync(join(root, 'tests', 'updated.json'), 'utf8'))
  : {};
const lastmod = (page) => (updated[page] && updated[page].date) || null;

// The front door itself is a URL too, and it is the one a crawler should reach first.
const urls = [
  { loc: SITE, priority: '1.0' },
  ...listed.map((page) => ({ loc: SITE + page, lastmod: lastmod(page), priority: '0.8' })),
];

const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...urls.map((u) => [
    '  <url>',
    `    <loc>${u.loc}</loc>`,
    ...(u.lastmod ? [`    <lastmod>${u.lastmod}</lastmod>`] : []),
    `    <priority>${u.priority}</priority>`,
    '  </url>',
  ].join('\n')),
  '</urlset>',
  '',
].join('\n');

const robots = [
  'User-agent: *',
  'Allow: /',
  `Sitemap: ${SITE}sitemap.xml`,
  '',
].join('\n');

// ---- assertions about the generated text, before it is written ----
{
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const duplicates = locs.filter((loc, i) => locs.indexOf(loc) !== i);
  check('every listed page appears in the sitemap exactly once', duplicates.length === 0 && locs.length === listed.length + 1, { locs: locs.length, listed: listed.length });

  const listedInSitemap = locs.filter((loc) => loc !== SITE).map((loc) => loc.slice(SITE.length)).sort();
  check('the sitemap and the front door list the same pages', JSON.stringify(listedInSitemap) === JSON.stringify(listed), { onlyInSitemap: listedInSitemap.filter((p) => !listed.includes(p)), onlyInIndex: listed.filter((p) => !listedInSitemap.includes(p)) });

  const heldInSitemap = unlisted.filter((page) => locs.some((loc) => loc.endsWith('/' + page)));
  check('no unlisted page is in the sitemap', heldInSitemap.length === 0, { heldInSitemap, unlisted });

  const missing = listed.filter((page) => !existsSync(join(root, page)));
  check('every listed page exists on disk', missing.length === 0, missing);

  const undated = listed.filter((page) => !lastmod(page));
  check('every listed page carries a lastmod from tests/updated.json', undated.length === 0, undated);

  check('robots.txt points at the sitemap', /^Sitemap: https:\/\/aeiouvcode\.github\.io\/micro-tools\/sitemap\.xml$/m.test(robots), robots);
  check('robots.txt allows everything, which is what a public tool wants', /^Allow: \/$/m.test(robots), robots);
}

// ---- write or compare ----
const targets = [['sitemap.xml', sitemap], ['robots.txt', robots]];
if (process.argv.includes('--check')) {
  for (const [name, text] of targets) {
    const path = join(root, name);
    if (!existsSync(path)) { check(`${name} exists`, false, 'missing: run node tests/sitemap.mjs'); continue; }
    const onDisk = readFileSync(path, 'utf8');
    check(`${name} on disk is what the generator produces`, onDisk === text, { disk: onDisk.length, generated: text.length });
  }
  // Regeneration must be a no-op, which is the assertion people leave out. This one re-reads the front
  // door from disk and rebuilds the list, so it tests the generator rather than comparing a string to itself.
  const reread = [...new Set([...readFileSync(join(root, 'index.html'), 'utf8').matchAll(/href="([^"#?]+\.html)"/g)].map((m) => m[1]))].sort();
  const rebuilt = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...([{ loc: SITE, priority: '1.0' }, ...reread.map((page) => ({ loc: SITE + page, lastmod: lastmod(page), priority: '0.8' }))])
      .map((u) => ['  <url>', `    <loc>${u.loc}</loc>`, ...(u.lastmod ? [`    <lastmod>${u.lastmod}</lastmod>`] : []), `    <priority>${u.priority}</priority>`, '  </url>'].join('\n')),
    '</urlset>', ''].join('\n');
  check('regenerating from a second read of the front door produces the same bytes', rebuilt === sitemap, { rebuilt: rebuilt.length, generated: sitemap.length });
  console.log(fails === 0 ? `\nsitemap: ${urls.length} URLs, ${listed.length} listed pages, robots.txt present` : `\nsitemap: ${fails} check(s) failed`);
  process.exit(fails === 0 ? 0 : 1);
} else {
  for (const [name, text] of targets) writeFileSync(join(root, name), text);
  console.log(`sitemap: wrote sitemap.xml (${urls.length} URLs) and robots.txt`);
  if (fails) { console.log(`sitemap: ${fails} assertion(s) failed`); process.exit(1); }
}
