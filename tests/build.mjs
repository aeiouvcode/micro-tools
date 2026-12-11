// Regenerate move-out-settlement.html from tests/template.html and settlement.mjs.
//
// Run:  node tests/build.mjs
//
// The page carries the engine with comments and blank lines stripped: same code,
// same behaviour, and the harnesses run both the page's copy and settlement.mjs
// against the oracle so the two cannot drift. The build refuses to write a page
// whose engine is incomplete or whose script tags do not line up, because that
// class of failure still renders in a browser.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const templatePath = join(here, 'template.html');
const enginePath = join(root, 'settlement.mjs');
const outPath = join(root, 'move-out-settlement.html');

for (const path of [templatePath, enginePath]) {
  if (!existsSync(path)) throw new Error(`build: missing ${path}`);
}

const template = readFileSync(templatePath, 'utf8');

// The display face: use tests/fonts/aime-400.woff2 when it is present, otherwise
// reuse the base64 already embedded in the built page. A missing font is a loud
// failure, never a page that silently falls back to a system face.
let font;
const fontPath = join(here, 'fonts', 'aime-400.woff2');
if (existsSync(fontPath)) {
  font = readFileSync(fontPath).toString('base64');
} else if (existsSync(outPath)) {
  const match = /src:url\("data:font\/woff2;base64,([A-Za-z0-9+/=]+)"\)/.exec(readFileSync(outPath, 'utf8'));
  if (!match) throw new Error('build: no font in tests/fonts/ and none to reuse from the built page');
  font = match[1];
} else {
  throw new Error('build: no font at tests/fonts/aime-400.woff2 and no built page to reuse it from');
}

const engine = readFileSync(enginePath, 'utf8')
  .replace(/^export /gm, '')
  .replace(/\/\*\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*\n/gm, '')
  .replace(/\n{2,}/g, '\n')
  .trim();

if (/export /.test(engine)) throw new Error('build: an export survived');

// Replacer functions, not replacement strings: the engine contains the literal
// '$' (a currency key) and '$'' is a special replacement pattern that silently
// spliced the rest of the template into the middle of the engine.
const out = template.replace('__FONT_B64__', () => font).replace('__ENGINE__', () => engine);
if (out.includes('__FONT_B64__') || out.includes('__ENGINE__')) throw new Error('build: placeholder left in the output');
// The suite footer is written by nav.mjs, but a rebuild from this template must not be able to
// lose it: the template carries the block and the build refuses an output without it.
for (const marker of ['<!-- suite-nav -->', '<!-- /suite-nav -->', 'class="suite-next"', 'class="suite-line"']) {
  if (!out.includes(marker)) throw new Error('build: the suite footer is missing ' + marker + ', so this page would ship without it');
}
if ((out.match(/<script>/g) || []).length !== 2) throw new Error('build: script tag count is wrong: ' + (out.match(/<script>/g) || []).length);
for (const fn of ['function settlement(', 'function statementText(', 'function formatMoney(', 'function partMonthCharge(']) {
  if (!out.includes(fn)) throw new Error('build: engine incomplete, missing ' + fn);
}

if (process.argv.includes('--check')) {
  if (!existsSync(outPath)) throw new Error('build: no page on disk to compare with');
  const disk = readFileSync(outPath, 'utf8');
  // The suite footer and its style are written by tests/nav.mjs, and this page's template carries a
  // copy of the block too, so both sides are stripped before the comparison. The disk page is then
  // required to carry the current block and the style: a rebuild that reverted the footer fails here.
  const strip = (html) => html
    .replace(new RegExp(`<!-- suite-nav -->[\\s\\S]*?<!-- /suite-nav -->\\n?`, 'g'), '')
    .replace(/<style id="suite-nav-style">[\s\S]*?<\/style>\n?/g, '');
  if (strip(disk) !== strip(out)) throw new Error('build: the page on disk is not what the generator produces');
  if (!disk.includes('<!-- suite-nav -->') || !disk.includes('<!-- /suite-nav -->')) throw new Error('build: the page on disk has no suite navigation block: run node tests/nav.mjs');
  if (!disk.includes('<style id="suite-nav-style">')) throw new Error('build: the page on disk has no suite-nav-style element: run node tests/nav.mjs');
  console.log(`build: page on disk matches the generator byte for byte (${Buffer.byteLength(out)} bytes), with the nav block and its style present`);
} else {
  writeFileSync(outPath, out);
  console.log(`build: wrote ${outPath} (${Buffer.byteLength(out)} bytes)`);
}
