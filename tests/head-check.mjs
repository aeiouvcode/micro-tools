// Every page's head names its own page.
//
// Run:  node tests/head-check.mjs
//       node tests/head-check.mjs --report     list every page and what its head says
//
// Why this exists: the loan schedule page went live on 16 December with an electricity bill's head - its
// title read "slabs, fixed charges and duty against the printed total", its meta description described a
// bill, its canonical URL pointed at electricity-bill-check.html and its JSON-LD called the app
// "Electricity bill check" in the UtilitiesApplication category. The body was right, every suite passed,
// and the defect was invisible to all of them because nothing in this tree asserted the head. A title is
// what a search result and a browser tab say the page is, so a wrong one is a wrong statement about the
// tool, made in the place a reader sees before they see anything else.
//
// The test is not "the title mentions the right words" - that is a phrase check and it passes on a page
// that names a different tool with a similar subject. It is that the head's own identifiers point at THIS
// file: the canonical URL's last segment must be this page's filename, and the structured data's url must
// match it, and the structured data's name must be a name the title supports.
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const REPORT = process.argv.includes('--report');
const SITE = 'https://aeiouvcode.github.io/micro-tools/';

// Pages whose head deliberately names another URL, with the reason. Each entry is a decision on record, not
// a silencer: the suite prints the exception it applied so a reader can disagree with it.
const EXCEPTIONS = {
  'index.html': 'the front door IS the site root, so its canonical is the bare site URL and its structured data url with it',
  'hra-exemption.html': 'a retired page: its canonical points at the page that replaced it, which is what a tombstone should say',
  'fleet.html': 'the fleet index is a page about the other sites, not a tool, and it carries no description because it is not offered as one'
};

const pages = readdirSync(ROOT).filter((name) => name.endsWith('.html')).sort();
let failures = 0;
const findings = [];

for (const page of pages) {
  const html = readFileSync(join(ROOT, page), 'utf8');
  const head = html.slice(0, html.indexOf('</head>'));
  const problems = [];

  const title = (head.match(/<title>([\s\S]*?)<\/title>/) || [])[1];
  if (!title) problems.push('no <title>');

  // The canonical URL, when there is one, must end in this page's own filename.
  const canonical = (head.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
  if (canonical) {
    const target = canonical.split('/').pop().split('?')[0];
    const isRoot = canonical.replace(/\/$/, '') === SITE.replace(/\/$/, '');
    if (target !== page && !isRoot) problems.push(`canonical points at ${target}, not ${page}`);
  }

  // Structured data, when there is any, must be about this page too.
  for (const block of head.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g) || []) {
    let data;
    try { data = JSON.parse(block.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '')); }
    catch (error) { problems.push(`structured data does not parse: ${error.message}`); continue; }
    const url = data.url || '';
    const urlIsRoot = url && url.replace(/\/$/, '') === SITE.replace(/\/$/, '');
    if (url && !urlIsRoot && url.split('/').pop().split('?')[0] !== page) problems.push(`structured data url points at ${url.split('/').pop()}`);
    if (data.name && title) {
      // A name that shares no word with the title is a name for a different tool.
      const words = (text) => new Set(String(text).toLowerCase().match(/[a-z]{4,}/g) || []);
      const titleWords = words(title);
      const nameWords = [...words(data.name)];
      const shared = nameWords.filter((word) => titleWords.has(word));
      if (nameWords.length && !shared.length) problems.push(`structured data name "${data.name}" shares no word with the title`);
    }
  }

  // The description is the other sentence a search result shows, so it is asserted to exist and to be about
  // this page's subject by the same shared-word test.
  const description = (head.match(/<meta name="description" content="([^"]*)"/) || [])[1];
  if (!description) problems.push('no meta description');
  else if (title && !((String(description).toLowerCase().match(/[a-z]{4,}/g) || []).some((word) => title.toLowerCase().includes(word)))) {
    problems.push('the meta description shares no word with the title');
  }

  // The footer's tool count must equal the cards on the front door, because that is the number a reader can
  // count. It is generated from the hub's cards by tests/nav.mjs; this asserts the generated number against the
  // front door itself rather than trusting the generator, because a number in copy that nothing verifies is the
  // same class of defect as a page carrying another page's head.
  const footerCount = (html.match(/\u00b7 (\d+) tools/) || [])[1];
  if (footerCount) {
    const hubHtml = readFileSync(join(ROOT, 'index.html'), 'utf8');
    const cards = (hubHtml.match(/<a class="card" href="[^"]+\.html"|<li><a href="[^"]+\.html"/g) || []).length;
    if (Number(footerCount) !== cards) problems.push(`the footer says ${footerCount} tools and the front door lists ${cards} cards`);
  }

  if (REPORT) console.log(`${page.padEnd(38)} ${(title || '').slice(0, 60)}`);
  if (problems.length && EXCEPTIONS[page]) {
    console.log(`ok    ${page}: ${EXCEPTIONS[page]}`);
    continue;
  }
  if (problems.length) { failures += 1; findings.push({ page, problems }); }
}

if (findings.length) {
  console.log(`\n${findings.length} of ${pages.length} pages have a head that does not name their own page:`);
  for (const { page, problems } of findings) {
    console.log(`  ${page}`);
    for (const problem of problems) console.log(`    - ${problem}`);
  }
} else {
  console.log(`\n${pages.length} pages: every head names its own page`);
}
console.log(failures === 0 ? 'head-check: clean' : `head-check: ${failures} page(s) carry another page's head`);
process.exit(failures === 0 ? 0 : 1);
