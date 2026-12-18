// Screenshot one element's neighbourhood on a page, at a phone width, for a visual read.
//
// Run: node scripts/shot-region.mjs <page.html> "<text the element starts with>" <width> <out.png>
// The crop is the element's box plus 14px above and below, at scale 2, so the sentences are readable
// without shipping a full-page image that has to be squinted at.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const [page, needle, widthArg, out] = process.argv.slice(2);
const width = Number(widthArg || 390);

const FIND = `(() => {
  const needle = ${JSON.stringify(needle)};
  for (const el of document.querySelectorAll('body *')) {
    const t = (el.textContent || '').trim();
    if (t.startsWith(needle)) {
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return JSON.stringify({ top: r.top + scrollY, height: r.height });
    }
  }
  return '';
})()`;

const dir = mkdtempSync(join(tmpdir(), 'shot-'));
const child = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check',
  'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
const wsUrl = await new Promise((res, rej) => {
  let buf = '';
  const t = setTimeout(() => rej(new Error('shot: no devtools endpoint')), 20000);
  child.stderr.on('data', (d) => { buf += d.toString(); const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); res(m[1]); } });
});
const ws = new WebSocket(wsUrl);
let id = 0; const waiting = new Map(); const events = [];
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && waiting.has(m.id)) { const { res, rej } = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
  else if (m.method) events.push(m);
};
const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
  const i = ++id; waiting.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
});
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.enable', {}, sessionId);
await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 2, mobile: true }, sessionId);
await send('Page.navigate', { url: 'file://' + resolve(page) }, sessionId);
await new Promise((r) => setTimeout(r, 900));
const { result } = await send('Runtime.evaluate', { expression: FIND, returnByValue: true }, sessionId);
if (!result.value) { console.error('shot: no element starts with that text'); child.kill(); process.exit(1); }
const box = JSON.parse(result.value);
const shot = await send('Page.captureScreenshot', {
  format: 'png', captureBeyondViewport: true,
  clip: { x: 0, y: Math.max(0, box.top - 14), width, height: Math.ceil(box.height + 28), scale: 2 },
}, sessionId);
writeFileSync(out, Buffer.from(shot.data, 'base64'));
console.log(`shot: ${out}  ${width}px  element ${Math.round(box.height)}px tall`);
child.kill();
process.exit(0);
