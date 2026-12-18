// Reflow check: when a text size goes up, what actually moved?
//
// Run:  node tests/reflow.mjs <before-rev> [after-dir]
//       node tests/reflow.mjs 37b0902            compare that revision's pages with the working tree
//
// Why this exists: "nothing overflows at 390 or 320" is a claim about boxes. 16px where 14.4px used to be is
// eleven percent more type in the same box, so lines wrap differently, a label that fitted on one line can take
// two, and a heading can end up against a neighbour it cleared before. None of that shows as overflow. Eyeballing
// 46 pages to find it would be slow and unaccountable, so the reflow is measured instead and the eye is aimed at
// the elements whose line count actually changed.
//
// For every element that carries its own text, at 390 and at 320, in both trees: font size, line count and
// rendered height. Line count is the number of distinct text-line tops inside the element, which is what a reader
// sees as a line; height alone would confuse a taller line with an extra one.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const before = process.argv[2];
if (!before) { console.error('usage: node tests/reflow.mjs <before-rev>'); process.exit(2); }

const MEASURE = `(() => {
  const lines = (el) => {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const tops = new Set();
    while (w.nextNode()) {
      const t = w.currentNode;
      if (!t.nodeValue || !t.nodeValue.trim()) continue;
      const r = document.createRange(); r.selectNodeContents(t);
      for (const rect of r.getClientRects()) if (rect.width > 0 && rect.height > 0) tops.add(Math.round(rect.top));
    }
    return tops.size;
  };
  const ownText = (el) => Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.nodeValue.trim().length > 1);
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    if (!ownText(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const text = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.nodeValue.trim()).join(' ').replace(/\\s+/g, ' ');
    const key = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '')
      + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/).join('.') : '')
      + '|' + text.slice(0, 40);
    out.push({ key, fs: Math.round(parseFloat(cs.fontSize) * 100) / 100, lines: lines(el),
               h: Math.round(r.height * 10) / 10, text: text.slice(0, 60) });
  }
  return JSON.stringify(out);
})()`;

function launch() {
  const dir = mkdtempSync(join(tmpdir(), 'reflow-'));
  const child = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check',
    'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const ws = new Promise((res, rej) => {
    let buf = '';
    const t = setTimeout(() => rej(new Error('reflow: Chrome did not open a devtools endpoint')), 20000);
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
    this.ready = new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = () => rej(new Error('reflow: websocket refused')); });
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

// The before tree: that revision's pages written to a temp directory. These pages are standalone files, so the
// directory needs nothing else to render.
const pages = readdirSync(root).filter((f) => f.endsWith('.html')).sort();
const tmp = mkdtempSync(join(tmpdir(), 'reflow-before-'));
mkdirSync(tmp, { recursive: true });
for (const p of pages) {
  try { writeFileSync(join(tmp, p), execFileSync('git', ['show', `${before}:${p}`], { cwd: root, maxBuffer: 1 << 26 })); }
  catch { /* page did not exist at that revision: it has no before state to compare */ }
}

const { child, dir: profile, ws } = launch();
const cdp = new CDP(await ws);
await cdp.ready;
const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
await cdp.send('Page.enable', {}, sessionId);

async function measure(file, width, height) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true }, sessionId);
  cdp.events.length = 0;
  await cdp.send('Page.navigate', { url: 'file://' + resolve(file) }, sessionId);
  await cdp.waitEvent('Page.loadEventFired', sessionId);
  await new Promise((r) => setTimeout(r, 100));
  const { result } = await cdp.send('Runtime.evaluate', { expression: MEASURE, returnByValue: true }, sessionId);
  return JSON.parse(result.value);
}

const report = [];
for (const p of pages) {
  const rows = { '390': {}, '320': {} };
  for (const w of [390, 320]) {
    const b = await measure(join(tmp, p), w, w === 390 ? 844 : 700);
    const a = await measure(join(root, p), w, w === 390 ? 844 : 700);
    const bm = new Map(b.map((r) => [r.key, r]));
    rows[w] = a.map((r) => {
      const o = bm.get(r.key);
      return { key: r.key, text: r.text, fsBefore: o ? o.fs : null, fsAfter: r.fs,
               linesBefore: o ? o.lines : null, linesAfter: r.lines, hBefore: o ? o.h : null, hAfter: r.h };
    });
  }
  const changed = [];
  for (const w of [390, 320]) {
    for (const r of rows[w]) {
      if (r.fsBefore === null || r.fsBefore === r.fsAfter) continue;   // size did not move: cannot have reflowed from this change
      if (r.linesBefore === r.linesAfter) continue;                     // same number of lines: nothing to look at
      changed.push({ width: w, ...r });
    }
  }
  if (changed.length) report.push({ page: p, changed });
}

const total = report.reduce((n, r) => n + r.changed.length, 0);
writeFileSync('/tmp/reflow.json', JSON.stringify(report, null, 1));
console.log(`reflow: ${report.length} of ${pages.length} pages have an element whose line count changed`);
console.log(`reflow: ${total} changed-line elements to look at`);
for (const r of report) {
  console.log(`\n${r.page}`);
  for (const c of r.changed) {
    console.log(`  @${c.width} ${c.key}  ${c.fsBefore}->${c.fsAfter}px  lines ${c.linesBefore}->${c.linesAfter}  h ${c.hBefore}->${c.hAfter}  "${c.text}"`);
  }
}
child.kill();
process.exit(0);
