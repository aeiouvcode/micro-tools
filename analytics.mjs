// Analytics is a build-time decision, not a page edit. This file is the only thing that would ever
// put a counter on a page, it does nothing until analytics.json says enabled, and with the flag off
// its output is byte-identical to its input. No account, no site code, no token exists in this repo.
//
//   node analytics.mjs --check                 fail if the tree disagrees with the flag
//   node analytics.mjs --out DIR               write the pages as they would be built
//
// Config (analytics.json):
//   { "enabled": false, "provider": "goatcounter" | "cloudflare", "site": "", "token": "" }
//
// The two snippets are the ones their own documentation shows, unmodified, so that whoever reads this
// later can compare against the vendor's page rather than against my transcription of it.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export const MARKERS = ['data-goatcounter', 'cloudflareinsights.com/beacon'];

export function snippetFor(config) {
  if (!config || !config.enabled) return '';
  if (config.provider === 'goatcounter') {
    if (!config.site) throw new Error('goatcounter needs a site code; refusing to build an empty one');
    return `<script data-goatcounter="https://${config.site}.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>`;
  }
  if (config.provider === 'cloudflare') {
    if (!config.token) throw new Error('cloudflare needs a beacon token; refusing to build an empty one');
    return `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${config.token}"}'></script>`;
  }
  throw new Error('unknown analytics provider: ' + config.provider);
}

export function applyTo(html, config) {
  const snippet = snippetFor(config);
  if (!snippet) return { html, changed: false };
  for (const marker of MARKERS) {
    if (html.includes(marker)) throw new Error('this page already carries a counter; refusing to add a second');
  }
  const at = html.lastIndexOf('</body>');
  if (at < 0) throw new Error('no </body> to put the snippet before');
  return { html: html.slice(0, at) + snippet + html.slice(at), changed: true };
}

const pagesIn = (dir) => readdirSync(dir).filter((name) => extname(name) === '.html').sort();

function main() {
  const argv = process.argv.slice(2);
  const flag = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
  const configPath = join(here, 'analytics.json');
  const config = existsSync(configPath) ? JSON.parse(readFileSync(configPath, 'utf8')) : { enabled: false };
  const pages = pagesIn(here);

  if (argv.includes('--check')) {
    // The flag and the tree must agree. A page carrying a counter while the flag says off is the
    // failure this catches: it means someone edited a page by hand and the flag is now a lie.
    const carrying = pages.filter((name) => {
      const html = readFileSync(join(here, name), 'utf8');
      return MARKERS.some((marker) => html.includes(marker));
    });
    if (config.enabled && carrying.length !== pages.length) {
      console.log(`flag is on but ${pages.length - carrying.length} of ${pages.length} pages carry no counter`);
      process.exit(1);
    }
    if (!config.enabled && carrying.length > 0) {
      console.log(`flag is off but ${carrying.length} pages carry a counter: ${carrying.join(', ')}`);
      process.exit(1);
    }
    console.log(`analytics flag ${config.enabled ? 'on' : 'off'}; ${pages.length} pages agree with it`);
    return;
  }

  const out = flag('--out');
  if (!out) {
    console.log(`analytics flag ${config.enabled ? 'on' : 'off'}; ${pages.length} pages; pass --out DIR to build or --check to verify`);
    return;
  }
  mkdirSync(out, { recursive: true });
  let changed = 0;
  for (const name of pages) {
    const source = readFileSync(join(here, name), 'utf8');
    const { html, changed: did } = applyTo(source, config);
    if (did) changed += 1;
    writeFileSync(join(out, name), html);
  }
  console.log(`${pages.length} pages written to ${out}, ${changed} carry a counter`);
}

if (process.argv[1] && process.argv[1].endsWith('analytics.mjs')) main();
