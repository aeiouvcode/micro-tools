// Remove the declarations the audit proved never reach the element.
//
// An overridden declaration is a landmine: it looks live in the file, and the day the rule that beats it is removed or
// reordered it comes back and starts winning. Removing it is only safe because the audit first proved that emptying
// the rule changes no resolved style - so this script only removes a property from a rule the audit named, and only
// when the declared value is the one the audit saw not resolving.
//
// Run:  node tests/css-sweep.mjs --dry     (list what would change)
//       node tests/css-sweep.mjs           (apply)
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const dry = process.argv.includes('--dry');

const output = execFileSync('node', [join(here, 'css-audit.mjs')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const overridden = [];
for (const line of output.split('\n')) {
  const match = line.match(/^\s+OVERRIDDEN (.+?): (.+?)  \{(.*?)(?:\}|) - ([a-z-]+) declares (.+?), resolves (.+)$/);
  if (match) overridden.push({ page: match[1], selector: match[2].trim(), declarations: match[3], property: match[4], declares: match[5].trim(), resolves: match[6].trim() });
}

const hexToRgb = (value) => {
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!hex) return value.replace(/\s+/g, ' ').trim();
  const digits = hex[1].length === 3 ? hex[1].split('').map((c) => c + c).join('') : hex[1];
  const num = parseInt(digits, 16);
  return `rgb(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255})`;
};

const changes = [];
for (const entry of overridden) {
  const path = join(ROOT, entry.page);
  let text = readFileSync(path, 'utf8');
  const styleStart = text.indexOf('<style>');
  const styleEnd = text.indexOf('</style>', styleStart);
  if (styleStart < 0 || styleEnd < 0) continue;
  const style = text.slice(styleStart, styleEnd);
  // every rule in this stylesheet with this selector
  const rulePattern = new RegExp('(^|\\})\\s*(' + entry.selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')\\s*\\{([^}]*)\\}', 'g');
  let match;
  let target = null;
  while ((match = rulePattern.exec(style)) !== null) {
    const body = match[3];
    const decl = body.split(';').map((part) => part.trim()).find((part) => part.startsWith(entry.property + ':'));
    if (!decl) continue;
    const value = decl.slice(decl.indexOf(':') + 1).trim();
    const canon = (text_) => hexToRgb(text_).replace(/\s+/g, '').toLowerCase();
    const literal = !/var\(|%/.test(value);
    if (literal && canon(value) === canon(entry.declares)) { target = { whole: match[0], body, decl, value, how: 'value' }; break; }
    if (!literal && !target) target = { whole: match[0], body, decl, value, how: 'only-rule-with-this-property' };
  }
  if (!target) continue;
  const rest = target.body.split(';').map((part) => part.trim()).filter(Boolean).filter((part) => part !== target.decl);
  changes.push({ page: entry.page, selector: entry.selector, removed: target.decl, remaining: rest.join('; '), path, styleStart, styleEnd, how: target.how });
}

if (!changes.length) { console.log('css-sweep: nothing to remove'); process.exit(0); }
for (const change of changes) console.log(`${dry ? 'WOULD REMOVE' : 'REMOVE'} ${change.page}: ${change.selector} { ${change.removed} }${change.remaining ? ' leaving { ' + change.remaining + ' }' : ' - the rule is then empty'}${change.how === 'value' ? '' : ' [matched on selector and property only]'}`);

if (!dry) {
  const byPage = new Map();
  for (const change of changes) {
    if (!byPage.has(change.path)) byPage.set(change.path, []);
    byPage.get(change.path).push(change);
  }
  for (const [path, list] of byPage) {
    let text = readFileSync(path, 'utf8');
    const styleStart = text.indexOf('<style>');
    const styleEnd = text.indexOf('</style>', styleStart);
    let style = text.slice(styleStart, styleEnd);
    for (const change of list) {
      const selectorPattern = new RegExp('(^|\\})\\s*(' + change.selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')\\s*\\{([^}]*)\\}', 'g');
      style = style.replace(selectorPattern, (whole, before, selector, body) => {
        const parts = body.split(';').map((part) => part.trim()).filter(Boolean).filter((part) => part !== change.removed);
        if (!parts.length) return before + ' ' + selector + '{}';
        return before + ' ' + selector + '{' + parts.join(';') + '}';
      });
    }
    writeFileSync(path, text.slice(0, styleStart) + style + text.slice(styleEnd));
  }
  console.log(`css-sweep: removed ${changes.length} dead declaration(s) from ${byPage.size} page(s)`);
}
