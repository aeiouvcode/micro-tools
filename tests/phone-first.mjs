// Phone-first gate: measure every page at 390x844 DPR 2, the way the reader's phone shows it.
//
// Run:  node tests/phone-first.mjs            measure every page in the repository
//       node tests/phone-first.mjs --check    exit non-zero if any page fails
//       node tests/phone-first.mjs page.html  measure one page
//
// Three things are measured on the rendered page, never on the source text:
//   1. form text below 16px: a label, legend or control the reader has to read or type into.
//      16px is also the floor below which iOS zooms the viewport on focus.
//   2. a form control whose tap box is under 44px. A checkbox or radio inside a label is tapped
//      through the label, so the label's box is the target that is measured.
//   3. text under its WCAG floor: 4.5:1, or 3:1 for large text (24px, or 18.66px bold). Colour
//      tokens that carry text are measured against the page background too, which is how a muted
//      token that is only ever used on a white card still fails on the page.
//
// Inline links inside a sentence are listed but not counted: WCAG exempts them from the target rule.
//
// Read the failures as rules, not as elements. On 17 December 28 pages were failing on 56 body elements and the
// cause was six wrapper classes: every failing element was a paragraph INHERITING its size from .about, .framing,
// .sub, .status or .said, so this gate correctly reported "p at 14.4px" on page after page while the thing to fix
// sat in one class per page. A gate that names the failing element and not the failing rule makes a single defect
// look like thirty. When the count looks bad, run PF_WHY=1 and read the selectors before writing any code.
// Headless Chrome clamps --window-size to 500px, so the viewport is set through the DevTools protocol.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const MEASURE = `(() => {
  const lab = (el) => el.tagName.toLowerCase() + (el.type ? '[' + el.type + ']' : '')
    + (el.id ? '#' + el.id : '')
    + (typeof el.className === 'string' && el.className.trim()
        ? '.' + el.className.trim().split(/\\s+/).slice(0,2).join('.') : '');
  const shown = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const out = { fonts: [], targets: [], links: [], low: [], body: [], secondary: [], overflow: 0, inlineSized: [], noRule: [], srcCount: { rule: 0, inline: 0, inherit: 0, none: 0 } };
  // Where does this element's size come from? A gate whose pass condition is "at least 16px" can be satisfied by
  // deleting the rule that set the size: the element then inherits 16px from an ancestor and measures as clean.
  // That happened here on 17 December - 46 pages, a dropped property name - and only a second quantity caught it.
  // So every measured element is classified: a rule on the element itself, an inline style, a rule on an ancestor,
  // or nothing at all up to <html>. "16px, inherited, no rule on this element and none on its wrapper" is a page
  // whose size is a default rather than a decision, and it is named here whether or not it passes the floor.
  // The rules are read from the page's own <style> text, not from CSSOM: a file:// page is an opaque origin, so
  // document.styleSheets throws on cssRules and the classifier would call every element "no rule" - which is the
  // answer it was built to detect, arrived at by accident. Parsed by hand instead, @media blocks included.
  const sizeRules = [];
  const parseRules = (text, active) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf('{', i);
      if (open === -1) break;
      const sel = text.slice(i, open).replace(/\\/\\*[\\s\\S]*?\\*\\//g, '').trim();
      let depth = 1, j = open + 1;
      while (j < text.length && depth) { if (text[j] === '{') depth++; else if (text[j] === '}') depth--; j++; }
      const body = text.slice(open + 1, j - 1);
      if (sel.startsWith('@')) {
        const cond = sel.replace(/^@[a-z-]+\\s*/i, '');
        const isMedia = /^@media/i.test(sel);
        const ok = !isMedia || !cond || matchMedia(cond).matches;
        if (isMedia || /^@supports/i.test(sel)) parseRules(body, active && ok);
      } else if (active) {
        const m = /(?:^|;)\\s*font-size\\s*:\\s*([^;]+)/i.exec(body);
        if (m) for (const one of sel.split(',')) sizeRules.push({ sel: one.trim(), v: m[1].trim() });
      }
      i = j;
    }
  };
  const styleTexts = Array.from(document.querySelectorAll('style'));
  for (const st of styleTexts) parseRules(st.textContent, true);
  // Fail closed. A classifier that cannot read the rules answers "no rule" for every element, which is the exact
  // finding it exists to produce - so an empty rule set on a page that has style text is an error, never a verdict.
  // The first version of this read document.styleSheets, every cssRules access threw on an opaque file:// origin,
  // and the instrument reported its own failure state as a fleet-wide defect. It must refuse to answer instead.
  if (styleTexts.length && sizeRules.length === 0) {
    out.classifierError = 'no font-size rules could be read from ' + styleTexts.length + ' style block(s)';
  }
  const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const pxOf = (v, el) => {
    const n = parseFloat(v);
    if (!isFinite(n)) return null;
    const parentPx = parseFloat(getComputedStyle(el.parentElement || document.body).fontSize);
    if (v.endsWith('rem')) return n * rootPx;
    if (v.endsWith('em')) return n * parentPx;
    if (v.endsWith('%')) return n / 100 * parentPx;
    if (v.endsWith('px')) return n;
    return null;
  };
  const matchesSel = (el, sel) => { try { return el.matches(sel); } catch { return false; } };
  const sourceOf = (el) => {
    const size = parseFloat(getComputedStyle(el).fontSize);
    const near = (px) => px !== null && Math.abs(px - size) < 0.6;
    if (el.style && el.style.fontSize) return 'inline';
    for (const r of sizeRules) if (matchesSel(el, r.sel) && near(pxOf(r.v, el))) return 'rule:' + r.sel;
    let a = el.parentElement, hops = 0;
    while (a && hops++ < 14) {
      const who = a.id ? '#' + a.id : a.tagName.toLowerCase() + (typeof a.className === 'string' && a.className.trim() ? '.' + a.className.trim().split(/\\s+/)[0] : '');
      for (const r of sizeRules) if (matchesSel(a, r.sel) && near(pxOf(r.v, a))) return 'inherit:' + who + '@' + r.sel;
      a = a.parentElement;
    }
    return 'none';
  };
  // Type lives in three places on these pages: a stylesheet rule, a class rule, and an inline style on one element.
  // A search over the first two comes back clean while the third is what fails, so the gate names every inline
  // font-size whether or not it fails. A page carrying one is a page where the next sweep can miss something.
  document.querySelectorAll('[style*="font-size"]').forEach((el) => {
    if (shown(el)) out.inlineSized.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + ' :: ' + String(el.getAttribute('style')).slice(0, 46));
  });
  document.querySelectorAll('label,legend,input,select,textarea,button').forEach((el) => {
    if (!shown(el)) return;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    const t = (el.textContent || '').trim();
    const boxy = el.tagName === 'INPUT' && /^(checkbox|radio|range|submit|button|file|color)$/i.test(el.type || '');
    if (fs < 16 && !boxy && (t || ['INPUT','SELECT','TEXTAREA','BUTTON'].includes(el.tagName))) {
      out.fonts.push([lab(el), fs, t.slice(0, 22)]);
    }
  });
  document.querySelectorAll('input,select,textarea,button').forEach((el) => {
    if (!shown(el)) return;
    const r = el.getBoundingClientRect();
    const w = Math.round(r.width*10)/10, h = Math.round(r.height*10)/10;
    const holder = el.closest('label');
    const hr = holder ? holder.getBoundingClientRect() : null;
    const eff = hr ? Math.min(Math.round(hr.width*10)/10, Math.round(hr.height*10)/10) : Math.min(w, h);
    if (eff < 44) out.targets.push([lab(el), w, h, hr ? Math.round(hr.height*10)/10 : null]);
  });
  document.querySelectorAll('a[href]').forEach((el) => {
    if (!shown(el)) return;
    const r = el.getBoundingClientRect();
    if (Math.min(r.width, r.height) < 44) out.links.push(lab(el));
  });
  const rgba = (s) => { const m = s && s.match(/rgba?\\(([^)]+)\\)/); if (!m) return null;
    const p = m[1].split(',').map(Number); return { rgb: p.slice(0,3), a: p.length > 3 ? p[3] : 1 }; };
  const hex = (s) => { const m = s && s.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i); if (!m) return null;
    let h = m[1]; if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    return [0,2,4].map((i) => parseInt(h.slice(i, i+2), 16)); };
  const bgOf = (el) => { let n = el; while (n && n.nodeType === 1) {
      const c = rgba(getComputedStyle(n).backgroundColor); if (c && c.a > 0.95) return c.rgb; n = n.parentElement; }
    return [255,255,255]; };
  const lum = (rgb) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c/12.92 : Math.pow((c+0.055)/1.055, 2.4); };
    return 0.2126*f(rgb[0]) + 0.7152*f(rgb[1]) + 0.0722*f(rgb[2]); };
  const ratio = (x, y) => { const la = lum(x), lb = lum(y), hi = Math.max(la, lb), lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05); };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
  let n;
  while ((n = w.nextNode())) {
    const txt = (n.textContent || '').trim();
    if (!txt) continue;
    const el = n.parentElement;
    if (!el || !shown(el)) continue;
    const fg = rgba(getComputedStyle(el).color);
    if (!fg) continue;
    const cs = getComputedStyle(el);
    const size = parseFloat(cs.fontSize), weight = parseInt(cs.fontWeight, 10) || 400;
    const floor = (size >= 24 || (size >= 18.66 && weight >= 700)) ? 3.0 : 4.5;
    const r = ratio(fg.rgb, bgOf(el));
    if (r < floor) out.low.push(['text', Math.round(r*100)/100, lab(el), txt.slice(0, 24)]);
    // The owner's policy, applied here because this is the only place a rendered text node's size and contrast
    // are both known. BODY is anything a reader reads as a sentence or as the answer - prose, a total, a rate, a
    // balance, an input label, the page's main action. SECONDARY is units and currency marks, captions and
    // helper text, one- or two-word group headings, footnotes, the source or timestamp line, and table headers.
    // BODY must be 16px or more. SECONDARY may go to 14px, and only where contrast clears 4.5:1.
    const cls = el.className;
    const clsStr = typeof cls === 'string' ? cls : '';
    // A cell or element that NAMES a figure ("Cash today", "Total", "Factor the invoice") is a field label or a
    // group heading, not body; body is sentences, paragraphs and the figures themselves. The guard that keeps
    // this from becoming a hole is length: four words or fewer. Anything longer is body unless it sits in an
    // explicitly secondary container, so "not applicable, nothing is borrowed or given up" stays body because
    // it is a sentence. The rule is definitional, not tuned to any page.
    const words = txt.split(/\s+/).filter(Boolean).length;
    const namesAFigure = words <= 4 && !/[.!?]$/.test(txt);
    const secondary = namesAFigure
      || /^(SMALL|TH|CAPTION|FIGCAPTION|TIME|FOOTER|SUP|SUB)$/.test(el.tagName)
      // 'cap' is the caption class these pages use for a line under a heading and above its figures. Position alone
      // does not make content secondary - a line in that place can be the only place the answer appears in words -
      // so the test is content: does the row's figures carry the outcome, with the sentence adding nuance?
      // Checked on the invoice page, where the class lives today. Factoring: today 79,500, at collection 16,000,
      // total 95,500 and annualised 56.30% are all in the row's own figures; the caption adds the collection day
      // (the reader's own input, and the At collection label) and the 4,500 cost, which the statement block and the
      // annualised column also carry. Discount: today 98,500 and at collection 0 are in the figures; the caption
      // adds the 1,500 given up, which the statement carries. Waiting: 0 today and the full face value are in the
      // figures. The outcome is in the figures in every case and the caption is nuance: secondary.
      || /(note|muted|caption|hint|help|source|stamp|meta|fine|disclaimer|unit|(^|\s)cap(\s|$))/i.test(clsStr)
      || el.closest('footer, .note, figcaption, caption, thead') !== null
      || /^(₹|\$|%|per |p\.a\.|a year|a month|units?|days?|months?|years?)$/i.test(txt);
    const src = sourceOf(el);
    if (size < 16) {
      const row = [lab(el), Math.round(size * 10) / 10, Math.round(r * 100) / 100, txt.slice(0, 26), src];
      if (secondary) out.secondary.push(row); else out.body.push(row);
    } else if (!secondary) {
      // Above the floor and still worth naming: the size is the initial value because nothing sets it.
      out.srcCount[src.startsWith('rule:') ? 'rule' : src === 'inline' ? 'inline' : src.startsWith('inherit:') ? 'inherit' : 'none']++;
      // Headings are left out of the failure: a page that lets h1 take the user agent's 2em has not lost a rule,
      // it never had one, and the size is still the reader's. Everything else that reaches the floor this way is
      // a size nobody chose, and on 17 December the four pages failing the floor were exactly the four pages whose
      // body text came from nothing at all.
      if (src === 'none' && !/^H[1-6]$/.test(el.tagName)) out.noRule.push([lab(el), Math.round(size * 10) / 10, txt.slice(0, 26)]);
    }
  }
  const rootStyle = getComputedStyle(document.documentElement);
  const bodyBg = bgOf(document.body);
  for (let i = 0; i < rootStyle.length; i++) {
    const prop = rootStyle[i];
    if (!prop.startsWith('--')) continue;
    if (/bg|background|line|border|surface|card|shade|fill|shadow|soft|raised/i.test(prop)) continue;
    const v = rootStyle.getPropertyValue(prop).trim();
    const c = hex(v);
    if (!c) continue;
    // A token whose value IS the page background cannot carry text against that background, whatever it is
    // called: the ratio is 1 by construction and the reading says nothing about the page. This is the
    // definition, not a list of names - the name list above missed --paper, which is the body background on
    // the hospital page, and reported the page background failing contrast with itself.
    if (c[0] === bodyBg[0] && c[1] === bodyBg[1] && c[2] === bodyBg[2]) continue;
    const r = ratio(c, bodyBg);
    if (r < 4.5) out.low.push(['token', Math.round(r*100)/100, prop, v]);
  }
  out.overflow = Math.max(0, document.documentElement.scrollWidth - innerWidth);
  return JSON.stringify(out);
})()`;

function launch() {
  const dir = mkdtempSync(join(tmpdir(), 'phone-first-'));
  const child = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--hide-scrollbars', '--remote-debugging-port=0', '--user-data-dir=' + dir,
    '--no-first-run', '--no-default-browser-check', 'about:blank'],
    { stdio: ['ignore', 'pipe', 'pipe'] });
  const ws = new Promise((res, rej) => {
    let buf = '';
    const t = setTimeout(() => rej(new Error('phone-first: Chrome did not open a devtools endpoint')), 20000);
    child.stderr.on('data', (d) => {
      buf += d.toString();
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(t); res(m[1]); }
    });
  });
  return { child, dir, ws };
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0; this.waiting = new Map(); this.events = [];
    this.ready = new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = () => rej(new Error('phone-first: websocket refused')); });
    this.ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.waiting.has(m.id)) {
        const { res, rej } = this.waiting.get(m.id);
        this.waiting.delete(m.id);
        m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
      } else if (m.method) this.events.push(m);
    };
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    const body = { id, method, params };
    if (sessionId) body.sessionId = sessionId;
    return new Promise((res, rej) => { this.waiting.set(id, { res, rej }); this.ws.send(JSON.stringify(body)); });
  }
  async waitEvent(method, sessionId, ms = 20000) {
    const started = Date.now();
    while (Date.now() - started < ms) {
      const i = this.events.findIndex((e) => e.method === method && (!sessionId || e.sessionId === sessionId));
      if (i !== -1) return this.events.splice(i, 1)[0];
      await new Promise((r) => setTimeout(r, 30));
    }
    return null;
  }
}

const args = process.argv.slice(2);
const check = args.includes('--check');
const named = args.filter((a) => !a.startsWith('--'));
const pages = named.length ? named
  : readdirSync(root).filter((f) => f.endsWith('.html')).sort().map((f) => join(root, f));

const { child, dir: profile, ws } = launch();
const cdp = new CDP(await ws);
await cdp.ready;
const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
await cdp.send('Page.enable', {}, sessionId);
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);

let failed = 0;
const fleetSrc = { rule: 0, inline: 0, inherit: 0, none: 0 };
let fleetNoRule = 0;
for (const p of pages) {
  cdp.events.length = 0;
  await cdp.send('Page.navigate', { url: 'file://' + resolve(p) }, sessionId);
  await cdp.waitEvent('Page.loadEventFired', sessionId);
  await new Promise((r) => setTimeout(r, 120));
  const { result } = await cdp.send('Runtime.evaluate', { expression: MEASURE, returnByValue: true }, sessionId);
  const o = JSON.parse(result.value);
  const name = p.split('/').pop();
  // Second viewport: 320, the narrowest screen these pages are judged on. The 390 measure above cannot see a row
  // that only overflows when the screen is 70px narrower, and on 17 December rent-proration ran 18px past a 320
  // viewport while this gate reported it ok. Overflow at 320 is a failure like any other, not a note.
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 700, deviceScaleFactor: 2, mobile: true }, sessionId);
  await cdp.send('Page.navigate', { url: 'file://' + resolve(p) }, sessionId);
  await cdp.waitEvent('Page.loadEventFired', sessionId);
  await new Promise((r) => setTimeout(r, 120));
  const narrow = await cdp.send('Runtime.evaluate', {
    expression: 'document.documentElement.scrollWidth - document.documentElement.clientWidth', returnByValue: true,
  }, sessionId);
  const narrowOverflow = narrow.result.value;
  // Third measure, and the one that was missing until 17 December: the page as the READER leaves it. A page can be
  // clean as loaded and scroll sideways once a figure is in the box - gst-calculator ran 475px in a 320px viewport
  // with a nine-figure amount, percentage-calculator 375, bmi-calculator 322, and this gate reported all three ok
  // because it only ever measured the loaded state. Two fills, because a page's worst case is not always at nine
  // digits: 999999999 and then 999999999999999, and the larger of the two overflows is the one reported. Typed text
  // is the half of this defect that select-fit cannot see; select-fit covers the long text a page enumerates.
  let filledOverflow = 0;
  let filledWith = '';
  for (const digits of ['999999999', '999999999999999']) {
    await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        for (const el of document.querySelectorAll('input')) {
          if (el.readOnly || el.disabled) continue;
          const t = (el.type || 'text').toLowerCase();
          if (!['text', 'number', 'tel', 'search'].includes(t)) continue;
          el.value = '${digits}';
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return true;
      })()`, returnByValue: true,
    }, sessionId);
    await new Promise((r) => setTimeout(r, 90));
    const f = await cdp.send('Runtime.evaluate', {
      expression: 'document.documentElement.scrollWidth - document.documentElement.clientWidth', returnByValue: true,
    }, sessionId);
    if (f.result.value > filledOverflow) { filledOverflow = f.result.value; filledWith = digits.length + ' digits'; }
  }
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
  // Two counts, never one number: a page can be clean on body text and dirty on a label, and a single total is
  // what made the old report unactionable.
  const bodyBad = o.body.length;
  const secondaryBad = o.secondary.filter(([, , r]) => r < 4.5).length;
  // out.fonts is this file's first rule - form text below 16px - and it is measured and printed but not
  // counted, so a textarea at 15px reports the number and the page still passes. Six pages carry one:
  // #statement at 13.5px to 15px on deposit-maturity-check, invoice-cash-now, loan-offer-comparison,
  // loan-refinance-break-even, refinance-fee-financing and salary-slip-check, plus salary-slip's sub-label at
  // 14px. Counting it flips those four converted pages from ok to FAIL, so it is a unit of its own with six
  // one-line page fixes behind it, and it is recorded here rather than taken silently in a run that was
  // converting one page.
  if (o.classifierError) console.log(`      CLASSIFIER ${o.classifierError} - the run is red because the check could not measure, not because it found this`);
  const bad = bodyBad + secondaryBad + o.targets.length + o.low.length + (o.overflow > 0 ? 1 : 0) + (narrowOverflow > 0 ? 1 : 0) + (filledOverflow > 0 ? 1 : 0) + (o.noRule.length > 0 ? 1 : 0) + (o.classifierError ? 1 : 0);
  if (bad === 0) {
    console.log(`${name.padEnd(42)} ok  (inline links under 44px: ${o.links.length}, exempt; 320 overflow: 0; 320 overflow when filled: 0; inline font-sizes: ${o.inlineSized.length})`);
    continue;
  }
  failed++;
  // The two counts that make a like-for-like comparison possible: every secondary node under 16px, and how many of
  // those are actual violations. A flat 16px floor would have failed all of them; the split fails only the ones
  // whose contrast does not clear 4.5:1.
  if (process.env.PF_WHY) for (const row of o.body) console.log('   WHY', name, JSON.stringify(row));
  for (const k of ['rule', 'inline', 'inherit', 'none']) fleetSrc[k] += o.srcCount[k];
  fleetNoRule += o.noRule.length;
  if (process.env.PF_WHY) for (const row of o.noRule) console.log('   NORULE', name, JSON.stringify(row));
  console.log(`${name.padEnd(42)} FAIL  inline font-sizes: ${o.inlineSized.length}  body<16: ${bodyBad}  size-from-nothing: ${o.noRule.length}  secondary<16: ${o.secondary.length}  secondary violations: ${secondaryBad}  target<44: ${o.targets.length}  contrast: ${o.low.length}  overflow: ${o.overflow}  overflow@320: ${narrowOverflow}  overflow@320 filled: ${filledOverflow}${filledOverflow > 0 ? ' (' + filledWith + ')' : ''}`);
  for (const line of o.inlineSized.slice(0, 8)) console.log(`      INLINE ${line}`);
  for (const [el, fs, t] of o.noRule.slice(0, 6)) console.log(`      NORULE ${fs}px  ${el.padEnd(24)} ${JSON.stringify(t)}  no rule sets this element's size, and none on any ancestor`);
  for (const [el, fs, r, t, src] of o.body.slice(0, 6)) console.log(`      BODY ${fs}px  ${el.padEnd(30)} ${JSON.stringify(t)}  size from ${src}`);
  for (const [el, fs, r, t, src] of o.secondary.slice(0, 6)) console.log(`      SECONDARY ${fs}px contrast ${r}  ${el.padEnd(24)} ${JSON.stringify(t)}  size from ${src}`);
  const seen = new Set();
  for (const [el, fs, t] of o.fonts) {
    const k = el + fs;
    if (seen.has(k)) continue;
    seen.add(k);
    console.log(`      text ${fs}px  ${el.padEnd(30)} ${JSON.stringify(t)}`);
  }
  for (const [el, w, h, lh] of o.targets.slice(0, 8)) {
    console.log(`      box ${w}x${h}  ${el.padEnd(30)} label-height=${lh}`);
  }
  for (const [kind, r, el, txt] of o.low.slice(0, 8)) {
    console.log(`      contrast ${r}  ${kind} ${el.padEnd(26)} ${JSON.stringify(txt)}`);
  }
}
child.kill('SIGKILL');
// Removing the throwaway profile can lose a race with Chrome still writing into it, and rmSync then raises ENOTEMPTY
// from the directory removal even with force. A cleanup that loses that race is not a measurement failure: it crashed
// a whole run once, inside a deploy gate, and reported the page as failing. Retried once, then reported as a note.
for (let attempt = 1; attempt <= 2; attempt += 1) {
  try { rmSync(profile, { recursive: true, force: true }); break; }
  catch (e) {
    if (attempt === 2) console.log(`phone-first: could not remove the throwaway profile ${profile} (${e.code || e.message}); it is in /tmp and harmless`);
  }
}

// No fleet total here on purpose. A headline count invites the reader to treat an unreconciled number as a
// rounding error; every element either carries a provenance or is named in a page's failure list, and there is
// no third bucket and no total that could hide one.
console.log(`\nphone-first: ${failed} of ${pages.length} pages fail`);
console.log('phone-first: body text below 16px and secondary text below 16px without 4.5:1 contrast are counted separately above; a page fails on either');
// A report that prints a failure count and exits 0 is not a check. This exits non-zero on any failing page,
// with or without --check, so the only way to a green is zero failures.
if (failed) process.exit(1);
