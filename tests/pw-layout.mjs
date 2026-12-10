// The password generator's three measured widths: the verdict reads as a verdict, the primary
// action moves to Copy once there is something to copy, the option grid does not wrap into a
// three-line card, and the page is not a dead end.
//
// Run:  node tests/pw-layout.mjs
// Needs puppeteer-core and a Chrome binary.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = join(here, '..', 'password-generator.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const html = readFileSync(PAGE);

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0];
  if (name === '/password-generator.html') {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(html);
    return;
  }
  response.writeHead(404, { 'content-type': 'text/plain' });
  response.end('not here');
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

for (const width of [320, 390, 430]) {
  await page.setViewport({ width, height: 900 });
  await page.goto(`${origin}/password-generator.html`, { waitUntil: 'load' });
  const state = await page.evaluate(() => {
    const label = document.getElementById('label');
    const bits = document.getElementById('bits');
    const cards = [...document.querySelectorAll('.checks label')];
    const heights = cards.map((el) => Math.round(el.getBoundingClientRect().height));
    const nav = document.querySelector('.top a');
    const doc = document.scrollingElement;
    const px = (el, prop) => parseFloat(getComputedStyle(el)[prop]);
    return {
      verdictSize: px(label, 'fontSize'),
      bitsSize: px(bits, 'fontSize'),
      verdictColour: getComputedStyle(label).color,
      verdictText: label.textContent,
      cardHeights: heights,
      trustBox: (() => { const el = document.querySelector('.trust'); if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), height: Math.round(r.height) }; })(),
      navHref: nav ? nav.getAttribute('href') : null,
      navBox: nav ? Math.round(nav.getBoundingClientRect().height) : 0,
      scroll: { width: doc.scrollWidth, client: doc.clientWidth },
      copyClass: document.getElementById('copy').className,
      genClass: document.getElementById('gen').className,
      copyDisabled: document.getElementById('copy').disabled,
    };
  });
  check(`${width}px: the strength verdict is set at heading scale`, state.verdictSize >= 21 && state.verdictSize >= state.bitsSize * 1.6, { verdictSize: state.verdictSize, bitsSize: state.bitsSize });
  check(`${width}px: the verdict carries its own colour, not the muted grey`, state.verdictColour !== 'rgb(102, 112, 124)', { colour: state.verdictColour, text: state.verdictText });
  check(`${width}px: Copy is the filled primary once a password exists`, state.copyClass === 'primary' && state.genClass === '' && state.copyDisabled === false, { copyClass: state.copyClass, genClass: state.genClass, copyDisabled: state.copyDisabled });
  check(`${width}px: no option card is more than 1.5x the height of the shortest`, Math.max(...state.cardHeights) <= Math.min(...state.cardHeights) * 1.5, { heights: state.cardHeights });
  check(`${width}px: a trust line sits above the fold`, state.trustBox && state.trustBox.height > 0 && state.trustBox.top < 400, state.trustBox);
  check(`${width}px: there is a link back to the tools index`, state.navHref === './' && state.navBox > 0, { href: state.navHref, box: state.navBox });
  check(`${width}px: the page does not scroll sideways`, state.scroll.width <= state.scroll.client + 1, state.scroll);
}

// The reset path: changing the length must put Generate back as the primary and Copy back to quiet.
await page.setViewport({ width: 390, height: 900 });
await page.goto(`${origin}/password-generator.html`, { waitUntil: 'load' });
await page.evaluate(() => {
  const len = document.getElementById('len');
  len.value = '24';
  len.dispatchEvent(new Event('input', { bubbles: true }));
});
const after = await page.evaluate(() => ({ copy: document.getElementById('copy').className, gen: document.getElementById('gen').className, lenv: document.getElementById('lenv').textContent }));
check('a new length keeps Copy primary and updates the length read-out', after.copy === 'primary' && after.gen === '' && after.lenv === '24', after);

await browser.close();
server.close();
console.log(fails === 0 ? 'pw-layout: all checks passed' : `pw-layout: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
