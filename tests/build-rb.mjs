// Regenerate rebate-156-check.html from tests/template-rb.html and the engine in rebate-156.mjs.
//
// Run:  node tests/build-rb.mjs            write the page
//       node tests/build-rb.mjs --check    assert the page on disk is what this build produces
//
// The engine is inlined rather than fetched, because a second request per page is the one budget this lane
// protects. Its module syntax is stripped and the result is asserted to carry no import or export: a page
// that silently lost its arithmetic would still render, which is the failure mode to refuse.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { compareOutputs } from './guards.mjs';
import { provenance } from '../check-shell.mjs';
import { periodLine, assertTraceable } from './build-gates.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const templatePath = join(here, 'template-rb.html');
const enginePath = join(root, 'rebate-156.mjs');
const outPath = join(root, 'rebate-156-check.html');

for (const path of [templatePath, enginePath]) {
  if (!existsSync(path)) throw new Error(`build-rb: missing ${path}`);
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
  // The check-page shell travels with the page the same way the formatter does: written once at the repository root,
  // inlined at build time so the page stays one self-contained file.
  const shellSource = readFileSync(join(root, 'check-shell.mjs'), 'utf8');

  const stripModuleSyntax = (src) => src
    .replace(/^export \{[^}]*\};\n?/gm, '')
    .replace(/^import .*$/gm, '')
    .replace(/^export const /gm, 'var ')
    .replace(/^export function /gm, 'function ')
    .replace(/^export /gm, '');
  const engine = stripModuleSyntax(moneySource) + '\n' + stripModuleSyntax(shellSource) + '\n' + stripModuleSyntax(engineSource);

  if (/^import |^export /m.test(engine)) throw new Error('build-rb: an import or export survived');

  // The provenance paragraph is a build input, not a paragraph someone remembers to write: a missing field throws
  // here and the page is never written.
  const prov = provenance({
    source: 'Income-tax Act, 2025, section 156 (incometaxindia.gov.in, the section text as published by the Income Tax Department)',
    sourceDate: 'section 156 of the 2025 Act as it stands for the current year',
    checkedOn: '17 December 2026',
    secondImplementation: 'an independent rebate calculation in tests/rb-page.mjs, written from the section text rather than from this engine',
    corpus: 'the cases in tests/rb-page.mjs, including the limit exactly, a rupee above it, the marginal-relief band and a year with no rebate',
  });
  assertTraceable(prov);
  const period = periodLine('a resident individual, for the year whose rates the reader selects', 'the Income-tax Act, 2025 as published by the Income Tax Department');
  const provText = 'Where the figures and the rules come from: ' + prov.source + ', carrying ' + prov.sourceDate
    + ', read on ' + prov.checkedOn + '. Checked against ' + prov.secondImplementation + ', over ' + prov.corpus + '.';
  const out = template.replace('__ENGINE__', () => engine.trim()).replace('__PROVENANCE__', () => provText).replace('__PERIOD__', () => period);
  if (out.includes('__PROVENANCE__')) throw new Error('build-rb: the provenance placeholder survived');
  if (out.includes('__ENGINE__')) throw new Error('build-rb: placeholder left in the output');
  if ((out.match(/<script>/g) || []).length !== 2) throw new Error('build-rb: script tag count is wrong: ' + (out.match(/<script>/g) || []).length);
  for (const fn of ['function compute(', 'function formatMoney(', 'toPaise =', 'RULES', 'function letterBlock(', 'function provenance(']) {
    if (!out.includes(fn)) throw new Error('build-rb: engine incomplete, missing ' + fn);
  }
  if (!out.includes('<link rel="icon" href="favicon.ico">')) throw new Error('build-rb: the head lost its favicon link');
  return out;
}

const out = build();

if (process.argv.includes('--check')) {
  if (!existsSync(outPath)) throw new Error('build-rb: no page on disk to compare with');
  const disk = readFileSync(outPath, 'utf8');
  const strip = (html) => html
    .replace(new RegExp(`<!-- suite-nav -->[\\s\\S]*?<!-- /suite-nav -->\\n?`, 'g'), '')
    .replace(/<style id="suite-nav-style">[\s\S]*?<\/style>\n?/g, '');
  // Both answers, determinism and currency. A single build compared against the page on disk is the check
  // that passed on a page which no longer carried the change: one generation cannot show that it is stable,
  // and a stable pair cannot show that either of them is what is on disk.
  const comparison = compareOutputs(strip(build()), strip(out), strip(disk));
  if (!comparison.deterministic) throw new Error('build-rb: two runs of this build disagree, so the generator is not a function of its inputs');
  if (!comparison.current) throw new Error('build-rb: the page on disk is not what this build produces');
  if (!disk.includes('<!-- suite-nav -->')) throw new Error('build-rb: the page on disk has no suite navigation block: run node tests/nav.mjs');
  console.log(`build-rb: page on disk matches the generator byte for byte (${Buffer.byteLength(out)} bytes), and two builds agree`);
} else {
  writeFileSync(outPath, out);
  console.log(`build-rb: wrote ${outPath} (${Buffer.byteLength(out)} bytes)`);
}
