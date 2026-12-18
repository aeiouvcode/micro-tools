// The professional tax block on the payslip page, measured in a browser.
//
// Run:  node tests/slip-pt.mjs
//
// Three things are asserted, and the third matters most: the page computes Maharashtra's charge from the schedule
// it read, it shows the February instalment beside the monthly figure, and a state it has not read is refused by
// name rather than guessed.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const here = dirname(fileURLToPath(import.meta.url));
const page = join(here, '..', 'salary-slip-check.html');

const dir = mkdtempSync(join(tmpdir(), 'slip-pt-'));
const child = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check',
  'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
const wsUrl = await new Promise((res, rej) => {
  let buf = '';
  const t = setTimeout(() => rej(new Error('slip-pt: no devtools endpoint')), 20000);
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
await new Promise((r) => setTimeout(r, 900));

const evaluate = async (expression) => {
  const { result } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
  return result.value;
};

let failures = 0;
const check = (name, ok, detail) => {
  if (!ok) { failures += 1; console.log(`FAIL  ${name}  ${JSON.stringify(detail)}`); }
  else console.log(`pass  ${name}`);
};

const alive = await evaluate(`typeof professionalTax === 'function' && typeof paint === 'function'`);
check('the page script ran, so the inlined modules did not clash', alive === true, { alive });

const setState = async (state, category, gross) => evaluate(`(() => {
  const set = (id, v, ev) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event(ev, { bubbles: true })); };
  set('annualGross', ${JSON.stringify(gross)}, 'input');
  set('ptState', ${JSON.stringify(state)}, 'change');
  set('ptCategory', ${JSON.stringify(category)}, 'change');
  return JSON.stringify({
    read: document.getElementById('ptRead').textContent,
    pt: document.getElementById('ptAnnual').value,
    letter: document.getElementById('message').value.length,
    copyDisabled: document.getElementById('copy').disabled
  });
})()`).then(JSON.parse);

const mh = await setState('MH', 'men', '1800000');
check('Maharashtra sets the figure to the annual charge', Number(mh.pt) === 2500, { pt: mh.pt });
check('the readout shows the monthly figure', /200\.00 a month/.test(mh.read), { read: mh.read });
check('the readout shows February beside it', /300\.00 in February/.test(mh.read), { read: mh.read });
check('the readout shows the annual figure', /2,500\.00 for the year/.test(mh.read), { read: mh.read });
check('the letter still renders with the computed professional tax', mh.letter > 0 && mh.copyDisabled === false, { letter: mh.letter, copyDisabled: mh.copyDisabled });

const women = await setState('MH', 'women', '300000');
check('a woman at 25,000 a month is inside the higher exemption', Number(women.pt) === 0, { pt: women.pt, read: women.read });

const other = await setState('other', 'men', '1800000');
check('another state is refused by name', /cannot check professional tax for your state/.test(other.read), { read: other.read });
check('and the refusal sends the reader to the box above', /box above/.test(other.read), { read: other.read });

const chosen = await setState('', 'men', '1800000');
check('with no state chosen the page leaves the manual figure alone', /Leave this as it is/.test(chosen.read), { read: chosen.read });

const why = await evaluate(`(() => {
  const notes = Array.from(document.querySelectorAll('p.note')).map((p) => p.textContent).join(' ');
  return JSON.stringify({ says: /exemption limit differs by category in the schedule/.test(notes), promise: /nothing you type leaves this page/i.test(notes) });
})()`).then(JSON.parse);
check('the category field says why it is asked', why.says === true, why);
check('and repeats the page promise beside it', why.promise === true, why);

console.log(`\nslip-pt: 11 checks, ${failures} failing`);
child.kill();
process.exit(failures ? 1 : 0);
