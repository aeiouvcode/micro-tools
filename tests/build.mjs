import { readFileSync, writeFileSync } from 'node:fs';

const template = readFileSync('/tmp/mt/page/template.html', 'utf8');
const font = readFileSync('/downloads/settlement/fonts/aime-400.woff2').toString('base64');
// The page carries the engine with comments and blank lines stripped: same code,
// same behaviour, and the harness runs both the page's copy and settlement.mjs
// against the oracle so the two cannot drift.
const engine = readFileSync('/tmp/mt/settlement.mjs', 'utf8')
  .replace(/^export /gm, '')
  .replace(/\/\*\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*\n/gm, '')
  .replace(/\n{2,}/g, '\n')
  .trim();

if (/export /.test(engine)) throw new Error('an export survived');
// Replacer functions, not replacement strings: the engine contains the literal
// '$' (a currency key) and '$'' is a special replacement pattern that silently
// spliced the rest of the template into the middle of the engine.
const out = template.replace('__FONT_B64__', () => font).replace('__ENGINE__', () => engine);
if ((out.match(/<script>/g) || []).length !== 2) throw new Error('script tag count is wrong: ' + (out.match(/<script>/g) || []).length);
for (const fn of ['function settlement(', 'function statementText(', 'function formatMoney(', 'function partMonthCharge(']) {
  if (!out.includes(fn)) throw new Error('engine incomplete, missing ' + fn);
}
if (out.includes('__FONT_B64__') || out.includes('__ENGINE__')) throw new Error('placeholder left');
writeFileSync('/tmp/mt/move-out-settlement.html', out);
console.log('wrote', out.length, 'bytes');
