// PAGE ERRORS, AS A COLUMN ON EVERY PAGE RATHER THAN A BY-PRODUCT OF A SUITE THAT HAPPENS TO LOOK.
//
// deposit-maturity-check.html threw a TypeError on the LAST line of every render for weeks - byId('said') on an
// element its markup no longer had - and every visible thing still happened, because everything before the throw was
// done. That is an error that occurs after the observable is complete: no assertion on the output sees it, no visual
// review sees it, and a suite that checks the visible result passes happily. The only instrument that catches it is a
// count of page errors, which costs one listener.
import puppeteer from 'puppeteer-core';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const pages = readdirSync(root).filter((f) => f.endsWith('.html')).sort();
const server = createServer((req, res) => {
  const name = String(req.url || '/').split('?')[0].replace(/^\//, '') || 'index.html';
  try {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(readFileSync(join(root, name)));
  } catch { res.writeHead(404); res.end('not here'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let bad = 0;
const rows = [];
for (const p of pages) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.message || e).slice(0, 120)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + String(m.text()).slice(0, 120)); });
  try {
    await page.goto(`${origin}/${p}`, { waitUntil: 'load', timeout: 15000 });
    await new Promise((r) => setTimeout(r, 60));
  } catch (e) { errors.push('load: ' + String(e.message || e).slice(0, 120)); }
  await page.close();
  if (errors.length) { bad += 1; rows.push([p, errors]); }
}
await browser.close();
server.close();
console.log(`page errors: ${bad} of ${pages.length} page(s) raised anything on load`);
for (const [p, e] of rows) console.log(`  ${p}: ${e.length} -> ${e.slice(0, 3).join(' | ')}`);
process.exit(bad ? 1 : 0);
