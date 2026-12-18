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
const auditInPage = (planted, deep) => {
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
    /* A redundant rule is one of two things, and the label must not conflate them. DEAD: nothing else
       declares what it declares, so removing it changes nothing and it can go. DUPLICATED-BY-SIBLING:
       another rule covers the same property in a different state or for a different engine, so removing
       this one alone changes nothing but removing the group does. Only the first is safe to delete. */
    const siblingTest = (rule, elements, before, snapshot) => {
      const props = Array.from(rule.style).map((name) => name);
      if (!props.length) return false;
      const siblings = parsed.filter((other) => {
        if (other === rule || !other.selectorText) return false;
        /* Same property AND same value: a sibling that declares the property differently is not covering
           for this rule, it is a different decision that happens to touch the same property. */
        /* Compare the declaration text, not the longhands: a rule authored with the `outline` shorthand
           reports an empty string for outline-width, so a longhand comparison calls two identical rules
           different. Same declarations, different selector, is the duplicate we are looking for. */
        const mineText = rule.style.cssText.replace(/\s+/g, '').replace(/;+$/, '');
        const theirsText = other.style.cssText.replace(/\s+/g, '').replace(/;+$/, '');
        if (!mineText || mineText !== theirsText) return false;
        /* :focus-visible does not engage on programmatic focus, so a sibling written for it looks absent
           while it is covering the same element. Match it as :focus when testing coverage. */
        try {
          const asFocus = other.selectorText.replace(/:focus-visible/g, ':focus');
          return elements.some((el) => el.matches(other.selectorText) || el.matches(asFocus));
        } catch (error) { return false; }
      });
      if (!siblings.length) return false;
      const saved = siblings.map((other) => other.style.cssText);
      rule.style.cssText = '';
      siblings.forEach((other) => { other.style.cssText = ''; });
      const afterAll = elements.map(snapshot);
      rule.style.cssText = before.ruleText;
      siblings.forEach((other, index) => { other.style.cssText = saved[index]; });
      return before.values.some((value_, index) => value_ !== afterAll[index]);
    };

    /* A rule behind a pseudo-class is only unprovable if the state cannot be entered. Focus, checked and
       disabled can be entered from the page; hover, active and visited cannot without CDP, and those stay
       in the bucket by name. Driving the state turns "not statically provable" into a real before/after. */
    const driveState = (selector) => {
      const which = (selector.match(/:(focus-visible|focus-within|focus|checked|disabled)\b/) || [])[1];
      if (!which) return null;
      const base = selector.replace(/:(focus-visible|focus-within|focus|checked|disabled)\b/g, '');
      let els = [];
      try { els = Array.from(document.querySelectorAll(base)).slice(0, 3); } catch (error) { return null; }
      if (!els.length) return null;
      const undo = [];
      for (const el of els) {
        if (which === 'checked') { if (!('checked' in el)) return null; const was = el.checked; el.checked = true; undo.push(() => { el.checked = was; }); }
        else if (which === 'disabled') { if (!('disabled' in el)) return null; const was = el.disabled; el.disabled = true; undo.push(() => { el.disabled = was; }); }
        else { if (typeof el.focus !== 'function') return null; el.focus(); undo.push(() => el.blur()); }
      }
      return { els, undo: () => undo.forEach((fn) => fn()) };
    };

    for (const entry of parsed) {
      const rule = entry.rule;      const selector = norm(rule.selectorText);
      const declarations = norm(rule.style.cssText || '');
      const key = selector + ' {' + declarations + '}';
      const record = { key, selector: selector.slice(0, 90) };
      if (entry.inactiveIn) { records.push({ ...record, status: 'inactive-media' }); continue; }
      if (/::?(hover|focus|focus-visible|focus-within|active|visited|checked|placeholder-shown|before|after|first-line|first-letter|selection|backdrop)/.test(selector)) {
        // A state treatment is where a state that does nothing hides. A pseudo-element is read with the pseudo
        // argument; a drivable pseudo-class is entered on the element and the rule toggled under it. Both were
        // proved separately by two instruments, so the merge keeps both rather than trading one for the other.
        const pseudoMatch = /::(before|after|first-line|first-letter|placeholder|selection)/.exec(selector);
        if (pseudoMatch) {
          const base = selector.replace(/::?(hover|active|visited|focus-visible|focus-within|focus|checked|disabled|placeholder-shown|before|after|first-line|first-letter|placeholder|selection)/g, '').replace(/\s+/g, ' ').trim() || '*';
          let pseudoEls = [];
          try { pseudoEls = Array.from(document.querySelectorAll(base)).slice(0, 2); } catch (error) { pseudoEls = []; }
          if (!pseudoEls.length) { records.push({ ...record, status: 'unreachable' }); continue; }
          const pseudo = '::' + pseudoMatch[1];
          const readPseudo = () => pseudoEls.map((el) => {
            const cs = getComputedStyle(el, pseudo);
            let out = '';
            for (let index = 0; index < cs.length; index += 1) {
              const name = cs.item(index);
              out += name + ':' + cs.getPropertyValue(name) + '|';
            }
            return out;
          });
          const pseudoBefore = readPseudo();
          const pseudoSaved = rule.style.cssText;
          rule.style.cssText = '';
          const pseudoAfter = readPseudo();
          rule.style.cssText = pseudoSaved;
          records.push({ ...record, status: pseudoBefore.some((value_, index) => value_ !== pseudoAfter[index]) ? 'effect' : 'state-redundant' });
          continue;
        }
        const driven = deep ? driveState(selector) : null;
        if (!driven) { records.push({ ...record, status: 'interaction' }); continue; }
        const beforeState = driven.els.map(snapshot);
        const savedState = rule.style.cssText;
        rule.style.cssText = '';
        const afterState = driven.els.map(snapshot);
        rule.style.cssText = savedState;
        /* The state has to stay entered through the sibling test: blurring first makes every sibling
           selector with :focus in it match nothing, and a rule that is duplicated by a focus sibling
           reads as dead. Undo once, after both tests. */
        const changedState = beforeState.some((value_, index) => value_ !== afterState[index]);
        if (changedState) { driven.undo(); records.push({ ...record, status: 'effect' }); continue; }
        const coveredState = siblingTest(rule, driven.els, { values: beforeState, ruleText: savedState }, snapshot);
        driven.undo();
        records.push({ ...record, status: coveredState ? 'duplicated' : 'dead' });        continue;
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
        // A percentage width on a table cell does not resolve against the same box inline as through table
        // layout: 46% set inline on a cell of a 358px fixed-layout table read back 182.969px, which is 46% of
        // 397.76 - not the table, and not the 164.68px the rule gives. Resolve cell percentages against the table.
        const cellPct = /^[\d.]+%$/.test(declared.trim()) && /^(TD|TH)$/.test(el.tagName);
        const table = cellPct ? el.closest('table') : null;
        let intended;
        if (table) {
          intended = (parseFloat(declared) / 100) * table.getBoundingClientRect().width + 'px';
        } else {
          const savedInline = el.style.getPropertyValue(name);
          const savedPriority = el.style.getPropertyPriority(name);
          el.style.setProperty(name, declared, priority);
          intended = getComputedStyle(el).getPropertyValue(name).trim();
          if (savedInline) el.style.setProperty(name, savedInline, savedPriority); else el.style.removeProperty(name);
        }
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
      // The patch's sibling test, kept alongside the overridden/restates distinction rather than in place of
      // it: which of those buckets survives is the critic's decision and this merge does not take it.
      const covered = siblingTest(rule, elements, { values: before, ruleText: saved }, snapshot);
      // DEAD subsumes what this file used to call overridden and restates. Both are the same observation under
      // this method - empty the rule, no resolved style moves - and the remedy is the same, so naming them
      // separately reported a distinction the instrument never measured. The evidence that a declaration never
      // reached its element still travels on the record and is printed with the row.
      records.push({ ...record, status: covered ? 'duplicated' : 'dead', overridden });    }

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
    const summary = await tab.evaluate(auditInPage, flag('plant'), !flag('shallow'));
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
const inactiveRows = [];
const deadRows = [];
const duplicatedRows = [];
const unverifiableRows = [];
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
  else if (statuses.has('duplicated')) duplicatedRows.push(entry);
  else if (statuses.has('dead')) deadRows.push(entry);
  else if (statuses.has('unverifiable-here')) unverifiableRows.push(entry);  else interactionRows.push(entry);
}
console.log(`css-audit: ${pages.length} pages at 390 and 1280`);
console.log(`css-audit: ${totalRules} rules in the source, ${totalParsed} parsed by the browser, ${byRule.size} distinct rules`);
console.log(`css-audit: ${inEffectRows.length} proved in effect, ${totalDropped} dropped by the parser, ${interactionRows.length} behind a pseudo-class and not statically provable`);
console.log(`css-audit: ${deadRows.length} DEAD - emptying it changes no resolved style in any audited state, and no sibling with identical declarations covers it (evidence for deletion, not proof), ${duplicatedRows.length} duplicated by a sibling (removing this one alone changes nothing, removing the group does - do not delete), ${inactiveRows.length} inside a media query that does not match at either width, ${unreachableRows.length} matching nothing in the audited states`);
// A platform-only row is a rule left behind by the exemption that used to be here; it is reported if one ever
// appears rather than counted in a line that always reads zero.
if (platformRows.length) console.log(`css-audit: ${platformRows.length} exempt by name, which the audit no longer does`);
console.log(`css-audit: ${stateRedundantRows.length} state treatments that change nothing when the state is driven`);
console.log(`css-audit: ${lostRows.length} LOST - a class that resolves identically to the same element without it, so the element has lost the treatment the class names`);
for (const row of droppedRows.slice(0, 20)) console.log(`  DROPPED ${row.page} @${row.width}: ${row.selector}`);
if (unverifiableRows.length) console.log(`css-audit: ${unverifiableRows.length} unverifiable by this instrument - a property whose whole job is on a device this pass does not run`);
for (const row of deadRows) console.log(`  DEAD ${row.page}: ${row.selector} ${row.decls}${row.overridden ? ' - ' + row.overridden.property + ' declares ' + row.overridden.declares + ', resolves ' + row.overridden.resolves : ''}`);
for (const row of lostRows) console.log(`  LOST ${row.page}: ${row.selector} ${row.decls}`);
for (const row of stateRedundantRows) console.log(`  STATE-REDUNDANT ${row.page}: ${row.selector} ${row.decls}`);
for (const row of unreachableRows) console.log(`  UNREACHED ${row.page}: ${row.selector} ${row.decls}`);
for (const row of interactionRows) console.log(`  STATE-UNDRIVEN ${row.page}: ${row.selector}`);
/* A percentage resolves against a containing block, and emptying a rule can change which box is the
   containing block, so a percentage row measured this way is not a measurement of the page's geometry.
   The money lane hit it on a table cell: 46% of a 358px table is 164.68px, and the audit reported
   182.969px because the percentage resolved inline against a different block than the rule sees. */
const percentRows = [...byRule.values()].filter((entry) => /%/.test(entry.decls));
if (percentRows.length) console.log(`css-audit: ${percentRows.length} rules declare a percentage - their resolved values depend on a containing block this pass does not verify, so a percentage row is a lead and not a measurement`);

console.log(`css-audit: ${interactionRows.length} behind a state this pass cannot enter (hover, active, visited)`);
for (const row of droppedRows.slice(0, 20)) console.log(`  DROPPED ${row.page} @${row.width}: ${row.selector}`);
for (const row of deadRows.slice(0, 20)) console.log(`  DEAD-NOT-PROOF ${row.page}: ${row.selector} ${row.decls}`);
for (const row of duplicatedRows.slice(0, 20)) console.log(`  DUPLICATED-BY-SIBLING ${row.page}: ${row.selector} ${row.decls}`);
for (const row of unreachableRows.slice(0, 30)) console.log(`  UNREACHED ${row.page}: ${row.selector} ${row.decls}`);
if (flag('plant')) {
  const caught = droppedRows.length > 0;
  console.log(caught ? `css-audit: the planted stray brace was caught, ${droppedRows.length} rule(s) reported dropped` : 'css-audit: FAILED to catch the planted stray brace');
  if (!caught) process.exit(1);
  process.exit(0);
}
process.exit(droppedRows.length || lostRows.length ? 1 : 0);
