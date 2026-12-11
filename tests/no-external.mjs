// Every page must load with no request off its own origin.
//
// Run:  node tests/no-external.mjs
//
// This is the property the whole fleet is built on: open a page, and nothing leaves the machine
// except the page itself. It is easy to break by accident (a font, a CDN copy of a library, a
// tracker someone adds "just for now"), and until it is measured it is only an assertion.
//
// Two ways this gate fails:
//   - any page requests a URL whose origin is not the local test server
//   - fewer pages were checked than expected, so a run where nothing loaded cannot pass
import { createServer } from 'node:http';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const EXPECTED_PAGES = Number(process.env.EXPECTED_PAGES || 38);

const pages = readdirSync(ROOT).filter((name) => extname(name) === '.html').sort();

const TYPES = { '.html': 'text/html; charset=utf-8', '.ico': 'image/x-icon', '.css': 'text/css', '.js': 'text/javascript' };
const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0].replace(/^\//, '') || 'index.html';
  const file = join(ROOT, name);
  if (!file.startsWith(ROOT) || !existsSync(file)) {
    response.writeHead(404, { 'content-type': 'text/plain' });
    response.end('not here');
    return;
  }
  response.writeHead(200, { 'content-type': TYPES[extname(name)] || 'application/octet-stream' });
  response.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 393, height: 900 });

const offenders = [];
let checked = 0;

for (const name of pages) {
  const offOrigin = [];
  const onRequest = (request) => {
    const url = request.url();
    if (url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('about:')) return;
    offOrigin.push(url);
  };
  page.on('request', onRequest);
  await page.goto(`${origin}/${name}`, { waitUntil: 'load', timeout: 30000 }).catch(() => {});
  await new Promise((resolve) => setTimeout(resolve, 250));   // let anything deferred fire
  page.off('request', onRequest);
  checked += 1;
  if (offOrigin.length) offenders.push({ page: name, urls: offOrigin });
}

await browser.close();
server.close();

for (const item of offenders) console.log(`FAIL ${item.page} requests ${item.urls.join(', ')}`);
console.log(`${checked} pages loaded, ${offenders.length} made a request off their own origin`);

if (checked < EXPECTED_PAGES) {
  console.log(`only ${checked} of ${EXPECTED_PAGES} pages were loaded`);
  process.exit(1);
}
process.exit(offenders.length === 0 ? 0 : 1);
