// The capital-gains page, measured in a browser rather than reasoned about from the source.
//
// Run:  node tests/rb-page.mjs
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
const page = join(here, '..', 'rebate-156-check.html');

// The oracle: the section restated independently, from the section text and in rupees rather than paise.
const LIMITS = { new: [1200000, 60000], old: [500000, 12500] };
function oracle({ income, tax, regime }) {
  const [limit, cap] = LIMITS[regime];
  let rebate;
  if (income <= limit) rebate = Math.min(tax, cap);
  else if (regime === 'new') rebate = tax > (income - limit) ? tax - (income - limit) : 0;
  else rebate = 0;
  if (rebate > tax) rebate = tax;
  return { rebate, after: tax - rebate };
}

const CASES = [
  { name: 'exactly at the section 202(1) limit', regime: 'new', income: 1200000, tax: 60000 },
  { name: 'just above it, inside the relief band', regime: 'new', income: 1205000, tax: 61500 },
  { name: 'just above it, with tax below the excess', regime: 'new', income: 1205000, tax: 3000 },
  { name: 'well inside the limit', regime: 'new', income: 1100000, tax: 50000 },
  { name: 'exactly at the lower limit, tax above the cap', regime: 'old', income: 500000, tax: 30000 },
  { name: 'exactly at the lower limit, tax under the cap', regime: 'old', income: 500000, tax: 12500 },
  { name: 'above the lower limit, where no relief applies', regime: 'old', income: 600000, tax: 32500 },
  { name: 'far above the limit, tax well over the excess', regime: 'new', income: 2000000, tax: 300000 },
];

const dir = mkdtempSync(join(tmpdir(), 'cg-'));
const child = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check',
  'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
const wsUrl = await new Promise((res, rej) => {
  let buf = '';
  const t = setTimeout(() => rej(new Error('rb-page: no devtools endpoint')), 20000);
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
  set('regime', ${JSON.stringify('PLACEHOLDER')});
  set('income', ${JSON.stringify('X')});
  set('taxPayable', ${JSON.stringify('Y')});
  return JSON.stringify({
    head: document.getElementById('verdictHead').textContent,
    figure: document.getElementById('verdictFigure').textContent,
    why: document.getElementById('verdictWhy').textContent,
    err: document.getElementById('err').textContent,
    rebate: document.getElementById('lRebate').textContent,
    after: document.getElementById('lAfter').textContent
  });
})()`.replace('"PLACEHOLDER"', JSON.stringify(c.regime)).replace('"X"', JSON.stringify(String(c.income))).replace('"Y"', JSON.stringify(String(c.tax)))).then(JSON.parse);

const paise = (text) => Math.round(Number(String(text).replace(/[^0-9.]/g, '')) * 100);

for (const c of CASES) {
  const want = oracle(c);
  const got = await run(c);
  check(`${c.name}: the rebate is the oracle's`, paise(got.rebate) === want.rebate * 100, { got: got.rebate, want: want.rebate });
  check(`${c.name}: the tax left is the oracle's`, paise(got.after) === want.after * 100, { got: got.after, want: want.after });
}

// The relief band has to read as relief, not as a smaller bill for no stated reason.
const relief = await run(CASES[1]);
check('the relief band says what crossing the limit costs', /costs that much|over the limit/i.test(relief.head + ' ' + relief.why), { head: relief.head });

const shape = JSON.parse(await evaluate(`JSON.stringify({
  live: document.querySelectorAll('[aria-live]').length,
  polite: document.querySelectorAll('[aria-live="polite"]').length,
  smallInputs: Array.from(document.querySelectorAll('input,select')).filter((i) => parseFloat(getComputedStyle(i).fontSize) < 16).length,
  provenance: document.getElementById('provenance').textContent,
  asOf: document.getElementById('asOf').textContent,
  act: /156/.test(document.body.textContent) && /2025/.test(document.body.textContent),
  overflow390: document.documentElement.scrollWidth - innerWidth
})`));
check('one live region, and it is polite', shape.live === 1 && shape.polite === 1, shape);
check('no control under 16px', shape.smallInputs === 0, shape);
check('the page names section 156 and the 2025 Act', shape.act === true, shape);
check('the provenance carries a source and a read date', /incometaxindia|https?:/.test(shape.provenance) && /2026/.test(shape.provenance), shape.provenance.slice(0, 120));
check('the page states the period and the build date', /Applies to/.test(shape.asOf) && /Built on/.test(shape.asOf), shape.asOf.slice(0, 140));
check('nothing overflows at 390', shape.overflow390 === 0, shape);

const zero = await run({ regime: 'new', income: 0, tax: 0 });
check('a zero income is refused', /zero/i.test(zero.err) && zero.figure === '—', { err: zero.err });
// The income and tax are put back to valid figures first: the page reports the first fault it finds, so a test that
// leaves a zero income in the form measures the income check rather than the regime check.
const noRegime = await evaluate(`(() => {
  const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  set('income', '1200000'); set('taxPayable', '60000'); set('regime', '');
  return document.getElementById('err').textContent;
})()`);
check('a missing regime is refused', /rates/i.test(noRegime), { err: noRegime });

const a = await run(CASES[3]);
const b = await run(CASES[3]);
check('the same figures render the same answer twice', a.figure === b.figure && a.why === b.why, { a: a.figure, b: b.figure });

console.log(`\nrb-page: ${CASES.length * 2 + 9} checks, ${failures} failing`);
child.kill();
process.exit(failures ? 1 : 0);
