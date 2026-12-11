// The front door: a search box that filters as you type, and the same 30 cards grouped into the
// categories the tool names already imply.
//
// Run:  node tests/index-nav.mjs          rewrite the list section
//       node tests/index-nav.mjs --check  assert the front door carries the current section
//
// The cards themselves are lifted from index.html as they are, so a card's wording stays owned by
// index.html and this script only groups and wraps it. Running it twice changes nothing.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const indexPath = join(root, 'index.html');

const START = '<!-- index-nav -->';
const END = '<!-- /index-nav -->';

// Category membership is read off the pages, not kept here. Each page declares its own
// <meta name="nav" content="...">; this script only fixes the order the categories print in and
// the order of cards inside a category, which is the order they already have on the front door.
// A hand-kept list here is how a new page shipped with a card in index.html and no entry in the
// grouped list: the count check below could not tell a missing card from a stale number.
const CATEGORY_ORDER = ['Money and loans', 'Pay, tax and settlements', 'Text and code', 'Dates and time', 'Everyday'];

function categoryOf(file) {
  try {
    const page = readFileSync(join(root, file), 'utf8');
    const m = page.match(/<meta name="nav" content="([^"]+)"/);
    return m ? m[1] : null;
  } catch { return null; }
}

const STYLE = `<style id="index-nav-style">.find{margin:24px 0 10px}.find label{display:block;font-size:16px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5b6673;margin:0 0 6px}.find input{width:100%;min-height:48px;padding:11px 13px;font:inherit;font-size:16px;border:1px solid #d5d9de;border-radius:11px;background:#fff;color:#27313d}.find input:focus{outline:2px solid #465d8d;outline-offset:2px}.find-count{margin:6px 0 0;font-size:.85rem;color:#5b6673}.cats{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0 4px}.cats a{font-size:.82rem;text-decoration:none;color:#27313d;border:1px solid #d5d9de;border-radius:999px;padding:7px 11px;background:#fff;display:inline-flex;align-items:center;min-height:44px}.cats a:hover,.cats a:focus{border-color:#465d8d}.cat h2{font-size:.95rem;margin:26px 0 0;color:#3a4552;letter-spacing:.02em}[hidden]{display:none!important}
@media(max-width:600px){.card{padding:13px 14px;min-height:0}.card strong{font-size:1rem;margin-bottom:4px}.card span{display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden}.list{gap:9px;margin:12px 0 18px}}</style>`;

const html = readFileSync(indexPath, 'utf8');
const cards = new Map();
for (const match of html.matchAll(/<a class="card" href="([^"]+)"><strong>([\s\S]*?)<\/strong><span>([\s\S]*?)<\/span><\/a>/g)) {
  cards.set(match[1], match[0]);
}
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
// Group the cards in document order, which is the curated adjacency, by the category their page declares.
const grouped = new Map(CATEGORY_ORDER.map((name) => [name, []]));
const unplaced = [];
for (const file of cards.keys()) {
  const cat = categoryOf(file);
  if (!cat) { unplaced.push(file); continue; }
  if (!grouped.has(cat)) grouped.set(cat, []);
  grouped.get(cat).push(file);
}
if (unplaced.length) throw new Error(`index-nav: no <meta name="nav"> category on ${unplaced.join(', ')}`);
const sections = [...grouped.entries()]
  .filter(([, files]) => files.length)
  .map(([name, files]) => `<section class="cat" id="cat-${slug(name)}"><h2>${name}</h2><div class="list">${files.map((file) => cards.get(file)).join('')}</div></section>`);

const section = `${START}
<div class="find">
  <label for="q">Find a tool</label>
  <input type="search" id="q" placeholder="Search ${cards.size} tools: EMI, GST" autocomplete="off" aria-describedby="qcount">
  <p class="find-count" id="qcount" role="status" aria-live="polite"></p>
</div>
<nav class="cats" aria-label="Categories">${[...grouped.entries()].filter(([, files]) => files.length).map(([name]) => `<a href="#cat-${slug(name)}">${name}</a>`).join("")}</nav>
${sections.join('\n')}
<script>
(function(){var q=document.getElementById('q'),c=document.getElementById('qcount');if(!q)return;var cards=[].slice.call(document.querySelectorAll('.card')),secs=[].slice.call(document.querySelectorAll('.cat'));function run(){var v=q.value.trim().toLowerCase(),n=0;cards.forEach(function(a){var hit=!v||(a.textContent||'').toLowerCase().indexOf(v)>-1;a.hidden=!hit;if(hit)n++;});secs.forEach(function(s){s.hidden=![].slice.call(s.querySelectorAll('.card')).some(function(a){return !a.hidden;});});c.textContent=v?(n?n+' tool'+(n===1?'':'s')+' match':'No tool matches '+q.value.trim()):'';}q.addEventListener('input',run);})();
</script>
${END}`;

let out = html.replace(new RegExp(`${START}[\\s\\S]*?${END}\\n?`, 'g'), '');
out = out.replace(/<style id="index-nav-style">[\s\S]*?<\/style>\n?/g, '');
// The old single list, if this is the first run, is what the sections replace; afterwards the
// marker strip above has already removed it, so insertion is anchored on the footer alone.
out = out.replace(/<div class="list">[\s\S]*?<\/div>\n?(?=<footer>)/, '');
out = out.replace('<footer>', `${section}\n<footer>`);
out = out.replace('</head>', `${STYLE}\n</head>`);

if (process.argv.includes('--check')) {
  if (out !== html) {
    console.log('index-nav: the front door does not carry the current search and category section');
    process.exit(1);
  }
  console.log('index-nav: the front door carries the current section');
} else {
  writeFileSync(indexPath, out);
  console.log(`index-nav: wrote ${cards.size} cards into ${[...grouped.values()].filter((f) => f.length).length} categories (${Buffer.byteLength(out)} bytes)`);
}
