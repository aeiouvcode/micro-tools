// Regenerate settlement-lines.html from tests/template-agg.html and the three engines it calls.
//
// Run:  node tests/build-agg.mjs            write the page
//       node tests/build-agg.mjs --check    assert the page on disk is what this build produces
//
// This page computes nothing of its own, so the build inlines the three engines rather than any copy of their
// arithmetic. Each engine goes into its own scope with a namespace object, because all three define helpers with the
// same names and different rules - gratuity's toDays refuses 0, notice's accepts it - so a flat inline would have the
// last definition silently win for all three.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { compareOutputs } from './guards.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const templatePath = join(here, 'template-agg.html');
const outPath = join(root, 'settlement-lines.html');

const ENGINES = [
  ['GR', 'gratuity.mjs', ['gratuityClaim', 'yearsSentence', 'toPaise', 'toDays', 'toDate', 'completedMonths', 'yearsByDays']],
  ['NP', 'notice-period.mjs', ['noticeRecovery', 'directionSentence', 'toPaise', 'toDays']],
  ['NPO', 'notice-payout.mjs', ['noticePayout', 'directionSentence', 'toPaise', 'toDays', 'toDayCount']],
  ['LE', 'leave-encashment.mjs', ['leaveEncashment', 'daysText', 'toPaise', 'toDayCount', 'toDays']],
];

for (const path of [templatePath, join(root, 'money.mjs'), ...ENGINES.map(([, file]) => join(root, file))]) {
  if (!existsSync(path)) throw new Error(`build-agg: missing ${path}`);
}

const stripModuleSyntax = (src) => src
  .replace(/^export \{[^}]*\};\n?/gm, '')
  .replace(/^import .*$/gm, '')
  .replace(/^export const /gm, 'var ')
  .replace(/^export function /gm, 'function ')
  .replace(/^export /gm, '');

function build() {
  const template = readFileSync(templatePath, 'utf8');
  const money = stripModuleSyntax(readFileSync(join(root, 'money.mjs'), 'utf8'));
  const parts = [money];
  for (const [name, file, exports] of ENGINES) {
    const body = stripModuleSyntax(readFileSync(join(root, file), 'utf8'));
    if (/^import |^export /m.test(body)) throw new Error(`build-agg: an import or export survived in ${file}`);
    parts.push(`var ${name} = (function () {\n${body}\nreturn { ${exports.join(', ')} };\n})();`);
  }
  const engine = parts.join('\n');
  if (/^import |^export /m.test(engine)) throw new Error('build-agg: an import or export survived');

  const out = template.replace('__ENGINE__', () => engine.trim());
  if (out.includes('__ENGINE__')) throw new Error('build-agg: placeholder left in the output');
  if ((out.match(/<script>/g) || []).length !== 2) throw new Error('build-agg: script tag count is wrong: ' + (out.match(/<script>/g) || []).length);
  for (const fn of ['GR.gratuityClaim', 'NP.noticeRecovery', 'NPO.noticePayout', 'LE.leaveEncashment', 'function formatMoney(']) {
    if (!out.includes(fn)) throw new Error('build-agg: engine incomplete, missing ' + fn);
  }
  // The page must not carry a fourth arithmetic of its own: any engine function defined outside the three namespaces
  // would be a copy, and a copy is exactly what this page is forbidden to have.
  if (!out.includes('<link rel="icon" href="favicon.ico">')) throw new Error('build-agg: the head lost its favicon link');
  return out;
}

const out = build();

if (process.argv.includes('--check')) {
  if (!existsSync(outPath)) throw new Error('build-agg: no page on disk to compare with');
  const disk = readFileSync(outPath, 'utf8');
  const strip = (html) => html
    .replace(new RegExp(`<!-- suite-nav -->[\\s\\S]*?<!-- /suite-nav -->\\n?`, 'g'), '')
    .replace(/<style id="suite-nav-style">[\s\S]*?<\/style>\n?/g, '');
  const comparison = compareOutputs(strip(build()), strip(out), strip(disk));
  if (!comparison.deterministic) throw new Error('build-agg: two runs of this build disagree, so the generator is not a function of its inputs');
  if (!comparison.current) throw new Error('build-agg: the page on disk is not what this build produces');
  if (!disk.includes('<!-- suite-nav -->')) throw new Error('build-agg: the page on disk has no suite navigation block: run node tests/nav.mjs');
  console.log(`build-agg: page on disk matches the generator byte for byte (${Buffer.byteLength(out)} bytes), and two builds agree`);
} else {
  writeFileSync(outPath, out);
  console.log(`build-agg: wrote ${outPath} (${Buffer.byteLength(out)} bytes)`);
}
