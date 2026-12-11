// Regenerate loan-payoff-quote-check.html from tests/template-lq.html, settlement.mjs,
// emi.mjs and payoff.mjs.
//
// Run:  node tests/build-lq.mjs          write the page
//       node tests/build-lq.mjs --check  regenerate in memory and compare with the file on disk
//
// The page carries only the shared functions it calls, lifted verbatim: the money helpers from
// settlement.mjs (the same bytes the move-out and full-and-final pages use, so rupee grouping and
// rounding cannot drift between them) and the one EMI formula from emi.mjs, which is the text
// emi-prepayment.html already carries. The build refuses to write a page whose lifted function is
// not a byte-identical slice of its source, whose definition appears twice, or whose script tags
// do not line up, because every one of those failures still renders in a browser.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const templatePath = join(here, 'template-lq.html');
const sharedPath = join(root, 'settlement.mjs');
const emiPath = join(root, 'emi.mjs');
const enginePath = join(root, 'payoff.mjs');
const outPath = join(root, 'loan-payoff-quote-check.html');
const donorPath = join(root, 'move-out-settlement.html');
const siblingEmiPath = join(root, 'emi-prepayment.html');

for (const path of [templatePath, sharedPath, emiPath, enginePath]) {
  if (!existsSync(path)) throw new Error(`build-lq: missing ${path}`);
}

const template = readFileSync(templatePath, 'utf8');
const sharedSource = readFileSync(sharedPath, 'utf8');
const emiSource = readFileSync(emiPath, 'utf8');

let font;
const fontPath = join(here, 'fonts', 'aime-400.woff2');
if (existsSync(fontPath)) {
  font = readFileSync(fontPath).toString('base64');
} else if (existsSync(donorPath)) {
  const match = /src:url\("data:font\/woff2;base64,([A-Za-z0-9+/=]+)"\)/.exec(readFileSync(donorPath, 'utf8'));
  if (!match) throw new Error('build-lq: no font in tests/fonts/ and none to reuse from move-out-settlement.html');
  font = match[1];
} else {
  throw new Error('build-lq: no font at tests/fonts/aime-400.woff2 and no built page to reuse it from');
}

/** Slice one top-level declaration out of a source file, verbatim, by matching its braces. */
function sliceDeclaration(source, name, kind) {
  const pattern = kind === 'function'
    ? new RegExp(`(^|\\n)(export )?function ${name}\\(`)
    : new RegExp(`(^|\\n)(export )?const ${name} = `);
  const match = pattern.exec(source);
  if (!match) throw new Error(`build-lq: ${kind} ${name} not found`);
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
  throw new Error(`build-lq: could not find the end of ${kind} ${name}`);
}

const NEEDED_CONSTS = ['SCALE', 'MAX_DECIMALS'];
const NEEDED_FUNCTIONS = ['parseDecimal', 'toMinor', 'group', 'formatMoney', 'roundFraction'];

const lifted = [];
for (const name of NEEDED_CONSTS) lifted.push({ name, kind: 'const', text: sliceDeclaration(sharedSource, name, 'const') });
for (const name of NEEDED_FUNCTIONS) lifted.push({ name, kind: 'function', text: sliceDeclaration(sharedSource, name, 'function') });

for (const item of lifted) {
  if (sharedSource.indexOf(item.text) === -1) throw new Error(`build-lq: ${item.name} is not a verbatim slice of settlement.mjs`);
}

const emiText = sliceDeclaration(emiSource, 'emiFor', 'function');
if (emiSource.indexOf(emiText) === -1) throw new Error('build-lq: emiFor is not a verbatim slice of emi.mjs');
// The page carries the bare declaration; the sibling page has no export keyword either.
const emiBare = emiText.replace(/^export /, '');
if (existsSync(siblingEmiPath)) {
  const sibling = readFileSync(siblingEmiPath, 'utf8');
  if (sibling.indexOf(emiBare) === -1) {
    throw new Error('build-lq: emi-prepayment.html no longer carries the same emiFor text: the fleet has forked its EMI formula');
  }
}

const strip = (source) => source
  .replace(/^import[\s\S]*?from '[^']+';\n/gm, '')
  .replace(/^export /gm, '')
  .replace(/\/\*\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*\n/gm, '')
  .replace(/\n{2,}/g, '\n')
  .trim();

const shared = lifted.map((item) => item.text.replace(/^export /, '')).join('\n');
const engine = `${shared}\n${emiBare}\n\n${strip(readFileSync(enginePath, 'utf8'))}`;

if (/^import |^export /m.test(engine)) throw new Error('build-lq: an import or export survived');
if (/function settlement\(|function statementText\(result, options/.test(engine)) throw new Error('build-lq: another page\'s entry points leaked in');

for (const name of [...NEEDED_CONSTS, ...NEEDED_FUNCTIONS, 'emiFor']) {
  const count = (engine.match(new RegExp(`(function|const) ${name}[ (=]`, 'g')) || []).length;
  if (count !== 1) throw new Error(`build-lq: ${name} is defined ${count} times, expected exactly 1`);
}

const out = template.replace('__FONT_B64__', () => font).replace('__ENGINE__', () => engine);
if (out.includes('__FONT_B64__') || out.includes('__ENGINE__')) throw new Error('build-lq: placeholder left in the output');
const scripts = (out.match(/<script>/g) || []).length;
if (scripts !== 2) throw new Error('build-lq: script tag count is wrong: ' + scripts);
for (const fn of ['function checkQuote(', 'function schedule(', 'function statementText(', 'function verdictFor(', 'function rateMicroOf(', 'function formatMoney(', 'function emiFor(']) {
  if (!out.includes(fn)) throw new Error('build-lq: engine incomplete, missing ' + fn);
}
if (!out.includes('<link rel="icon" href="favicon.ico">')) throw new Error('build-lq: the head lost its favicon link');

if (process.argv.includes('--check')) {
  if (!existsSync(outPath)) throw new Error('build-lq: no page on disk to compare with');
  const disk = readFileSync(outPath, 'utf8');
  // The suite navigation block and its style are written by tests/nav.mjs after the build, so they are
  // not the generator's to reproduce. They are stripped for the comparison and required to be present:
  // a page that lost its footer, or kept the footer and lost the style, fails here rather than passing.
  const NAV_START = '<!-- suite-nav -->';
  const NAV_END = '<!-- /suite-nav -->';
  const STYLE_OPEN = '<style id="suite-nav-style">';
  const hasNav = disk.includes(NAV_START) && disk.includes(NAV_END);
  const hasStyle = disk.includes(STYLE_OPEN);
  const stripped = disk
    .replace(new RegExp(`${NAV_START}[\\s\\S]*?${NAV_END}\\n?`, 'g'), '')
    .replace(/<style id="suite-nav-style">[\s\S]*?<\/style>\n?/g, '');
  if (stripped !== out) throw new Error('build-lq: the page on disk is not what the generator produces');
  if (!hasNav) throw new Error('build-lq: the page on disk has no suite navigation block: run node tests/nav.mjs');
  if (!hasStyle) throw new Error('build-lq: the page on disk has no suite-nav-style element: run node tests/nav.mjs');
  console.log(`build-lq: page on disk matches the generator byte for byte (${Buffer.byteLength(out)} bytes), with the nav block and its style present`);
} else {
  writeFileSync(outPath, out);
  console.log(`build-lq: wrote ${outPath} (${Buffer.byteLength(out)} bytes, engine ${Buffer.byteLength(engine)} bytes)`);
}
