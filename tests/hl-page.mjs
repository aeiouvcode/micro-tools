// The capital-gains page, measured in a browser rather than reasoned about from the source.
//
// Run:  node tests/hl-page.mjs
//
// Every case is worked out twice: once by the page, once by the oracle below, which is written with ordinary
// floating-point rupees and Math.round instead of the page's integer paise. Two implementations that disagree
// are a bug in one of them; two that agree after being written differently are evidence about both.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const here = dirname(fileURLToPath(import.meta.url));
const page = join(here, '..', 'home-loan-caps-check.html');

// The oracle: the published caps applied independently, in rupees.
function oracle({ regime, interest, principal, other80C = 0 }) {
  if (regime === 'new') return { interestAllowed: 0, principalAllowed: 0, total: 0 };
  const interestAllowed = Math.min(interest, 200000);
  const room = Math.max(0, 150000 - other80C);
  const principalAllowed = Math.min(principal, room);
  return { interestAllowed, principalAllowed, total: interestAllowed + principalAllowed };
}

const CASES = [
  { name: 'interest over the cap, principal part-way through 80C', regime: 'old', interest: 250000, principal: 200000, other80C: 50000 },
  { name: 'both inside their caps', regime: 'old', interest: 150000, principal: 100000, other80C: 0 },
  { name: 'the 80C ceiling already used', regime: 'old', interest: 250000, principal: 200000, other80C: 150000 },
  { name: 'other contributions past the ceiling', regime: 'old', interest: 100000, principal: 50000, other80C: 200000 },
  { name: 'a little room left in 80C', regime: 'old', interest: 100000, principal: 50000, other80C: 140000 },
  { name: 'the section 202(1) rates, where neither applies', regime: 'new', interest: 250000, principal: 200000, other80C: 0 },
];

const dir = mkdtempSync(join(tmpdir(), 'cg-'));
const child = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check',
  'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
const wsUrl = await new Promise((res, rej) => {
  let buf = '';
  const t = setTimeout(() => rej(new Error('hl-page: no devtools endpoint')), 20000);
  child.stderr.on('data', (d) => { buf += d.toString(); const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); res(m[1]); } });
});
const ws = new WebSocket(wsUrl);
let id = 0; const waiting = new Map();
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && waiting.has(m.id)) { const { res, rej } = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
};
const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
  const i = ++id; waiting.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
});
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.enable', {}, sessionId);
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
await send('Page.navigate', { url: 'file://' + resolve(page) }, sessionId);
await new Promise((r) => setTimeout(r, 800));

const evaluate = async (expression) => {
  const { result } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
  return result.value;
};

let failures = 0;
const check = (name, ok, detail) => {
  if (!ok) { failures += 1; console.log(`FAIL  ${name}  ${JSON.stringify(detail)}`); }
  else console.log(`pass  ${name}`);
};

const run = async (c) => evaluate(`(() => {
  const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  set('regime', ${JSON.stringify(c.regime)}); set('property', 'self-occupied');
  set('interest', ${JSON.stringify(String(c.interest))}); set('principal', ${JSON.stringify(String(c.principal))});
  set('other80C', ${JSON.stringify(String(c.other80C || 0))});
  return JSON.stringify({
    head: document.getElementById('verdictHead').textContent,
    figure: document.getElementById('verdictFigure').textContent,
    why: document.getElementById('verdictWhy').textContent,
    err: document.getElementById('err').textContent,
    interestAllowed: document.getElementById('lInterestAllowed').textContent,
    principalAllowed: document.getElementById('lPrincipalAllowed').textContent,
    total: document.getElementById('lTotal').textContent
  });
})()`).then(JSON.parse);

const paise = (text) => Math.round(Number(String(text).replace(/[^0-9.]/g, '')) * 100);

for (const c of CASES) {
  const want = oracle(c);
  const got = await run(c);
  check(`${c.name}: interest allowed`, paise(got.interestAllowed) === want.interestAllowed * 100, { got: got.interestAllowed, want: want.interestAllowed });
  check(`${c.name}: principal allowed`, paise(got.principalAllowed) === want.principalAllowed * 100, { got: got.principalAllowed, want: want.principalAllowed });
  check(`${c.name}: total`, paise(got.total) === want.total * 100, { got: got.total, want: want.total });
}

// The most important sentence on the page, checked as a sentence rather than as a number.
const nr = await run(CASES[5]);
check('the section 202(1) rates are answered with the refusal, not with an error', /allow neither deduction/i.test(nr.head) && nr.err === '', { head: nr.head, err: nr.err });

const shape = JSON.parse(await evaluate(`JSON.stringify({
  live: document.querySelectorAll('[aria-live]').length,
  polite: document.querySelectorAll('[aria-live="polite"]').length,
  smallControls: Array.from(document.querySelectorAll('input,select')).filter((i) => parseFloat(getComputedStyle(i).fontSize) < 16).length,
  provenance: document.getElementById('provenance').textContent,
  asOf: document.getElementById('asOf').textContent,
  overflow390: document.documentElement.scrollWidth - innerWidth
})`));
check('one live region, and it is polite', shape.live === 1 && shape.polite === 1, shape);
check('no control under 16px', shape.smallControls === 0, shape);
check('the provenance carries a source and a read date', /incometaxindia|https?:/.test(shape.provenance) && /2026/.test(shape.provenance), shape.provenance.slice(0, 120));
check('the page states the period and the build date', /Applies to/.test(shape.asOf) && /Built on/.test(shape.asOf), shape.asOf.slice(0, 140));
check('nothing overflows at 390', shape.overflow390 === 0, shape);

const letOut = await evaluate(`(() => { const el = document.getElementById('property'); el.value = 'let-out'; el.dispatchEvent(new Event('change', { bubbles: true })); return document.getElementById('err').textContent; })()`);
check('a let-out property is refused', /let-out/i.test(letOut), { err: letOut });

console.log(`\nhl-page: ${CASES.length * 3 + 7} checks, ${failures} failing`);
child.kill();
process.exit(failures ? 1 : 0);
