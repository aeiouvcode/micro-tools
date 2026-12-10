// What the new front door and the tool-page footer actually do: the search filters as you type,
// the categories are there, the footer and related links render on a tool page, and the page is
// still fast. Writes the two screenshots the report needs.
//
// Run:  node tests/nav-measure.mjs
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0];
  const file = name === '/' ? 'index.html' : name.replace(/^\//, '');
  try {
    const body = readFileSync(join(root, file));
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(body);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain' });
    response.end('not here');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

const page = await browser.newPage();
// The placeholder is the first text a visitor sees in the control that fixes findability, so it
// must fit whole at the narrowest width, measured with the input's own font rather than guessed.
for (const width of [320, 390]) {
  await page.setViewport({ width, height: 900 });
  await page.goto(`${origin}/`, { waitUntil: 'load' });
  const fit = await page.evaluate(() => {
    const input = document.getElementById('q');
    const style = getComputedStyle(input);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    context.font = `${style.fontSize} ${style.fontFamily}`;
    const textWidth = context.measureText(input.placeholder).width;
    const usable = input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    return { placeholder: input.placeholder, textWidth: Math.ceil(textWidth), usable: Math.round(usable), height: document.documentElement.scrollHeight };
  });
  check(`${width}px: the search placeholder fits whole (${fit.textWidth} px of ${fit.usable} px)`, fit.textWidth <= fit.usable, fit);
  console.log(`     ${width}px index height ${fit.height} px`);
}
await page.setViewport({ width: 390, height: 900 });

// ---- the front door ---------------------------------------------------------------------------
await page.goto(`${origin}/`, { waitUntil: 'load' });
const timing = await page.evaluate(() => {
  const nav = performance.getEntriesByType('navigation')[0];
  return { dcl: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd), height: document.documentElement.scrollHeight };
});
console.log(`     index DOMContentLoaded ${timing.dcl} ms, load ${timing.load} ms, page height ${timing.height} px`);
const structure = await page.evaluate(() => ({
  search: Boolean(document.getElementById('q')),
  cats: [...document.querySelectorAll('section.cat h2')].map((h) => h.textContent.trim()),
  cards: document.querySelectorAll('.card').length,
  jumpLinks: document.querySelectorAll('.cats a').length,
  scroll: { w: document.scrollingElement.scrollWidth, c: document.scrollingElement.clientWidth },
}));
check('the front door has a search box', structure.search, structure);
check('five categories with jump links', structure.cats.length === 5 && structure.jumpLinks === 5, structure);
// Pinned deliberately: the front door's card count is a claim, so a page added or dropped
// without this line changing fails here as well as in index-cards.mjs.
check('all 32 cards are still on the front door', structure.cards === 32, structure);
check('no sideways scroll at 390', structure.scroll.w <= structure.scroll.c + 1, structure.scroll);

await page.screenshot({ path: '/downloads/index-nav-390.png' });

// The search filters as you type, and says how many matched.
async function search(term) {
  await page.evaluate((value) => {
    const q = document.getElementById('q');
    q.value = value;
    q.dispatchEvent(new Event('input', { bubbles: true }));
  }, term);
  await new Promise((resolve) => setTimeout(resolve, 60));
  return page.evaluate(() => ({
    visible: [...document.querySelectorAll('.card')].filter((card) => !card.hidden).map((card) => card.getAttribute('href')),
    count: document.getElementById('qcount').textContent.trim(),
    visibleCategories: [...document.querySelectorAll('section.cat')].filter((section) => !section.hidden).length,
  }));
}
const gst = await search('gst');
check('searching "gst" leaves the GST calculator and says so', gst.visible.includes('gst-calculator.html') && gst.visible.length <= 3 && /match/.test(gst.count), gst);
const json = await search('json');
check('searching "json" leaves the three JSON tools', json.visible.length === 3 && json.visible.every((href) => href.includes('json')), json);
const none = await search('zzzz');
check('a search with no match says no tool matches', none.visible.length === 0 && /No tool matches/.test(none.count), none);
const cleared = await search('');
check('clearing the search brings every card back', cleared.visible.length === 32 && cleared.visibleCategories === 5, cleared);

// ---- a tool page ------------------------------------------------------------------------------
await page.goto(`${origin}/age-calculator.html`, { waitUntil: 'load' });
const tool = await page.evaluate(() => {
  const nav = performance.getEntriesByType('navigation')[0];
  const footer = document.querySelector('footer.suite');
  const next = footer ? [...footer.querySelectorAll('.suite-next a')].map((a) => [a.textContent.trim(), a.getAttribute('href')]) : [];
  const back = footer ? footer.querySelector('.suite-line a') : null;
  const box = footer ? footer.getBoundingClientRect() : null;
  return {
    dcl: Math.round(nav.domContentLoadedEventEnd),
    height: document.documentElement.scrollHeight,
    hasFooter: Boolean(footer),
    related: next,
    backHref: back ? back.getAttribute('href') : null,
    backText: back ? back.textContent.trim() : null,
    footerHeight: box ? Math.round(box.height) : 0,
    updated: footer ? /Updated 10 December 2026/.test(footer.textContent) : false,
    scroll: { w: document.scrollingElement.scrollWidth, c: document.scrollingElement.clientWidth },
  };
});
console.log(`     age-calculator DOMContentLoaded ${tool.dcl} ms, page height ${tool.height} px`);
check('a tool page carries the suite footer', tool.hasFooter && tool.footerHeight > 0, tool);
check('the footer links back to the suite', tool.backHref === './' && /Free calculators and tools/.test(tool.backText), tool);
check('the footer carries the last-updated date', tool.updated, tool);
check('the footer offers two or three related tools', tool.related.length >= 2 && tool.related.length <= 3, tool.related);
check('the related links point at real siblings', tool.related.every(([, href]) => href && href.endsWith('.html')), tool.related);
check('no sideways scroll on the tool page at 390', tool.scroll.w <= tool.scroll.c + 1, tool.scroll);

await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await new Promise((resolve) => setTimeout(resolve, 80));
await page.screenshot({ path: '/downloads/tool-footer-390.png' });

await browser.close();
server.close();
console.log(fails === 0 ? 'nav-measure: all checks passed' : `nav-measure: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
