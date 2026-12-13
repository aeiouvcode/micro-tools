// Every rule in every stylesheet, proved in effect or named dead.
//
// A stray closing brace dropped a whole button rule on the hospital page: the browser kept parsing, rendered a
// browser default on the page's most important control, and every assertion that read the DOM or the intended class
// stayed green. A rule the parser dropped is worse than a rule that matches nothing, because it looks live in the file.
//
// So this walks each page's own <style> text, compares it with what the browser actually parsed, and then proves each
// parsed rule changes something: it snapshots the resolved style of the elements the rule matches, empties the rule,
// snapshots again, and calls the rule dead if nothing moved. Both widths are audited, because a rule inside
// max-width:520 is live at 390 and legitimately inert at 1280.
//
// Run:  node tests/css-audit.mjs                 audit every page
//       node tests/css-audit.mjs --pages a.html b.html
//       node tests/css-audit.mjs --plant         prove the audit can see a dropped rule
import { createServer } from 'node:http';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' };

const args = process.argv.slice(2);
const flag = (name) => args.includes('--' + name);
const value = (name) => { const i = args.indexOf('--' + name); return i < 0 ? null : args[i + 1]; };

const pages = value('pages')
  ? value('pages').split(',').map((s) => s.trim()).filter(Boolean)
  : readdirSync(ROOT).filter((name) => name.endsWith('.html')).sort();

const server = createServer((request, response) => {
  const path = join(ROOT, decodeURIComponent(request.url.split('?')[0]));
  if (!existsSync(path)) { response.writeHead(404); response.end('not here'); return; }
  response.writeHead(200, { 'content-type': TYPES[path.slice(path.lastIndexOf('.'))] || 'application/octet-stream' });
  response.end(readFileSync(path));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });

/** Runs in the page: enumerate, compare with the source, and prove each rule changes a resolved style. */
const auditInPage = (planted) => {
    // Selectors are compared after normalising the spacing the browser adds: 'a,b' and 'a, b' are the same rule, and
    // a comparison that treats them as different reports every comma list in the file as dropped.
    const norm = (text) => String(text).replace(/\s+/g, ' ').replace(/\s*([>+~,])\s*/g, '$1')
      .replace(/\[([a-zA-Z-]+)="([^"]*)"\]/g, '[$1=$2]').trim();

    // 1. the source rules, with @media recursed into
    const sourceRules = [];
    const walkSource = (text) => {
      let i = 0;
      while (i < text.length) {
        const open = text.indexOf('{', i);
        if (open < 0) break;
        const selector = norm(text.slice(i, open).replace(/\/\*[\s\S]*?\*\//g, ''));
        let depth = 1;
        let j = open + 1;
        while (j < text.length && depth > 0) {
          if (text[j] === '{') depth += 1;
          else if (text[j] === '}') depth -= 1;
          j += 1;
        }
        const body = text.slice(open + 1, j - 1);
        if (/^@(media|supports)/i.test(selector)) {
          walkSource(body);
        } else if (/^@/.test(selector)) {
          sourceRules.push({ selector, at: true });
        } else if (selector) {
          sourceRules.push({ selector, body: norm(body) });
        }
        i = j;
      }
    };
    document.querySelectorAll('style').forEach((el) => walkSource(el.textContent));

    // 2. what the browser actually parsed
    const parsed = [];
    const walkParsed = (rules) => {
      for (const rule of rules) {
        if (rule.cssRules && rule.constructor.name !== 'CSSStyleRule') walkParsed(rule.cssRules);
        else if (rule.selectorText) parsed.push(rule);
      }
    };
    for (const sheet of document.styleSheets) {
      try { walkParsed(sheet.cssRules); } catch (error) { /* a cross-origin sheet is not ours */ }
    }
    const parsedSelectors = new Set(parsed.map((rule) => norm(rule.selectorText)));

    // 3. source rules the parser dropped
    const dropped = sourceRules
      .filter((rule) => !rule.at && !parsedSelectors.has(rule.selector))
      .map((rule) => rule.selector.slice(0, 80));

    // 4. prove each parsed rule changes something
    const PROPS = ['display', 'position', 'width', 'height', 'min-width', 'max-width', 'margin-top', 'margin-left',
      'padding-top', 'padding-left', 'border-top-width', 'border-top-color', 'border-top-left-radius',
      'background-color', 'color', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-transform',
      'text-align', 'white-space', 'overflow', 'overflow-wrap', 'opacity', 'box-shadow', 'grid-template-columns',
      'gap', 'flex-basis', 'flex-grow', 'flex-wrap', 'justify-content', 'align-items', 'align-self', 'order',
      'text-decoration-line', 'outline-width', 'cursor', 'vertical-align', 'z-index', 'visibility', 'content',
      'clip-path', 'border-collapse', 'table-layout', 'float', 'inset', 'aspect-ratio', 'object-fit', 'list-style-type',
      'column-gap', 'row-gap', 'font-style', 'text-overflow', 'word-break', 'place-items', 'grid-column', 'grid-row'];
    const snapshot = (el) => {
      const cs = getComputedStyle(el);
      return PROPS.map((prop) => cs.getPropertyValue(prop)).join('|');
    };

    // Each rule carries an identity - its selector plus its own declarations - so the same rule found at both widths
    // is judged once. A rule inert at 1280 and live at 390 is live; judging it per width would call every media-query
    // rule dead at the width where the query does not apply, which is the opposite of what this is for.
    const records = [];
    for (const rule of parsed) {
      const selector = norm(rule.selectorText);
      const declarations = norm(rule.style.cssText || '');
      const key = selector + ' {' + declarations + '}';
      const record = { key, selector: selector.slice(0, 90) };
      if (/::?(hover|focus|focus-visible|focus-within|active|visited|checked|placeholder-shown|before|after|first-line|first-letter|selection|backdrop)/.test(selector)) {
        records.push({ ...record, status: 'interaction' });
        continue;
      }
      let elements = [];
      try { elements = Array.from(document.querySelectorAll(selector)).slice(0, 3); } catch (error) { elements = []; }
      if (!elements.length) { records.push({ ...record, status: 'unreachable' }); continue; }
      const before = elements.map(snapshot);
      const saved = rule.style.cssText;
      rule.style.cssText = '';
      const after = elements.map(snapshot);
      rule.style.cssText = saved;
      const changed = before.some((value_, index) => value_ !== after[index]);
      records.push({ ...record, status: changed ? 'effect' : 'redundant' });
    }

    return {
      source: sourceRules.filter((rule) => !rule.at).length,
      parsed: parsed.length,
      records,
      dropped,
    };
};

const results = [];
for (const page of pages) {
  const tab = await browser.newPage();
  for (const width of [390, 1280]) {
    await tab.setViewport({ width, height: 900, deviceScaleFactor: 1 });
    await tab.goto(origin + '/' + page, { waitUntil: 'load', timeout: 60000 });
    if (flag('plant')) {
      // Plant a stray brace before the last rule of the page's own stylesheet, then re-parse it in a fresh <style>.
      // The audit must report the rule that the parser ate, or it cannot see the defect it was written for.
      await tab.evaluate(() => {
        const style = document.querySelector('style');
        const text = style.textContent;
        const lastOpen = text.lastIndexOf('{');
        const broken = text.slice(0, lastOpen) + '} ' + text.slice(lastOpen);
        style.textContent = broken;
      });
    }
    const summary = await tab.evaluate(auditInPage, flag('plant'));
    results.push({ page, width, ...summary });
  }
  await tab.close();
}

await browser.close();
server.close();

const byRule = new Map();
for (const row of results) {
  for (const record of row.records) {
    const id = row.page + '\u0000' + record.key;
    if (!byRule.has(id)) byRule.set(id, { page: row.page, selector: record.selector, decls: record.key.slice(record.selector.length).slice(0, 60), statuses: new Set() });
    byRule.get(id).statuses.add(record.status);
  }
}
let totalRules = 0;
let totalParsed = 0;
let totalDropped = 0;
const droppedRows = [];
const inEffectRows = [];
const redundantRows = [];
const unreachableRows = [];
const interactionRows = [];
for (const row of results) {
  totalRules += row.source;
  totalParsed += row.parsed;
  for (const item of row.dropped) droppedRows.push({ page: row.page, width: row.width, selector: item });
}
if (process.env.AUDIT_DEBUG) {
  for (const [id, entry] of byRule) {
    if (/line \.head/.test(entry.selector)) console.log('DEBUG', id.split('\u0000')[0], entry.selector, [...entry.statuses].join(','));
  }
}
for (const entry of byRule.values()) {
  const statuses = entry.statuses;
  if (statuses.has('effect')) inEffectRows.push(entry);
  else if (statuses.has('unreachable')) unreachableRows.push(entry);
  else if (statuses.has('redundant')) redundantRows.push(entry);
  else interactionRows.push(entry);
}
console.log(`css-audit: ${pages.length} pages at 390 and 1280`);
console.log(`css-audit: ${totalRules} rules in the source, ${totalParsed} parsed by the browser, ${byRule.size} distinct rules`);
console.log(`css-audit: ${inEffectRows.length} proved in effect, ${totalDropped} dropped by the parser, ${interactionRows.length} behind a pseudo-class and not statically provable, ${redundantRows.length} redundant in every audited state, ${unreachableRows.length} matching nothing in the audited states`);
for (const row of droppedRows.slice(0, 20)) console.log(`  DROPPED ${row.page} @${row.width}: ${row.selector}`);
for (const row of redundantRows.slice(0, 30)) console.log(`  REDUNDANT ${row.page}: ${row.selector} ${row.decls}`);
for (const row of unreachableRows.slice(0, 30)) console.log(`  UNREACHED ${row.page}: ${row.selector} ${row.decls}`);

if (flag('plant')) {
  const caught = droppedRows.length > 0;
  console.log(caught ? `css-audit: the planted stray brace was caught, ${droppedRows.length} rule(s) reported dropped` : 'css-audit: FAILED to catch the planted stray brace');
  if (!caught) process.exit(1);
  process.exit(0);
}
process.exit(droppedRows.length ? 1 : 0);
