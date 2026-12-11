// Regenerate recurring-deposit-maturity-check.html from tests/template-rd.html, settlement.mjs,
// payoff.mjs, deposit.mjs and rd.mjs.
//
// Run:  node tests/build-rd.mjs          write the page
//       node tests/build-rd.mjs --check  regenerate in memory and compare with the file on disk
//
// Only the functions the page calls are lifted, verbatim: the money helpers from settlement.mjs,
// the date helpers and the rate parser from payoff.mjs, and the tax function, the tolerance and the
// verdict rule from deposit.mjs. Those last three are the ones this page shares with the deposit
// page, so the build asserts their text is present in that page too: two pages computing tax at
// source in two slightly different ways is exactly the fork this guards.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { assertDateIdentity } from './date-identity.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const templatePath = join(here, 'template-rd.html');
const outPath = join(root, 'recurring-deposit-maturity-check.html');
const sources = {
  settlement: readFileSync(join(root, 'settlement.mjs'), 'utf8'),
  payoff: readFileSync(join(root, 'payoff.mjs'), 'utf8'),
  deposit: readFileSync(join(root, 'deposit.mjs'), 'utf8'),
  engine: readFileSync(join(root, 'rd.mjs'), 'utf8'),
};
const template = readFileSync(templatePath, 'utf8');
const siblingPage = join(root, 'deposit-maturity-check.html');
const donorPath = join(root, 'move-out-settlement.html');

let font;
const fontPath = join(here, 'fonts', 'aime-400.woff2');
if (existsSync(fontPath)) {
  font = readFileSync(fontPath).toString('base64');
} else {
  const match = /src:url\("data:font\/woff2;base64,([A-Za-z0-9+/=]+)"\)/.exec(readFileSync(donorPath, 'utf8'));
  if (!match) throw new Error('build-rd: no font at tests/fonts/aime-400.woff2 and none to reuse');
  font = match[1];
}

function sliceDeclaration(source, name, kind) {
  const pattern = kind === 'function'
    ? new RegExp(`(^|\\n)(export )?function ${name}\\(`)
    : new RegExp(`(^|\\n)(export )?const ${name} = `);
  const match = pattern.exec(source);
  if (!match) throw new Error(`build-rd: ${kind} ${name} not found`);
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
  throw new Error(`build-rd: could not find the end of ${kind} ${name}`);
}

const PLAN = [
  ['settlement', 'SCALE', 'const'], ['settlement', 'MAX_DECIMALS', 'const'],
  ['settlement', 'parseDecimal', 'function'], ['settlement', 'toMinor', 'function'],
  ['settlement', 'group', 'function'], ['settlement', 'formatMoney', 'function'],
  ['settlement', 'roundFraction', 'function'],
  ['payoff', 'MONTH_NAMES', 'const'], ['payoff', 'dayNumber', 'function'],
  ['payoff', 'monthLabel', 'function'], ['payoff', 'rateMicroOf', 'function'],
  ['deposit', 'TOLERANCE_PAISE', 'const'], ['deposit', 'tdsPaise', 'function'], ['deposit', 'verdictFor', 'function'],
];

const lifted = PLAN.map(([file, name, kind]) => {
  const text = sliceDeclaration(sources[file], name, kind);
  if (sources[file].indexOf(text) === -1) throw new Error(`build-rd: ${name} is not a verbatim slice of ${file}.mjs`);
  return { file, name, kind, text };
});

// The shared tax, tolerance and verdict text must be the same text the deposit page carries.
if (existsSync(siblingPage)) {
  const sibling = readFileSync(siblingPage, 'utf8');
  for (const item of lifted.filter((entry) => entry.file === 'deposit')) {
    const bare = item.text.replace(/^export /, '');
    if (!sibling.includes(bare)) throw new Error(`build-rd: ${item.name} in deposit-maturity-check.html is not this text: the two deposit pages have forked`);
  }
}

const strip = (source) => source
  .replace(/^import[\s\S]*?from '[^']+';\n/gm, '')
  .replace(/^export \{[^}]*\};\n/gm, '')
  .replace(/^export /gm, '')
  .replace(/\/\*\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*\n/gm, '')
  .replace(/\n{2,}/g, '\n')
  .trim();

const engine = `${lifted.map((item) => item.text.replace(/^export /, '')).join('\n')}\n\n${strip(sources.engine)}`;
if (/^import |^export /m.test(engine)) throw new Error('build-rd: an import or export survived');
for (const name of [...PLAN.map(([, name]) => name), 'checkRecurringDeposit', 'rdStatementText', 'instalmentValue', 'instalmentValueSimple', 'rdTotals', 'conventionFor']) {
  const count = (engine.match(new RegExp(`(function|const) ${name}[ (=]`, 'g')) || []).length;
  if (count !== 1) throw new Error(`build-rd: ${name} is defined ${count} times, expected exactly 1`);
}

const out = template.replace('__FONT_B64__', () => font).replace('__ENGINE__', () => engine);
if (out.includes('__FONT_B64__') || out.includes('__ENGINE__')) throw new Error('build-rd: placeholder left in the output');
const scripts = (out.match(/<script>/g) || []).length;
if (scripts !== 2) throw new Error('build-rd: script tag count is wrong: ' + scripts);
for (const fn of ['function checkRecurringDeposit(', 'function rdStatementText(', 'function verdictFor(', 'function tdsPaise(', 'function rateMicroOf(', 'function formatMoney(', 'function dayNumber(', 'function monthLabel(', 'function instalmentValue(']) {
  if (!out.includes(fn)) throw new Error('build-rd: engine incomplete, missing ' + fn);
}
if (!out.includes('<link rel="icon" href="favicon.ico">')) throw new Error('build-rd: the head lost its favicon link');

if (existsSync(siblingPage)) {
  assertDateIdentity(sources.payoff, {
    'deposit-maturity-check.html': readFileSync(siblingPage, 'utf8'),
    'recurring-deposit-maturity-check.html': out,
  });
}

if (process.argv.includes('--check')) {
  if (!existsSync(outPath)) throw new Error('build-rd: no page on disk to compare with');
  const disk = readFileSync(outPath, 'utf8');
  const NAV_START = '<!-- suite-nav -->';
  const NAV_END = '<!-- /suite-nav -->';
  const hasNav = disk.includes(NAV_START) && disk.includes(NAV_END);
  const hasStyle = disk.includes('<style id="suite-nav-style">');
  const stripped = disk
    .replace(new RegExp(`${NAV_START}[\\s\\S]*?${NAV_END}\\n?`, 'g'), '')
    .replace(/<style id="suite-nav-style">[\s\S]*?<\/style>\n?/g, '');
  if (stripped !== out) throw new Error('build-rd: the page on disk is not what the generator produces');
  if (!hasNav) throw new Error('build-rd: the page on disk has no suite navigation block: run node tests/nav.mjs');
  if (!hasStyle) throw new Error('build-rd: the page on disk has no suite-nav-style element: run node tests/nav.mjs');
  console.log(`build-rd: page on disk matches the generator byte for byte (${Buffer.byteLength(out)} bytes), with the nav block and its style present`);
} else {
  writeFileSync(outPath, out);
  console.log(`build-rd: wrote ${outPath} (${Buffer.byteLength(out)} bytes, engine ${Buffer.byteLength(engine)} bytes)`);
}
