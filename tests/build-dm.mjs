// Regenerate deposit-maturity-check.html from tests/template-dm.html, settlement.mjs, payoff.mjs
// and deposit.mjs.
//
// Run:  node tests/build-dm.mjs          write the page
//       node tests/build-dm.mjs --check  regenerate in memory and compare with the file on disk
//
// The page carries only the shared functions it calls, lifted verbatim: the money helpers from
// settlement.mjs (the same bytes the other money pages carry, so rupee grouping and rounding
// cannot drift between them), and the date helpers from payoff.mjs, which the fork check then
// requires to be identical in both generated pages. The build refuses to write a page whose
// lifted function is not a byte-identical slice of its source, whose definition appears twice, or
// whose script tags do not line up, because every one of those failures still renders in a browser.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { assertDateIdentity } from './date-identity.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const templatePath = join(here, 'template-dm.html');
const sharedPath = join(root, 'settlement.mjs');
const enginePath = join(root, 'deposit.mjs');
const payoffPath = join(root, 'payoff.mjs');
const outPath = join(root, 'deposit-maturity-check.html');
const siblingPath = join(root, 'loan-payoff-quote-check.html');
const donorPath = join(root, 'move-out-settlement.html');

for (const path of [templatePath, sharedPath, enginePath, payoffPath]) {
  if (!existsSync(path)) throw new Error(`build-dm: missing ${path}`);
}

const template = readFileSync(templatePath, 'utf8');
const sharedSource = readFileSync(sharedPath, 'utf8');
const payoffSource = readFileSync(payoffPath, 'utf8');

let font;
const fontPath = join(here, 'fonts', 'aime-400.woff2');
if (existsSync(fontPath)) {
  font = readFileSync(fontPath).toString('base64');
} else if (existsSync(donorPath)) {
  const match = /src:url\("data:font\/woff2;base64,([A-Za-z0-9+/=]+)"\)/.exec(readFileSync(donorPath, 'utf8'));
  if (!match) throw new Error('build-dm: no font in tests/fonts/ and none to reuse from move-out-settlement.html');
  font = match[1];
} else {
  throw new Error('build-dm: no font at tests/fonts/aime-400.woff2 and no built page to reuse it from');
}

/** Slice one top-level declaration out of a source file, verbatim, by matching its braces. */
function sliceDeclaration(source, name, kind) {
  const pattern = kind === 'function'
    ? new RegExp(`(^|\\n)(export )?function ${name}\\(`)
    : new RegExp(`(^|\\n)(export )?const ${name} = `);
  const match = pattern.exec(source);
  if (!match) throw new Error(`build-dm: ${kind} ${name} not found`);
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
  throw new Error(`build-dm: could not find the end of ${kind} ${name}`);
}

const MONEY_CONSTS = ['SCALE', 'MAX_DECIMALS'];
const MONEY_FUNCTIONS = ['parseDecimal', 'toMinor', 'group', 'formatMoney', 'roundFraction'];
const DATE_CONSTS = ['MONTH_NAMES'];
const DATE_FUNCTIONS = ['dayNumber', 'monthLabel'];
const RATE_FUNCTIONS = ['rateMicroOf'];

const lifted = [];
for (const name of MONEY_CONSTS) lifted.push({ name, kind: 'const', text: sliceDeclaration(sharedSource, name, 'const'), from: 'settlement.mjs', source: sharedSource });
for (const name of MONEY_FUNCTIONS) lifted.push({ name, kind: 'function', text: sliceDeclaration(sharedSource, name, 'function'), from: 'settlement.mjs', source: sharedSource });
for (const name of DATE_CONSTS) lifted.push({ name, kind: 'const', text: sliceDeclaration(payoffSource, name, 'const'), from: 'payoff.mjs', source: payoffSource });
for (const name of DATE_FUNCTIONS) lifted.push({ name, kind: 'function', text: sliceDeclaration(payoffSource, name, 'function'), from: 'payoff.mjs', source: payoffSource });
for (const name of RATE_FUNCTIONS) lifted.push({ name, kind: 'function', text: sliceDeclaration(payoffSource, name, 'function'), from: 'payoff.mjs', source: payoffSource });

for (const item of lifted) {
  if (item.source.indexOf(item.text) === -1) throw new Error(`build-dm: ${item.name} is not a verbatim slice of ${item.from}`);
}

const strip = (source) => source
  .replace(/^import[\s\S]*?from '[^']+';\n/gm, '')
  .replace(/^export \{[^}]*\};\n/gm, '')
  .replace(/^export /gm, '')
  .replace(/\/\*\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*\n/gm, '')
  .replace(/\n{2,}/g, '\n')
  .trim();

const shared = lifted.map((item) => item.text.replace(/^export /, '')).join('\n');
const engine = `${shared}\n\n${strip(readFileSync(enginePath, 'utf8'))}`;

if (/^import |^export /m.test(engine)) throw new Error('build-dm: an import or export survived');

for (const name of [...MONEY_CONSTS, ...MONEY_FUNCTIONS, ...DATE_CONSTS, ...DATE_FUNCTIONS, ...RATE_FUNCTIONS, 'checkDeposit', 'statementText', 'quarterGrowth', 'valuePerQuarter', 'valueAtMaturityOnly', 'tdsPaise', 'verdictFor']) {
  const count = (engine.match(new RegExp(`(function|const) ${name}[ (=]`, 'g')) || []).length;
  if (count !== 1) throw new Error(`build-dm: ${name} is defined ${count} times, expected exactly 1`);
}

const out = template.replace('__FONT_B64__', () => font).replace('__ENGINE__', () => engine);
if (out.includes('__FONT_B64__') || out.includes('__ENGINE__')) throw new Error('build-dm: placeholder left in the output');
const scripts = (out.match(/<script>/g) || []).length;
if (scripts !== 2) throw new Error('build-dm: script tag count is wrong: ' + scripts);
for (const fn of ['function checkDeposit(', 'function statementText(', 'function verdictFor(', 'function rateMicroOf(', 'function formatMoney(', 'function dayNumber(', 'function monthLabel(']) {
  if (!out.includes(fn)) throw new Error('build-dm: engine incomplete, missing ' + fn);
}
if (!out.includes('<link rel="icon" href="favicon.ico">')) throw new Error('build-dm: the head lost its favicon link');

// The fork guard: the date helpers in this page must be the same text as in the payoff page.
if (existsSync(siblingPath)) {
  assertDateIdentity(payoffSource, { 'loan-payoff-quote-check.html': readFileSync(siblingPath, 'utf8'), 'deposit-maturity-check.html': out });
}

if (process.argv.includes('--check')) {
  if (!existsSync(outPath)) throw new Error('build-dm: no page on disk to compare with');
  const disk = readFileSync(outPath, 'utf8');
  // The suite navigation block is written by tests/nav.mjs after the build, so it is not the
  // generator's to reproduce. It is stripped for the comparison and required to be present: a
  // page that lost its footer fails here rather than passing quietly.
  const NAV_START = '<!-- suite-nav -->';
  const NAV_END = '<!-- /suite-nav -->';
  const hasNav = disk.includes(NAV_START) && disk.includes(NAV_END);
  const hasStyle = disk.includes('<style id="suite-nav-style">');
  const stripped = disk
    .replace(new RegExp(`${NAV_START}[\\s\\S]*?${NAV_END}\\n?`, 'g'), '')
    .replace(/<style id="suite-nav-style">[\s\S]*?<\/style>\n?/g, '');
  if (stripped !== out) throw new Error('build-dm: the page on disk is not what the generator produces');
  if (!hasNav) throw new Error('build-dm: the page on disk has no suite navigation block: run node tests/nav.mjs');
  if (!hasStyle) throw new Error('build-dm: the page on disk has no suite-nav-style element: run node tests/nav.mjs');
  console.log(`build-dm: page on disk matches the generator byte for byte (${Buffer.byteLength(out)} bytes), with the nav block and its style present`);
} else {
  writeFileSync(outPath, out);
  console.log(`build-dm: wrote ${outPath} (${Buffer.byteLength(out)} bytes, engine ${Buffer.byteLength(engine)} bytes)`);
}
