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

const CATEGORIES = [
  ['Money and loans', ['compound-interest.html', 'emi-calculator.html', 'emi-prepayment.html', 'loan-effective-rate.html', 'loan-payoff-quote-check.html', 'deposit-maturity-check.html', 'recurring-deposit-maturity-check.html', 'sip-calculator.html', 'swp-planner.html', 'xirr-cagr.html']],
  ['Pay, tax and settlements', ['in-hand-salary-manual.html', 'hra-exemption.html', 'india-income-tax-ay2026-27.html', 'gst-calculator.html', 'full-and-final-settlement.html', 'move-out-settlement.html', 'household-split.html', 'rent-proration.html', 'payslip-deduction-check.html', 'csv-money-reconciliation.html']],
  ['Text and code', ['json-formatter.html', 'json-pointer.html', 'json-schema-validator.html', 'base64-tool.html', 'myers-diff.html', 'word-counter.html']],
  ['Dates and time', ['age-calculator.html', 'working-days-custom.html', 'cron-next-runs.html']],
  ['Everyday', ['bmi-calculator.html', 'percentage-calculator.html', 'unit-converter.html', 'check-digit.html', 'password-generator.html', 'electricity-bill-check.html']],
];

const STYLE = `<style id="index-nav-style">.find{margin:24px 0 10px}.find label{display:block;font-size:.82rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5b6673;margin:0 0 6px}.find input{width:100%;min-height:48px;padding:11px 13px;font:inherit;font-size:16px;border:1px solid #d5d9de;border-radius:11px;background:#fff;color:#27313d}.find input:focus{outline:2px solid #465d8d;outline-offset:2px}.find-count{margin:6px 0 0;font-size:.85rem;color:#5b6673}.cats{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0 4px}.cats a{font-size:.82rem;text-decoration:none;color:#27313d;border:1px solid #d5d9de;border-radius:999px;padding:7px 11px;background:#fff;display:inline-flex;align-items:center;min-height:44px}.cats a:hover,.cats a:focus{border-color:#465d8d}.cat h2{font-size:.95rem;margin:26px 0 0;color:#3a4552;letter-spacing:.02em}[hidden]{display:none!important}
@media(max-width:600px){.card{padding:13px 14px;min-height:0}.card strong{font-size:1rem;margin-bottom:4px}.card span{display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden}.list{gap:9px;margin:12px 0 18px}}</style>`;

const html = readFileSync(indexPath, 'utf8');
const cards = new Map();
for (const match of html.matchAll(/<a class="card" href="([^"]+)"><strong>([\s\S]*?)<\/strong><span>([\s\S]*?)<\/span><\/a>/g)) {
  cards.set(match[1], match[0]);
}
// The expected count is derived from the categories rather than typed as a constant: a constant
// here had gone stale at 30 while the page carried 32, so it could not tell a missing card from a
// number nobody had updated. A card in no category is now what this catches.
const expectedCards = CATEGORIES.reduce((n, c) => n + c[1].length, 0);
if (cards.size !== expectedCards) throw new Error(`index-nav: found ${cards.size} cards, the categories list ${expectedCards}`);

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const placed = new Set();
const sections = CATEGORIES.map(([name, files]) => {
  const inner = files.map((file) => {
    if (!cards.has(file)) throw new Error(`index-nav: no card for ${file}`);
    placed.add(file);
    return cards.get(file);
  }).join('');
  return `<section class="cat" id="cat-${slug(name)}"><h2>${name}</h2><div class="list">${inner}</div></section>`;
});
const missing = [...cards.keys()].filter((file) => !placed.has(file));
if (missing.length) throw new Error(`index-nav: cards not in a category: ${missing.join(', ')}`);

const section = `${START}
<div class="find">
  <label for="q">Find a tool</label>
  <input type="search" id="q" placeholder="Search ${cards.size} tools: EMI, GST" autocomplete="off" aria-describedby="qcount">
  <p class="find-count" id="qcount" role="status" aria-live="polite"></p>
</div>
<nav class="cats" aria-label="Categories">${CATEGORIES.map(([name]) => `<a href="#cat-${slug(name)}">${name}</a>`).join('')}</nav>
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
  console.log(`index-nav: wrote ${cards.size} cards into ${CATEGORIES.length} categories (${Buffer.byteLength(out)} bytes)`);
}
