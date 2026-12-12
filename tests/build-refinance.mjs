// Regenerate loan-refinance-break-even.html from tests/template-refinance.html and refinance.mjs.
//
// Run:  node tests/build-refinance.mjs          write the page
//       node tests/build-refinance.mjs --check  compare with the file on disk
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const template = readFileSync(join(here, 'template-refinance.html'), 'utf8');
const engineSource = readFileSync(join(root, 'refinance.mjs'), 'utf8');
const strip = (source) => source
  .replace(/^export const /gm, 'const ')
  .replace(/^export function /gm, 'function ')
  .replace(/^export \{[\s\S]*?\};\n/gm, '');
const engine = strip(engineSource);
if (/^export /m.test(engine)) throw new Error('build-refinance: an export survived');
for (const name of ['refinance', 'verdictText', 'cautionText', 'statementText', 'readInput', 'formatMoney']) {
  const count = (engine.match(new RegExp(`(function|const) ${name}[ (=]`, 'g')) || []).length;
  if (count !== 1) throw new Error(`build-refinance: ${name} is defined ${count} times, expected exactly 1`);
}
const out = template.replace('__ENGINE__', () => engine);
if (out.includes('__ENGINE__')) throw new Error('build-refinance: placeholder left in the output');
const target = join(root, 'loan-refinance-break-even.html');
const stripNav = (html) => html
  .replace(new RegExp(`<!-- suite-nav -->[\\s\\S]*?<!-- /suite-nav -->\\n?`, 'g'), '')
  .replace(/<style id="suite-nav-style">[\s\S]*?<\/style>\n?/g, '');
if (process.argv.includes('--check')) {
  const onDisk = readFileSync(target, 'utf8');
  if (stripNav(onDisk) !== stripNav(out)) { console.error('build-refinance --check: the page on disk is not what the template and engine produce'); process.exit(1); }
  if (!onDisk.includes('<!-- suite-nav -->') || !onDisk.includes('<style id="suite-nav-style">')) { console.error('build-refinance --check: the page on disk has no suite navigation: run node tests/nav.mjs'); process.exit(1); }
  console.log('build-refinance --check: the page matches the template and the engine, with the nav block present');
} else {
  writeFileSync(target, out);
  console.log(`build-refinance: wrote ${target} (${out.length} bytes)`);
}
