// No placeholder, option or label is clipped at the widths the pages are read at.
//
// Run:  node tests/no-clipped-text.mjs
//
// Why this exists: the 1280 desk layout narrowed the form column, and a placeholder that fitted a 720px
// column stopped fitting a 408px one - "leave empty if it states none" rendered as "leave empty if it states
// non". Main caught it in a frame, the second time in one night that narrowing a control cut its text: the
// HRA city select had already lost its fourth city the same way. A placeholder cut off is worse than none,
// because the reader sees a broken sentence and cannot tell what it said.
//
// The measure is the element's own: the drawn text against the box it is drawn in, with padding and the
// select's arrow taken off. A label is measured against the block it wraps, and wraps rather than clipping,
// so only placeholders and select options are asserted here.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0].replace(/^\//, '');
  const file = join(ROOT, name);
  if (!name || !existsSync(file)) { response.writeHead(404); response.end('not here'); return; }
  response.writeHead(200, { 'content-type': name.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
  response.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

// The four set pages at the two designed widths and at 320, which nobody designed for. Main's point: two
// widths both chosen by the same designer will not find what a width nobody looked at finds, and 320 is the
// narrowest thing a phone will give you - where every clipping defect in this fleet has eventually appeared.
const PAGES = ['gratuity-check.html', 'notice-period-recovery.html', 'rent-receipt-hra-check.html', 'loan-schedule-check.html'];
const WIDTHS = [320, 412, 1280];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let failures = 0;
for (const width of WIDTHS) {
  for (const name of PAGES) {
    const page = await browser.newPage();
    await page.setViewport({ width, height: 900 });
    await page.goto(`${origin}/${name}`, { waitUntil: 'load' });
    await new Promise((resolve) => setTimeout(resolve, 150));
    const clipped = await page.evaluate(() => {
      const out = [];
      const measure = (text, font) => {
        const probe = document.createElement('span');
        probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${font}`;
        probe.textContent = text;
        document.body.appendChild(probe);
        const width = probe.getBoundingClientRect().width;
        probe.remove();
        return width;
      };
      for (const el of document.querySelectorAll('input[placeholder],textarea[placeholder]')) {
        const cs = getComputedStyle(el);
        const available = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        const needed = measure(el.placeholder, cs.font);
        if (needed > available + 0.5) out.push(`placeholder "${el.placeholder}" needs ${Math.round(needed)}px in ${Math.round(available)}px on #${el.id}`);
      }
      for (const el of document.querySelectorAll('select')) {
        const cs = getComputedStyle(el);
        const option = el.options[el.selectedIndex];
        const available = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 24;
        const needed = measure(option ? option.text : '', cs.font);
        if (needed > available + 0.5) out.push(`option "${option ? option.text : ''}" needs ${Math.round(needed)}px in ${Math.round(available)}px on #${el.id}`);
      }
      return out;
    });
    if (clipped.length) { failures += 1; console.log(`FAIL  ${name} at ${width}`); for (const line of clipped) console.log(`        ${line}`); }
    else console.log(`ok    ${name} at ${width}: no placeholder or option is clipped`);
    await page.close();
  }
}
await browser.close();
server.close();
console.log(failures === 0 ? '\nno-clipped-text: every placeholder and option fits the box it is drawn in' : `\nno-clipped-text: ${failures} page/width pair(s) clip their own text`);
process.exit(failures === 0 ? 0 : 1);
