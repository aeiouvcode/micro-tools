// The capital-gains page, measured in a browser rather than reasoned about from the source.
//
// Run:  node tests/at-page.mjs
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
const page = join(here, '..', 'advance-tax-planner.html');

// The oracle: the schedule restated independently, in rupees and floats, from the four percentages rather than
// from the page's engine.
const SCHEDULE = [[15, '15 June'], [45, '15 September'], [75, '15 December'], [100, '15 March']];
function oracle({ tax, paid }) {
  let cumulative = 0;
  const rows = SCHEDULE.map(([pct, label], i) => {
    cumulative += paid[i];
    const required = Math.round(tax * 100 * pct / 100);
    const paidPaise = Math.round(cumulative * 100);
    return { label, required, paid: paidPaise, short: Math.max(0, required - paidPaise) };
  });
  const total = rows.reduce((a, r) => a + r.short, 0);
  const worst = rows.reduce((a, r) => (r.short > a.short ? r : a), rows[0]);
  return { rows, total, worst };
}

const CASES = [
  { name: 'paid exactly what each date asked for', tax: 120000, paid: [18000, 36000, 36000, 30000] },
  { name: 'ahead in June, short at September and December', tax: 120000, paid: [20000, 30000, 30000, 40000] },
  { name: 'nothing paid at all', tax: 120000, paid: [0, 0, 0, 0] },
  { name: 'everything paid in June', tax: 120000, paid: [120000, 0, 0, 0] },
  { name: 'a small tax with rounding', tax: 1000, paid: [150, 0, 0, 0] },
  { name: 'a short June and a full March', tax: 100000, paid: [0, 45000, 30000, 25000] },
];

const dir = mkdtempSync(join(tmpdir(), 'cg-'));
const child = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check',
  'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
const wsUrl = await new Promise((res, rej) => {
  let buf = '';
  const t = setTimeout(() => rej(new Error('at-page: no devtools endpoint')), 20000);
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

// Every case is typed into the page and read back off it, so the page is what is measured.
const run = async (c) => evaluate(`(() => {
  const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  set('year', '2026'); set('tax', ${JSON.stringify(String(c.tax))});
  set('paid15', ${JSON.stringify(String(c.paid[0]))}); set('paid45', ${JSON.stringify(String(c.paid[1]))});
  set('paid75', ${JSON.stringify(String(c.paid[2]))}); set('paid100', ${JSON.stringify(String(c.paid[3]))});
  return JSON.stringify({
    head: document.getElementById('verdictHead').textContent,
    figure: document.getElementById('verdictFigure').textContent,
    why: document.getElementById('verdictWhy').textContent,
    err: document.getElementById('err').textContent,
    rows: [0,1,2,3].map((i) => ({
      due: document.getElementById('r' + i + 'due').textContent,
      short: document.getElementById('r' + i + 'short').textContent
    }))
  });
})()`).then(JSON.parse);

const paise = (text) => Math.round(Number(String(text).replace(/[^0-9.]/g, '')) * 100);

for (const c of CASES) {
  const want = oracle(c);
  const got = await run(c);
  check(`${c.name}: the total short is the oracle's`, paise(got.figure) === want.total, { got: got.figure, want: want.total });
  const rowOk = want.rows.every((row, i) => {
    const shown = got.rows[i].short === 'nothing short' ? 0 : paise(got.rows[i].short);
    return shown === row.short;
  });
  check(`${c.name}: every instalment's shortfall agrees`, rowOk, { rows: got.rows, want: want.rows.map((r) => r.short) });
}

// The page's two states have to read differently: a year met in full must not be told it is short.
const met = await run(CASES[0]);
const missed = await run(CASES[2]);
check('a year paid in full says so in the heading', /met|nothing is short/i.test(met.head), { head: met.head });
check('a missed year names the worst instalment', /15 March|15 December|15 June|15 September/.test(missed.head), { head: missed.head });

// Structure the build gates and the shell require, read off the rendered page.
const shape = JSON.parse(await evaluate(`JSON.stringify({
  live: document.querySelectorAll('[aria-live]').length,
  polite: document.querySelectorAll('[aria-live="polite"]').length,
  textareas: document.querySelectorAll('textarea').length,
  // CONTROLS BY ATTRIBUTE, NOT BY THEIR WORDS. Counting buttons whose text matched /copy/i went green on a page that
  // had a copy control whose label did not say "copy" - the deposit page - so a probe keyed to words cannot see the
  // thing it exists to catch. This page has no recipient and therefore should have no copy control at all, which is
  // a claim about a control; it is now asserted on the control's identity.
  copyControls: document.querySelectorAll('#copy, [data-copies], #copyRow button#copy, button[data-copy]').length,
  smallInputs: Array.from(document.querySelectorAll('input')).filter((i) => parseFloat(getComputedStyle(i).fontSize) < 16).length,
  provenance: document.getElementById('provenance').textContent,
  asOf: document.getElementById('asOf').textContent,
  overflow390: document.documentElement.scrollWidth - innerWidth
})`));
check('one live region, and it is polite', shape.live === 1 && shape.polite === 1, shape);
check('no letter and no copy control, because this page has no recipient', shape.textareas === 0 && shape.copyControls === 0, shape);
check('no input under 16px', shape.smallInputs === 0, shape);
check('the provenance names a source with a URL and the date it was read', /https?:|incometaxindia/.test(shape.provenance) && /2026/.test(shape.provenance), shape.provenance.slice(0, 120));
check('the page states the period it applies to and the date it was built', /Applies to/.test(shape.asOf) && /Built on/.test(shape.asOf), shape.asOf.slice(0, 140));
check('nothing overflows at 390', shape.overflow390 === 0, shape);

// The refusals: a page that answers a question it cannot answer is worse than one that refuses.
const zero = await run({ tax: 0, paid: [0, 0, 0, 0] });
check('a zero tax figure is refused', /zero/i.test(zero.err) && zero.figure === '—', { err: zero.err });
const junk = await evaluate(`(() => { const el = document.getElementById('tax'); el.value = 'abc'; el.dispatchEvent(new Event('input', { bubbles: true })); return document.getElementById('err').textContent; })()`);
check('an amount that is not a number is refused', /amount/i.test(junk), { err: junk });

const a = await run(CASES[1]);
const b = await run(CASES[1]);
check('the same figures render the same answer twice', a.figure === b.figure && a.why === b.why, { a: a.figure, b: b.figure });

console.log(`\nat-page: ${CASES.length * 2 + 11} checks, ${failures} failing`);
child.kill();
process.exit(failures ? 1 : 0);
