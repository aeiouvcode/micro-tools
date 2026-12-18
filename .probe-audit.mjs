import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import puppeteer from 'puppeteer-core';
const ROOT = '/tmp/pkg';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' };
const server = createServer((q, s) => {
  const p = join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!existsSync(p)) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' });
  s.end(readFileSync(p));
});
await new Promise(r => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}/`;
const b = await puppeteer.launch({ executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await b.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.goto(base + 'hospital-bill-check.html', { waitUntil: 'load' });
const out = await page.evaluate(() => {
  const el = document.querySelector('.line .head');
  const before = getComputedStyle(el).display + ' | ' + getComputedStyle(el).justifyContent;
  let target = null;
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) {
      if (rule.selectorText && rule.selectorText.trim() === '.line .head') target = rule;
    }
  }
  if (!target) return { before, found: false };
  const saved = target.style.cssText;
  target.style.cssText = '';
  const after = getComputedStyle(el).display + ' | ' + getComputedStyle(el).justifyContent;
  const rules = [...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r) => r.selectorText && r.selectorText.includes('.line .head')).map((r) => r.selectorText + ' => ' + r.style.cssText.slice(0, 60));
  target.style.cssText = saved;
  return { before, after, found: true, rules };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
server.close();
