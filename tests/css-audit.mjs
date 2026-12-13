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
//       node tests/css-audit.mjs --plant-props   prove the audit can see a rule that changes only a bottom margin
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
    // A rule inside a media query that does not currently match is not overridden - it is switched off at this width,
    // and it will be judged at the width where its query does apply. Print rules are the same case.
    const parsed = [];
    const walkParsed = (rules, condition) => {
      for (const rule of rules) {
        if (rule.cssRules && rule.constructor.name !== 'CSSStyleRule') {
          let inner = condition;
          if (rule.conditionText) {
            const matches = window.matchMedia(rule.conditionText).matches;
            inner = matches ? condition : (condition || rule.conditionText);
          }
          walkParsed(rule.cssRules, inner);
        } else if (rule.selectorText) {
          parsed.push({ rule, inactiveIn: condition || null });
        }
      }
    };
    for (const sheet of document.styleSheets) {
      try { walkParsed(sheet.cssRules, null); } catch (error) { /* a cross-origin sheet is not ours */ }
    }
    const parsedSelectors = new Set(parsed.map((entry) => norm(entry.rule.selectorText)));

    // 3. source rules the parser dropped
    const dropped = sourceRules
      .filter((rule) => !rule.at && !parsedSelectors.has(rule.selector))
      .map((rule) => rule.selector.slice(0, 80));

    // 4. prove each parsed rule changes something
    // Every property the browser computes, rather than a list someone maintained. The list is where this audit was
    // blind: it carried margin-top and margin-left but not margin-bottom, so `.field{margin:0 0 14px}` and
    // `.verdict-note{margin:0}` were reported LOST - a class that does nothing - when in fact each supplies the only
    // declaration that reaches the page, and deleting either would have changed three pages. A property nobody
    // listed is a property no rule is ever judged on, and the failure mode is silent and looks like a finding.
    const PROPS = null;
    const snapshot = (el) => {
      const cs = getComputedStyle(el);
      let out = '';
      for (let index = 0; index < cs.length; index += 1) {
        const name = cs.item(index);
        out += name + ':' + cs.getPropertyValue(name) + '|';
      }
      return out;
    };

    // Each rule carries an identity - its selector plus its own declarations - so the same rule found at both widths
    // is judged once. A rule inert at 1280 and live at 390 is live; judging it per width would call every media-query
    // rule dead at the width where the query does not apply, which is the opposite of what this is for.
    const records = [];
    for (const entry of parsed) {
      const rule = entry.rule;
      const selector = norm(rule.selectorText);
      const declarations = norm(rule.style.cssText || '');
      const key = selector + ' {' + declarations + '}';
      const record = { key, selector: selector.slice(0, 90) };
      if (entry.inactiveIn) { records.push({ ...record, status: 'inactive-media' }); continue; }
      if (/::?(hover|focus|focus-visible|focus-within|active|visited|checked|placeholder-shown|before|after|first-line|first-letter|selection|backdrop)/.test(selector)) {
        // A state treatment is where a state that does nothing hides, so the drivable ones are driven rather than
        // counted. A pseudo-element is read with the pseudo argument; focus, checked and disabled are set on the
        // element; hover, active and visited need a real pointer and a history, and are named as such.
        const pseudoMatch = /::(before|after|first-line|first-letter|placeholder|selection)/.exec(selector);
        const stateMatch = /:(hover|active|visited|focus-visible|focus-within|focus|checked|disabled|placeholder-shown)/.exec(selector);
        const base = selector.replace(/::?(hover|active|visited|focus-visible|focus-within|focus|checked|disabled|placeholder-shown|before|after|first-line|first-letter|placeholder|selection)/g, '').replace(/\s+/g, ' ').trim() || '*';
        const drivable = !!pseudoMatch || (stateMatch && /focus|checked|disabled|placeholder-shown/.test(stateMatch[1]));
        if (!drivable) {
          records.push({ ...record, status: 'interaction', why: stateMatch ? stateMatch[1] + ' needs a real pointer or a history' : 'not drivable here' });
          continue;
        }
        let stateElements = [];
        try { stateElements = Array.from(document.querySelectorAll(base)).slice(0, 2); } catch (error) { stateElements = []; }
        if (!stateElements.length) { records.push({ ...record, status: 'unreachable' }); continue; }
        const pseudo = pseudoMatch ? '::' + pseudoMatch[1] : null;
        const restore = [];
        for (const el of stateElements) {
          if (!stateMatch) continue;
          const state = stateMatch[1];
          if (state === 'focus' || state === 'focus-visible' || state === 'focus-within') { el.focus(); }
          if (state === 'checked' && 'checked' in el) { restore.push(() => { el.checked = !el.checked; }); el.checked = true; }
          if (state === 'disabled' && 'disabled' in el) { restore.push(() => { el.disabled = false; }); el.disabled = true; }
        }
        const readState = () => stateElements.map((el) => {
          const cs = getComputedStyle(el, pseudo);
          let out = '';
          for (let index = 0; index < cs.length; index += 1) {
            const name = cs.item(index);
            out += name + ':' + cs.getPropertyValue(name) + '|';
          }
          return out;
        });
        const stateBefore = readState();
        const stateSaved = rule.style.cssText;
        rule.style.cssText = '';
        const stateAfter = readState();
        rule.style.cssText = stateSaved;
        restore.forEach((undo) => undo());
        const stateChanged = stateBefore.some((value_, index) => value_ !== stateAfter[index]);
        records.push({ ...record, status: stateChanged ? 'effect' : 'state-redundant' });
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
      if (changed) { records.push({ ...record, status: 'effect' }); continue; }

      // The rule changes nothing, and there are two different reasons for that. A restatement declares the value the
      // cascade already gives, which is harmless noise. An overridden declaration declares a value that never reaches
      // the element, which is a landmine: the day the rule that beats it is removed or reordered, this one comes back
      // to life and starts winning, and nothing told anyone it was there. They are told apart by asking the element
      // what it resolves to, and asking a bare element carrying only this rule what it would resolve to.
      const el = elements[0];
      const cs = getComputedStyle(el);
      let overridden = null;
      for (let index = 0; index < rule.style.length; index += 1) {
        const name = rule.style.item(index);
        const declared = rule.style.getPropertyValue(name);
        const priority = rule.style.getPropertyPriority(name);
        const resolved = cs.getPropertyValue(name).trim();
        if (!resolved || !declared) continue;
        // Resolve the declared value in the element's own context: apply it inline, read it back, take it off again.
        // A probe element gets percentages and inherited lengths wrong, and the first version of this called a live
        // height:100% an override because a bare div resolves it to zero.
        const savedInline = el.style.getPropertyValue(name);
        const savedPriority = el.style.getPropertyPriority(name);
        el.style.setProperty(name, declared, priority);
        const intended = getComputedStyle(el).getPropertyValue(name).trim();
        if (savedInline) el.style.setProperty(name, savedInline, savedPriority); else el.style.removeProperty(name);
        if (!intended) continue;
        if (resolved !== intended) { overridden = { property: name, declares: intended.slice(0, 40), resolves: resolved.slice(0, 40) }; break; }
      }
      // text-size-adjust used to be exempt by name here: it does nothing in a desktop browser at any width and exists
      // only for text autosizing on a real phone, so the audit was told not to recommend its deletion. That exemption
      // was for a property the snapshot could not see. It reads the whole computed style now, so a rule that sets
      // text-size-adjust is proved in effect like any other and the exemption has nothing left to exempt; it is gone
      // rather than left in place looking like a rule that still fires.

      // A class that resolves identically to the same element without it is not redundant - it means the element lost
      // the treatment the class was named for. That is how a button that should read as secondary ended up carrying the
      // weight of the primary: .ghost still matched, still applied, and delivered nothing. Toggling the class off and
      // finding no change is the difference between "this rule repeats a value" and "this element lost its treatment".
      const classOnly = /^\.[A-Za-z0-9_-]+$/.test(selector);
      if (classOnly) {
        const className = selector.slice(1);
        const beforeToggle = elements.map(snapshot);
        elements.forEach((el) => el.classList.remove(className));
        const afterToggle = elements.map(snapshot);
        elements.forEach((el) => el.classList.add(className));
        if (beforeToggle.every((value_, index) => value_ === afterToggle[index])) {
          records.push({ ...record, status: 'lost' });
          continue;
        }
      }
      records.push({ ...record, status: overridden ? 'overridden' : 'restates', overridden });
    }

    return {
      source: sourceRules.filter((rule) => !rule.at).length,
      parsed: parsed.length,
      records,
      dropped,
    };
};

if (flag('plant-props')) {
  // The audit's own blind spot, planted. Two rules go into a page's stylesheet: one changes a bottom margin and
  // nothing else, the other changes nothing at all. A snapshot that reads a hand-written property list without
  // margin-bottom reports both as LOST, which is how three pages nearly lost a live style; with the whole computed
  // style read from the browser, the first is an effect and the second is lost. Either answer wrong fails here.
  const tab = await browser.newPage();
  await tab.goto(origin + '/salary-slip-check.html', { waitUntil: 'networkidle0' });
  const planted = await tab.evaluate((audit) => {
    const style = document.createElement('style');
    style.textContent = '.planted-effect{margin-bottom:37px}.planted-lost{margin-bottom:0}';
    document.head.appendChild(style);
    const a = document.createElement('div'); a.className = 'planted-effect'; a.textContent = 'a';
    const b = document.createElement('div'); b.className = 'planted-lost'; b.textContent = 'b';
    document.body.appendChild(a); document.body.appendChild(b);
    return null;
  }, null);
  const summary = await tab.evaluate(auditInPage, false);
  const statusOf = (selector) => (summary.records.find((r) => r.selector === selector) || {}).status || 'absent';
  const effectStatus = statusOf('.planted-effect');
  const lostStatus = statusOf('.planted-lost');
  const ok = effectStatus === 'effect' && lostStatus === 'lost';
  console.log(ok
    ? `css-audit: a rule that changes only a bottom margin is seen as an effect, and a class that changes nothing is still called lost`
    : `css-audit: FAILED the planted properties - margin-bottom-only rule read as ${effectStatus}, do-nothing class read as ${lostStatus}`);
  await tab.close();
  await browser.close();
  server.close();
  process.exit(ok ? 0 : 1);
}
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
    if (!byRule.has(id)) byRule.set(id, { page: row.page, selector: record.selector, decls: record.key.slice(record.selector.length).slice(0, 60), statuses: new Set(), overridden: null });
    byRule.get(id).statuses.add(record.status);
    if (record.overridden && !byRule.get(id).overridden) byRule.get(id).overridden = record.overridden;
  }
}
let totalRules = 0;
let totalParsed = 0;
let totalDropped = 0;
const droppedRows = [];
const inEffectRows = [];
const redundantRows = [];
const overriddenRows = [];
const inactiveRows = [];
const restatesRows = [];
const unreachableRows = [];
const interactionRows = [];
const platformRows = [];
const stateRedundantRows = [];
const lostRows = [];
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
  else if (statuses.has('platform-only')) platformRows.push(entry);
  else if (statuses.has('lost')) lostRows.push(entry);
  else if (statuses.has('inactive-media')) inactiveRows.push(entry);
  else if (statuses.has('state-redundant')) stateRedundantRows.push(entry);
  else if (statuses.has('overridden')) overriddenRows.push(entry);
  else if (statuses.has('restates')) restatesRows.push(entry);
  else interactionRows.push(entry);
}
console.log(`css-audit: ${pages.length} pages at 390 and 1280`);
console.log(`css-audit: ${totalRules} rules in the source, ${totalParsed} parsed by the browser, ${byRule.size} distinct rules`);
console.log(`css-audit: ${inEffectRows.length} proved in effect, ${totalDropped} dropped by the parser, ${interactionRows.length} behind a pseudo-class and not statically provable`);
console.log(`css-audit: ${overriddenRows.length} overridden by a later rule (a declaration that never reaches the element), ${restatesRows.length} restating a value the cascade already gives, ${inactiveRows.length} inside a media query that does not match at either width, ${unreachableRows.length} matching nothing in the audited states`);
// A platform-only row is a rule left behind by the exemption that used to be here; it is reported if one ever
// appears rather than counted in a line that always reads zero.
if (platformRows.length) console.log(`css-audit: ${platformRows.length} exempt by name, which the audit no longer does`);
console.log(`css-audit: ${stateRedundantRows.length} state treatments that change nothing when the state is driven`);
console.log(`css-audit: ${lostRows.length} LOST - a class that resolves identically to the same element without it, so the element has lost the treatment the class names`);
for (const row of droppedRows.slice(0, 20)) console.log(`  DROPPED ${row.page} @${row.width}: ${row.selector}`);
for (const row of overriddenRows) console.log(`  OVERRIDDEN ${row.page}: ${row.selector} ${row.decls}${row.overridden ? ' - ' + row.overridden.property + ' declares ' + row.overridden.declares + ', resolves ' + row.overridden.resolves : ''}`);
for (const row of restatesRows.slice(0, 20)) console.log(`  RESTATES ${row.page}: ${row.selector} ${row.decls}`);
for (const row of lostRows) console.log(`  LOST ${row.page}: ${row.selector} ${row.decls}`);
for (const row of stateRedundantRows) console.log(`  STATE-REDUNDANT ${row.page}: ${row.selector} ${row.decls}`);
for (const row of unreachableRows) console.log(`  UNREACHED ${row.page}: ${row.selector} ${row.decls}`);
for (const row of interactionRows) console.log(`  STATE-UNDRIVEN ${row.page}: ${row.selector}`);

if (flag('plant')) {
  const caught = droppedRows.length > 0;
  console.log(caught ? `css-audit: the planted stray brace was caught, ${droppedRows.length} rule(s) reported dropped` : 'css-audit: FAILED to catch the planted stray brace');
  if (!caught) process.exit(1);
  process.exit(0);
}
process.exit(droppedRows.length || lostRows.length ? 1 : 0);
