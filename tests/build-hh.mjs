// Regenerate household-split.html from tests/template-hh.html and household.mjs.
//
// Run:  node tests/build-hh.mjs          (writes the page)
//       node tests/build-hh.mjs --check  (exits non-zero if the built page differs from the one on disk)
//
// The engine is embedded with comments and blank lines stripped: same code, same behaviour, and the
// harnesses run both the page's copy and household.mjs so the two cannot drift. The build refuses a
// page whose engine is incomplete or whose script tags do not line up, because that class of failure
// still renders in a browser.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const templatePath = join(here, 'template-hh.html');
const enginePath = join(root, 'household.mjs');
const outPath = join(root, 'household-split.html');
const check = process.argv.includes('--check');

for (const path of [templatePath, enginePath]) {
  if (!existsSync(path)) throw new Error(`build-hh: missing ${path}`);
}

const template = readFileSync(templatePath, 'utf8');

let font;
const fontPath = join(here, 'fonts', 'aime-400.woff2');
if (existsSync(fontPath)) {
  font = readFileSync(fontPath).toString('base64');
} else {
  // The suite's display face is embedded in every page already; reuse the same bytes so this page
  // matches the others instead of falling back to a system face.
  const donor = [outPath, join(root, 'move-out-settlement.html')].find((p) => existsSync(p));
  const match = donor && /src:url\("data:font\/woff2;base64,([A-Za-z0-9+/=]+)"\)/.exec(readFileSync(donor, 'utf8'));
  if (!match) throw new Error('build-hh: no font at tests/fonts/aime-400.woff2 and none to reuse from a built page');
  font = match[1];
}

// The engine imports the one money formatter, so the page carries that module too: inlined ahead of the engine and
// stripped the same way, and its import line removed so the page stays a classic script with no module syntax.
// The parentheses matter: without them the chain binds to the second operand only and the engine's own export
// lines survive, which is how this patch first failed.
const engine = (readFileSync(enginePath, 'utf8') + '\n' + readFileSync(join(root, 'money.mjs'), 'utf8'))
  .replace(/^import .*$/gm, '')
  .replace(/^export /gm, '')
  .replace(/\/\*\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*\n/gm, '')
  .replace(/\n{2,}/g, '\n')
  .trim();

if (/export /.test(engine)) throw new Error('build-hh: an export survived');

const out = template.replace('__FONT_B64__', () => font).replace('__ENGINE__', () => engine);
if (out.includes('__FONT_B64__') || out.includes('__ENGINE__')) throw new Error('build-hh: placeholder left in the output');
for (const marker of ['<!-- suite-nav -->', '<!-- /suite-nav -->', 'class="suite-next"', 'class="suite-line"']) {
  if (!out.includes(marker)) throw new Error('build-hh: the suite footer is missing ' + marker + ', so this page would ship without it');
}
if ((out.match(/<script>/g) || []).length !== 2) throw new Error('build-hh: script tag count is wrong: ' + (out.match(/<script>/g) || []).length);
for (const fn of ['function computeHousehold(', 'function statementText(', 'function householdText(', 'function formatMoney(', 'function driftSentence(', 'function unreconciledSentence(']) {
  if (!out.includes(fn)) throw new Error('build-hh: engine incomplete, missing ' + fn);
}

// The page is build output plus the nav block, and nav.mjs runs after the build by design. The
// identity is therefore the two together: this check proves the template and engine reproduce
// everything except the nav block, and `nav.mjs --check` proves the block itself is current. Comparing
// raw bytes here would fail on every correctly built page, which is how a guard gets switched off.
const stripNav = (html) => html
  .replace(/<!-- suite-nav -->[\s\S]*?<!-- \/suite-nav -->\n?/g, '')
  .replace(/<style id="suite-nav-style">[\s\S]*?<\/style>\n?/g, '');

if (check) {
  const current = existsSync(outPath) ? readFileSync(outPath, 'utf8') : '';
  if (stripNav(current) !== stripNav(out)) {
    console.error(`build-hh: the page on disk differs from the template and engine (${Buffer.byteLength(out)} would be written, ${Buffer.byteLength(current)} on disk, compared with the nav block set aside)`);
    process.exit(1);
  }
  console.log(`build-hh: the page on disk is byte for byte what this build produces, once the nav block is set aside (${Buffer.byteLength(out)} built, ${Buffer.byteLength(current)} on disk)`);
} else {
  writeFileSync(outPath, out);
  console.log(`build-hh: wrote ${outPath} (${Buffer.byteLength(out)} bytes)`);
}
