// Regenerate invoice-cash-now.html from tests/template-invoice.html and invoice-cash.mjs.
//
// Run:  node tests/build-invoice-cash.mjs          write the page
//       node tests/build-invoice-cash.mjs --check  compare with the file on disk
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const template = readFileSync(join(here, 'template-invoice.html'), 'utf8');
const engineSource = readFileSync(join(root, 'invoice-cash.mjs'), 'utf8');
const strip = (source) => source
  .replace(/^export const /gm, 'const ')
  .replace(/^export function /gm, 'function ')
  .replace(/^export \{[\s\S]*?\};\n/gm, '');
const engine = strip(engineSource);
if (/^export /m.test(engine)) throw new Error('build-invoice: an export survived');
for (const name of ['compare', 'verdictText', 'cautionText', 'statementText', 'readInput', 'formatMoney', 'cashTodayText']) {
  const count = (engine.match(new RegExp(`(function|const) ${name}[ (=]`, 'g')) || []).length;
  if (count !== 1) throw new Error(`build-invoice: ${name} is defined ${count} times, expected exactly 1`);
}
const out = template.replace('__ENGINE__', () => engine);
if (out.includes('__ENGINE__')) throw new Error('build-invoice: placeholder left in the output');
const target = join(root, 'invoice-cash-now.html');
const stripNav = (html) => html
  .replace(new RegExp(`<!-- suite-nav -->[\\s\\S]*?<!-- /suite-nav -->\\n?`, 'g'), '')
  .replace(/<style id="suite-nav-style">[\s\S]*?<\/style>\n?/g, '');
if (process.argv.includes('--check')) {
  const onDisk = readFileSync(target, 'utf8');
  if (stripNav(onDisk) !== stripNav(out)) { console.error('build-invoice --check: the page on disk is not what the template and engine produce'); process.exit(1); }
  if (!onDisk.includes('<!-- suite-nav -->') || !onDisk.includes('<style id="suite-nav-style">')) { console.error('build-invoice --check: the page on disk has no suite navigation: run node tests/nav.mjs'); process.exit(1); }
  console.log('build-invoice --check: the page matches the template and the engine, with the nav block present');
} else {
  writeFileSync(target, out);
  console.log(`build-invoice: wrote ${target} (${out.length} bytes)`);
}
