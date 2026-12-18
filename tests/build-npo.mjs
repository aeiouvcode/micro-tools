// Regenerate notice-payout.html from tests/template-npo.html and the engine in notice-payout.mjs.
//
// Run:  node tests/build-npo.mjs            write the page
//       node tests/build-npo.mjs --check    assert the page on disk is what this build produces
//
// The engine is inlined rather than fetched, because a second request per page is the one budget this lane
// protects. Its module syntax is stripped and the result is asserted to carry no import or export: a page
// that silently lost its arithmetic would still render, which is the failure mode to refuse.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { compareOutputs } from './guards.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const templatePath = join(here, 'template-npo.html');
const enginePath = join(root, 'notice-payout.mjs');
const outPath = join(root, 'notice-payout.html');

for (const path of [templatePath, enginePath]) {
  if (!existsSync(path)) throw new Error(`build-npo: missing ${path}`);
}

// A build is a function of the files on disk, read fresh each time, so calling it twice is a real
// determinism check rather than a comparison of a string with itself.
function build() {
  const template = readFileSync(templatePath, 'utf8');
  const engineSource = readFileSync(enginePath, 'utf8');
  // The engine imports the one money formatter, so the page has to carry that module too. It is inlined ahead of the
  // engine and its export and import lines are stripped the same way: the page stays self-contained, and what it
  // ships is the function that was written once in money.mjs.
  const moneySource = readFileSync(join(root, 'money.mjs'), 'utf8');

  const stripModuleSyntax = (src) => src
    .replace(/^export \{[^}]*\};\n?/gm, '')
    .replace(/^import .*$/gm, '')
    .replace(/^export const /gm, 'var ')
    .replace(/^export function /gm, 'function ')
    .replace(/^export /gm, '');
  const engine = stripModuleSyntax(moneySource) + '\n' + stripModuleSyntax(engineSource);

  if (/^import |^export /m.test(engine)) throw new Error('build-npo: an import or export survived');

  const out = template.replace('__ENGINE__', () => engine.trim());
  if (out.includes('__ENGINE__')) throw new Error('build-npo: placeholder left in the output');
  if ((out.match(/<script>/g) || []).length !== 2) throw new Error('build-npo: script tag count is wrong: ' + (out.match(/<script>/g) || []).length);
  for (const fn of ['function noticePayout(', 'function directionSentence(', 'function formatMoney(', 'function toPaise(', 'function toDayCount(']) {
    if (!out.includes(fn)) throw new Error('build-npo: engine incomplete, missing ' + fn);
  }
  if (!out.includes('<link rel="icon" href="favicon.ico">')) throw new Error('build-npo: the head lost its favicon link');
  return out;
}

const out = build();

if (process.argv.includes('--check')) {
  if (!existsSync(outPath)) throw new Error('build-npo: no page on disk to compare with');
  const disk = readFileSync(outPath, 'utf8');
  const strip = (html) => html
    .replace(new RegExp(`<!-- suite-nav -->[\\s\\S]*?<!-- /suite-nav -->\\n?`, 'g'), '')
    .replace(/<style id="suite-nav-style">[\s\S]*?<\/style>\n?/g, '');
  // Both answers, determinism and currency. A single build compared against the page on disk is the check
  // that passed on a page which no longer carried the change: one generation cannot show that it is stable,
  // and a stable pair cannot show that either of them is what is on disk.
  const comparison = compareOutputs(strip(build()), strip(out), strip(disk));
  if (!comparison.deterministic) throw new Error('build-npo: two runs of this build disagree, so the generator is not a function of its inputs');
  if (!comparison.current) throw new Error('build-npo: the page on disk is not what this build produces');
  if (!disk.includes('<!-- suite-nav -->')) throw new Error('build-npo: the page on disk has no suite navigation block: run node tests/nav.mjs');
  console.log(`build-npo: page on disk matches the generator byte for byte (${Buffer.byteLength(out)} bytes), and two builds agree`);
} else {
  writeFileSync(outPath, out);
  console.log(`build-npo: wrote ${outPath} (${Buffer.byteLength(out)} bytes)`);
}
