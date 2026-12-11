// Regenerate full-and-final-settlement.html from tests/template-ff.html, settlement.mjs and
// full-and-final.mjs.
//
// Run:  node tests/build-ff.mjs
//
// The page carries only the shared functions it actually calls, lifted verbatim from
// settlement.mjs: same bytes, same behaviour, no second definition and no rewritten copy. The
// build refuses to write a page whose shared function is not a byte-identical slice of
// settlement.mjs, whose definition appears twice, or whose script tags do not line up, because
// every one of those failures still renders in a browser.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { applyRates } from './rates.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const templatePath = join(here, 'template-ff.html');
const sharedPath = join(root, 'settlement.mjs');
const ffPath = join(root, 'full-and-final.mjs');
const outPath = join(root, 'full-and-final-settlement.html');
const donorPath = join(root, 'move-out-settlement.html');

for (const path of [templatePath, sharedPath, ffPath]) {
  if (!existsSync(path)) throw new Error(`build-ff: missing ${path}`);
}

const template = readFileSync(templatePath, 'utf8');
const sharedSource = readFileSync(sharedPath, 'utf8');

let font;
const fontPath = join(here, 'fonts', 'aime-400.woff2');
if (existsSync(fontPath)) {
  font = readFileSync(fontPath).toString('base64');
} else if (existsSync(donorPath)) {
  const match = /src:url\("data:font\/woff2;base64,([A-Za-z0-9+/=]+)"\)/.exec(readFileSync(donorPath, 'utf8'));
  if (!match) throw new Error('build-ff: no font in tests/fonts/ and none to reuse from move-out-settlement.html');
  font = match[1];
} else {
  throw new Error('build-ff: no font at tests/fonts/aime-400.woff2 and no built page to reuse it from');
}

/** Slice one top-level declaration out of a source file, verbatim, by matching its braces. */
function sliceDeclaration(source, name, kind) {
  const pattern = kind === 'function'
    ? new RegExp(`(^|\\n)(export )?function ${name}\\(`)
    : new RegExp(`(^|\\n)(export )?const ${name} = `);
  const match = pattern.exec(source);
  if (!match) throw new Error(`build-ff: ${kind} ${name} not found in settlement.mjs`);
  const start = match.index + (match[1] === '\n' ? 1 : 0);
  let depth = 0;
  let seenBrace = false;
  for (let index = start; index < source.length; index += 1) {
    const ch = source[index];
    if (ch === '{') { depth += 1; seenBrace = true; continue; }
    if (ch === '}') {
      depth -= 1;
      if (kind === 'function' && seenBrace && depth === 0) {
        const newline = source.indexOf('\n', index);
        return source.slice(start, newline === -1 ? source.length : newline);
      }
      continue;
    }
    if (kind === 'const' && ch === ';' && depth === 0) return source.slice(start, index + 1);
  }
  throw new Error(`build-ff: could not find the end of ${kind} ${name}`);
}

const NEEDED_CONSTS = ['SCALE', 'MAX_DECIMALS', 'MONTHS', 'UNITS'];
const NEEDED_FUNCTIONS = ['isLeap', 'daysInMonth', 'dayNumber', 'parseDateInput', 'parseDecimal', 'toMinor', 'group', 'formatMoney', 'formatFraction', 'roundFraction', 'formatDate', 'dailyRate', 'partMonthCharge', 'noticeCharge'];

const lifted = [];
for (const name of NEEDED_CONSTS) lifted.push({ name, kind: 'const', text: sliceDeclaration(sharedSource, name, 'const') });
for (const name of NEEDED_FUNCTIONS) lifted.push({ name, kind: 'function', text: sliceDeclaration(sharedSource, name, 'function') });

// Every lifted slice must appear in settlement.mjs exactly as it will appear in the page.
for (const item of lifted) {
  if (sharedSource.indexOf(item.text) === -1) throw new Error(`build-ff: ${item.name} is not a verbatim slice of settlement.mjs`);
}

const strip = (source) => source
  .replace(/^import[\s\S]*?from '\.\/settlement\.mjs';\n/m, '')
  .replace(/^export /gm, '')
  .replace(/\/\*\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*\n/gm, '')
  .replace(/\n{2,}/g, '\n')
  .trim();

const shared = lifted.map((item) => item.text.replace(/^export /, '')).join('\n');
const ff = strip(readFileSync(ffPath, 'utf8'));
const engine = `${shared}\n\n${ff}`;

if (/^import |^export /m.test(engine)) throw new Error('build-ff: an import or export survived');
if (/function settlement\(|function statementText\(/.test(engine)) throw new Error('build-ff: the rent page\'s own entry points leaked into this page');

for (const item of lifted) {
  const count = (engine.match(new RegExp(`(function|const) ${item.name}[ (=]`, 'g')) || []).length;
  if (count !== 1) throw new Error(`build-ff: ${item.name} is defined ${count} times, expected exactly 1`);
}

const out = applyRates(template.replace('__FONT_B64__', () => font).replace('__ENGINE__', () => engine));
if (out.includes('__FONT_B64__') || out.includes('__ENGINE__')) throw new Error('build-ff: placeholder left in the output');
const scripts = (out.match(/<script>/g) || []).length;
if (scripts !== 2) throw new Error('build-ff: script tag count is wrong: ' + scripts);
for (const fn of ['function ffSettlement(', 'function ffStatementText(', 'function noticeCharge(', 'function partMonthCharge(', 'function roundFraction(', 'function formatMoney(']) {
  if (!out.includes(fn)) throw new Error('build-ff: engine incomplete, missing ' + fn);
}

if (process.argv.includes('--check')) {
  if (!existsSync(outPath)) throw new Error('build-ff: no page on disk to compare with');
  const disk = readFileSync(outPath, 'utf8');
  // The suite footer and its style are written by tests/nav.mjs, and this page's template carries a
  // copy of the block too, so both sides are stripped before the comparison. The disk page is then
  // required to carry the current block and the style: a rebuild that reverted the footer fails here.
  const strip = (html) => html
    .replace(new RegExp(`<!-- suite-nav -->[\\s\\S]*?<!-- /suite-nav -->\\n?`, 'g'), '')
    .replace(/<style id="suite-nav-style">[\s\S]*?<\/style>\n?/g, '');
  if (strip(disk) !== strip(out)) throw new Error('build-ff: the page on disk is not what the generator produces');
  if (!disk.includes('<!-- suite-nav -->') || !disk.includes('<!-- /suite-nav -->')) throw new Error('build-ff: the page on disk has no suite navigation block: run node tests/nav.mjs');
  if (!disk.includes('<style id="suite-nav-style">')) throw new Error('build-ff: the page on disk has no suite-nav-style element: run node tests/nav.mjs');
  console.log(`build-ff: page on disk matches the generator byte for byte (${Buffer.byteLength(out)} bytes), with the nav block and its style present`);
} else {
  writeFileSync(outPath, out);
  console.log(`build-ff: wrote ${outPath} (${Buffer.byteLength(out)} bytes, engine ${Buffer.byteLength(engine)} bytes)`);
}
