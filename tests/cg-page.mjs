// The capital-gains page, measured in a browser rather than reasoned about from the source.
//
// Run:  node tests/cg-page.mjs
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
const page = join(here, '..', 'capital-gains-check.html');

// The oracle: rupees as numbers, tax rounded to the paise with Math.round. It knows nothing about the page.
function oracle({ buy, sell, sale, cost, used = 0 }) {
  const months = (a, b) => (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) - (b.getDate() < a.getDate() ? 1 : 0);
  const held = months(new Date(buy), new Date(sell)) > 12 ? 'long' : 'short';
  const gain = Math.round(sale * 100) - Math.round(cost * 100);      // paise, from rupees
  if (gain <= 0) return { held, gainPaise: gain, taxPaise: 0 };
  const left = Math.max(0, 12500000 - Math.round(used * 100));
  const taxable = held === 'long' ? Math.max(0, gain - left) : gain;
  const rate = held === 'long' ? 0.125 : 0.20;
  return { held, gainPaise: gain, taxPaise: Math.round(taxable * rate) };
}

const CASES = [
  { name: 'long-term gain below the exemption', buy: '2023-02-15', sell: '2024-09-10', sale: 250000, cost: 150000 },
  { name: 'long-term gain exactly at the exemption', buy: '2023-02-15', sell: '2024-09-10', sale: 275000, cost: 150000 },
  { name: 'one hundred rupees above it', buy: '2023-02-15', sell: '2024-09-10', sale: 275100, cost: 150000 },
  { name: 'a large long-term gain', buy: '2023-02-15', sell: '2024-09-10', sale: 650000, cost: 150000 },
  { name: 'short-term, held eleven months', buy: '2024-09-10', sell: '2025-08-10', sale: 250000, cost: 150000 },
  { name: 'exactly twelve months is still short-term', buy: '2024-08-01', sell: '2025-08-01', sale: 250000, cost: 150000 },
  { name: 'twelve months and one day is long-term', buy: '2024-08-01', sell: '2025-08-02', sale: 250000, cost: 150000 },
  { name: 'a loss', buy: '2023-02-15', sell: '2024-09-10', sale: 100000, cost: 150000 },
  { name: 'the exemption already used up', buy: '2023-02-15', sell: '2024-09-10', sale: 250000, cost: 150000, used: 125000 },
  { name: 'a part of the exemption already used', buy: '2023-02-15', sell: '2024-09-10', sale: 250000, cost: 150000, used: 50000 },
];

const dir = mkdtempSync(join(tmpdir(), 'cg-'));
const child = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check',
  'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
const wsUrl = await new Promise((res, rej) => {
  let buf = '';
  const t = setTimeout(() => rej(new Error('cg-page: no devtools endpoint')), 20000);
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

// The page has to be the thing being measured, so every case is typed into it and read back off the page.
const run = async (c) => evaluate(`(() => {
  const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  set('buy', ${JSON.stringify(c.buy)}); set('sell', ${JSON.stringify(c.sell)});
  set('sale', ${JSON.stringify(String(c.sale))}); set('cost', ${JSON.stringify(String(c.cost))});
  set('used', ${JSON.stringify(String(c.used || 0))});
  return JSON.stringify({
    head: document.getElementById('verdictHead').textContent,
    figure: document.getElementById('verdictFigure').textContent,
    why: document.getElementById('verdictWhy').textContent,
    tax: document.getElementById('lTax').textContent,
    held: document.getElementById('lHeld').textContent,
    err: document.getElementById('err').textContent
  });
})()`).then(JSON.parse);

const rupees = (paise) => {
  const sign = paise < 0 ? '-' : '';
  const a = Math.abs(paise);
  return sign + Math.round(a / 100);
};

for (const c of CASES) {
  const want = oracle(c);
  const got = await run(c);
  // The page prints rupees with paise, so the comparison is made in paise: a figure that is right to the rupee and
  // wrong in the paise is still wrong.
  const shownPaise = Math.round(Number(String(got.tax).replace(/[^0-9.]/g, '')) * 100);
  check(`${c.name}: the page shows the oracle's tax`, shownPaise === want.taxPaise, { shownPaise, want: want.taxPaise, head: got.head });
  check(`${c.name}: the holding line agrees`, /long-term/.test(got.held) === (want.held === 'long'), { held: got.held, want: want.held });
}

// Structure the shell requires, checked on the rendered page rather than on the source.
const shape = JSON.parse(await evaluate(`JSON.stringify({
  live: document.querySelectorAll('[aria-live]').length,
  liveValue: document.querySelectorAll('[aria-live="polite"]').length,
  textareas: document.querySelectorAll('textarea').length,
  // CONTROLS BY ATTRIBUTE, NOT BY THEIR WORDS. Counting buttons whose text matched /copy/i went green on a page that
  // had a copy control whose label did not say "copy" - the deposit page - so a probe keyed to words cannot see the
  // thing it exists to catch. This page has no recipient and therefore should have no copy control at all, which is
  // a claim about a control; it is now asserted on the control's identity.
  copyControls: document.querySelectorAll('#copy, [data-copies], #copyRow button#copy, button[data-copy]').length,
  smallInputs: Array.from(document.querySelectorAll('input')).filter((i) => parseFloat(getComputedStyle(i).fontSize) < 16).length,
  provenance: document.getElementById('provenance').textContent.length,
  overflow390: document.documentElement.scrollWidth - innerWidth
})`));
check('one live region, and it is polite', shape.live === 1 && shape.liveValue === 1, shape);
check('no letter and no copy control, because this page has no recipient', shape.textareas === 0 && shape.copyControls === 0, shape);
check('no input under 16px', shape.smallInputs === 0, shape);
check('the provenance paragraph is on the page', shape.provenance > 80, shape);
check('nothing overflows at 390', shape.overflow390 === 0, shape);

// The same inputs twice, to catch a render that depends on something other than its inputs.
const a = await run(CASES[3]);
const b = await run(CASES[3]);
check('the same figures render the same answer twice', a.figure === b.figure && a.why === b.why, { a: a.figure, b: b.figure });

// A sale before the rules changed must be refused rather than answered with the wrong rate.
const old = await run({ buy: '2022-01-10', sell: '2023-06-10', sale: 300000, cost: 100000 });
check('a sale before 23 July 2024 is refused with a reason', /23 July 2024/.test(old.err) && old.figure === '—', { err: old.err, figure: old.figure });

console.log(`\ncg-page: ${CASES.length * 2 + 7} checks, ${failures} failing`);
child.kill();
process.exit(failures ? 1 : 0);
