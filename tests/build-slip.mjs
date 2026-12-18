// Regenerate salary-slip-check.html from tests/template-slip.html and salary-slip.mjs.
//
// Run:  node tests/build-slip.mjs          write the page
//       node tests/build-slip.mjs --check  compare with the file on disk
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const template = readFileSync(join(here, 'template-slip.html'), 'utf8');
const engineSource = readFileSync(join(root, 'salary-slip.mjs'), 'utf8');
// The professional-tax table travels with the page the same way the engine does: written once at the repository
// root, inlined at build time, so the page stays one self-contained file and there is no second copy of a rate.
const ptSource = readFileSync(join(root, 'professional-tax.mjs'), 'utf8');
const strip = (source) => source
  .replace(/^export const /gm, 'const ')
  .replace(/^export function /gm, 'function ')
  .replace(/^export \{[\s\S]*?\};\n/gm, '')
  .replace(/^import .*$/gm, '');
const engine = strip(ptSource) + '\n' + strip(engineSource);
if (/^export /m.test(engine)) throw new Error('build-slip: an export survived');
for (const name of ['checkSlip', 'statementText', 'slipMessage', 'formatMoney', 'professionalTax', 'STATES']) {
  const count = (engine.match(new RegExp(`(function|const) ${name}[ (=]`, 'g')) || []).length;
  if (count !== 1) throw new Error(`build-slip: ${name} is defined ${count} times, expected exactly 1`);
}
// Two modules inlined into one page share a namespace, and a duplicate `const` is a syntax error that takes the
// whole script down: the page renders, the form works, and every computed figure is silently missing because the
// script never ran. That is exactly what happened when the professional-tax module arrived with its own `toPaise`
// beside the engine's. So the declarations are counted before the page is written.
const declared = {};
for (const m of engine.matchAll(/^(?:function|const|let|var)\s+([A-Za-z_$][\w$]*)/gm)) {
  declared[m[1]] = (declared[m[1]] || 0) + 1;
}
const clashes = Object.keys(declared).filter((name) => declared[name] > 1);
if (clashes.length) throw new Error('build-slip: two inlined modules declare the same name: ' + clashes.join(', '));

const out = template.replace('__ENGINE__', () => engine);
if (out.includes('__ENGINE__')) throw new Error('build-slip: placeholder left in the output');
const target = join(root, 'salary-slip-check.html');
// The suite footer and its style are written by tests/nav.mjs. Both sides are stripped before the
// comparison, and the disk page is then required to carry them: a rebuild cannot silently drop the footer.
const stripNav = (html) => html
  .replace(new RegExp(`<!-- suite-nav -->[\\s\\S]*?<!-- /suite-nav -->\\n?`, 'g'), '')
  .replace(/<style id="suite-nav-style">[\s\S]*?<\/style>\n?/g, '');
if (process.argv.includes('--check')) {
  const onDisk = readFileSync(target, 'utf8');
  if (stripNav(onDisk) !== stripNav(out)) { console.error('build-slip --check: the page on disk is not what the template and engine produce'); process.exit(1); }
  if (!onDisk.includes('<!-- suite-nav -->') || !onDisk.includes('<style id="suite-nav-style">')) { console.error('build-slip --check: the page on disk has no suite navigation: run node tests/nav.mjs'); process.exit(1); }
  console.log('build-slip --check: the page matches the template and the engine, with the nav block present');
} else {
  writeFileSync(target, out);
  console.log(`build-slip: wrote ${target} (${out.length} bytes)`);
}
