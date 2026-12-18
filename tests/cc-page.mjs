// Drive the credit card page the way a reader does: fill the fields, press the button, read the DOM.
//
// Run:  node tests/cc-page.mjs [page.html]
//
// Each case is constructed, and each expected figure is written out beside it so a reader can check
// the arithmetic by hand rather than trusting the page. The last group is the refusal paths, which
// must name the field and must not leave a stale figure on screen from a previous run.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const page = process.argv[2] || join(here, '..', 'credit-card-interest-check.html');
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

function launch() {
  const dir = mkdtempSync(join(tmpdir(), 'cc-page-'));
  const child = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', 'about:blank'],
    { stdio: ['ignore', 'pipe', 'pipe'] });
  const ws = new Promise((res, rej) => {
    let buf = '';
    const t = setTimeout(() => rej(new Error('cc-page: Chrome did not open a devtools endpoint')), 20000);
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
    this.ready = new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = () => rej(new Error('ws refused')); });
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
  async waitEvent(method, sessionId, ms = 15000) {
    const started = Date.now();
    while (Date.now() - started < ms) {
      const i = this.events.findIndex((e) => e.method === method && (!sessionId || e.sessionId === sessionId));
      if (i !== -1) return this.events.splice(i, 1)[0];
      await new Promise((r) => setTimeout(r, 30));
    }
    return null;
  }
}

const { child, dir, ws } = launch();
const cdp = new CDP(await ws);
await cdp.ready;
const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
await cdp.send('Page.enable', {}, sessionId);
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);

async function load() {
  cdp.events.length = 0;
  await cdp.send('Page.navigate', { url: 'file://' + resolve(page) }, sessionId);
  await cdp.waitEvent('Page.loadEventFired', sessionId);
  await new Promise((r) => setTimeout(r, 120));
}

async function evaluateSafe(expr) {
  try { return { ok: true, value: await evaluate(expr) }; }
  catch (e) { return { ok: false, error: e.message }; }
}

async function evaluate(expr) {
  const { result, exceptionDetails } = await cdp.send('Runtime.evaluate',
    { expression: expr, returnByValue: true }, sessionId);
  if (exceptionDetails) throw new Error('page threw: ' + JSON.stringify(exceptionDetails.exception && exceptionDetails.exception.description));
  return result.value;
}

// Fill and press, then read back exactly what a reader sees.
const RUN = (fields) => `(() => {
  const f = ${JSON.stringify(fields)};
  document.getElementById('apr').value = f.apr ?? '';
  document.getElementById('statement').value = f.statement ?? '';
  document.getElementById('due').value = f.due ?? '';
  document.getElementById('cleared').checked = !!f.cleared;
  document.getElementById('chargedTotal').value = f.chargedTotal ?? '';
  // rebuild the row editor to exactly the lines this case wants
  const rowsEl = document.getElementById('rows');
  rowsEl.innerHTML = '';
  document.getElementById('add').click();
  while (rowsEl.children.length < f.rows.length) document.getElementById('add').click();
  f.rows.forEach((r, i) => {
    const el = rowsEl.children[i];
    el.querySelector('input[type=date]').value = r.date;
    el.querySelectorAll('input[type=number]')[0].value = r.amount;
    el.querySelector('select').value = r.kind;
    el.querySelectorAll('input[type=number]')[1].value = r.charged ?? '';
  });
  document.getElementById('run').click();
  const head = document.getElementById('headline');
  const note = document.getElementById('headlineNote');
  const err = document.getElementById('err');
  const out = document.getElementById('out');
  // a line's verdict now sits in the band beneath it, so each row is reported as its four cells
  // plus the band's text - the same five values the checks were written against.
  const rows = (() => {
    const trs = Array.from(document.querySelectorAll('#lines tbody tr'));
    const out = [];
    for (let i = 0; i < trs.length; i += 1) {
      if (trs[i].classList.contains('vband')) continue;
      const cells = Array.from(trs[i].children).map((td) => td.textContent.trim());
      const band = trs[i + 1] && trs[i + 1].classList.contains('vband') ? trs[i + 1].textContent.trim() : '';
      out.push(cells.concat([band]));
    }
    return out;
  })();
  const readings = Array.from(document.querySelectorAll('#readings tbody tr')).map((tr) =>
    Array.from(tr.children).map((td) => td.textContent.trim()));
  const linesEl = document.getElementById('lines');
  const linesWrap = linesEl.parentElement;
  // A child wider than its cell does not always make the cell report scrollWidth > clientWidth, so
  // measure each child against the cell's content box as well. The earlier version of this check was
  // green while an 18px-wide pill sat outside its cell.
  const cellsOver = Array.from(linesEl.querySelectorAll('th,td'))
    .filter((cell) => {
      if (cell.scrollWidth > cell.clientWidth + 1) return true;
      const cs = getComputedStyle(cell);
      const box = cell.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      return Array.from(cell.children).some((child) => child.getBoundingClientRect().width > box + 1);
    })
    .map((cell) => cell.textContent.trim().slice(0, 20));
  const whenEl = linesEl.querySelector('.when');
  const whenLine = whenEl ? parseFloat(getComputedStyle(whenEl).lineHeight) || 20 : 20;
  const whenWrapped = whenEl ? whenEl.getBoundingClientRect().height > whenLine * 1.6 : false;
  const figEl = document.getElementById('answerFigure');
  const figCs = getComputedStyle(figEl);
  const figRect = figEl.getBoundingClientRect();
  const headRect = head.getBoundingClientRect();
  return {
    answer: {
      text: figEl.textContent.trim(),
      label: document.getElementById('answerLabel').textContent.trim(),
      sub: document.getElementById('answerSub').textContent.trim(),
      size: parseFloat(figCs.fontSize),
      top: Math.round(figRect.top + window.scrollY),
      headTop: Math.round(headRect.top + window.scrollY),
      headSize: parseFloat(getComputedStyle(head).fontSize),
    },
    table: { overflow: linesEl.scrollWidth - linesWrap.clientWidth, cellsOver, whenWrapped },
    renderedText: (document.body.innerText || '').replace(/\s+/g, ' '),
    smallTargets: Array.from(document.querySelectorAll('a,button,input,select,textarea')).map((el) => {
      const box = el.closest('label') || el;
      const rect = box.getBoundingClientRect();
      return { id: el.id || el.tagName.toLowerCase(), h: Math.round(rect.height), w: Math.round(rect.width) };
    }).filter((x) => x.h > 0 && x.h < 44),
    // Character comparison, not /^\d/: this code is inside a template literal, where \d collapses to
    // d, so the first version of this line tested for a leading "d" and matched nothing. It passed on
    // a page carrying placeholder="42" for exactly that reason.
    valuePlaceholders: Array.from(document.querySelectorAll('input[placeholder]')).map((el) => el.placeholder).filter((ph) => ph.length > 0 && ph[0] >= '0' && ph[0] <= '9'),
    headline: head.textContent.trim(),
    headlineClass: head.className,
    note: note.textContent.trim(),
    error: err.textContent.trim(),
    hidden: out.classList.contains('hidden'),
    rows, readings,
  };
})()`;

const cases = [];
function check(name, cond, detail) {
  cases.push({ name, ok: !!cond, detail });
}

// 1. RBI's own worked example: 10,000 outstanding at 2% a month, not cleared, is 200.
await load();
let r = await evaluateSafe(RUN({ apr: 24, statement: '2026-12-31', chargedTotal: '200',
  rows: [{ date: '2026-12-01', amount: 10000, kind: 'purchase', charged: '200' }] }));
check('Annex case: reading under APR/360 is 200.00',
  r.ok && r.value.readings.some((x) => x[1] === '\u20B9200.00'), r.ok ? JSON.stringify(r.value.readings) : r.error);
check('Annex case: reading under APR/365 is 197.26',
  r.ok && r.value.readings.some((x) => x[1] === '\u20B9197.26'), r.ok ? JSON.stringify(r.value.readings) : r.error);
check('Annex case: headline is a match', r.ok && r.value.headlineClass.includes('match'), r.ok ? r.value.headline + ' | ' + r.value.headlineClass : r.error);
check('Annex case: the two readings are named, not three', r.ok && r.value.readings.length === 2, r.ok ? String(r.value.readings.length) : r.error);

// 1a. The answer is the loudest thing on the page and it sits above the verdict. The review's
// finding was that the caveat occupied the slot where the answer belongs; these three checks are
// the ones that can contradict that finding rather than restate it.
r = await evaluateSafe(RUN({ apr: 42, statement: '2025-12-08', chargedTotal: '300',
  rows: [{ date: '2025-11-08', amount: 25000, kind: 'purchase', charged: '300' }] }));
check('the figure is at least 28px', r.ok && r.value.answer.size >= 28, r.ok ? r.value.answer.size + 'px' : r.error);
check('the figure is above the verdict sentence', r.ok && r.value.answer.top < r.value.answer.headTop, r.ok ? 'figure ' + r.value.answer.top + ' vs verdict ' + r.value.answer.headTop : r.error);
check('the verdict is no longer the largest text', r.ok && r.value.answer.headSize < r.value.answer.size, r.ok ? 'verdict ' + r.value.answer.headSize + 'px vs figure ' + r.value.answer.size + 'px' : r.error);
check('the figure is the displayed reading\u2019s total', r.ok && r.value.answer.text === r.value.readings[0][1], r.ok ? r.value.answer.text + ' vs ' + r.value.readings[0][1] : r.error);
check('the figure names its reading and the other reading\u2019s figure', r.ok && /Interest charged, APR/.test(r.value.answer.label) && /\u20B9/.test(r.value.answer.sub), r.ok ? r.value.answer.label + ' | ' + r.value.answer.sub : r.error);

// 1c. The lines table at phone width. The review measured it 538px wide inside a 388px box, with the
// header clipped mid-word and a date wrapped onto two lines. These are the checks that can say so
// again, measured on the rendered box rather than on the CSS.
check('the lines table does not scroll sideways at phone width', r.ok && r.value.table.overflow <= 1, r.ok ? r.value.table.overflow + 'px of overflow' : r.error);
check('no cell in the lines table clips its own content', r.ok && r.value.table.cellsOver.length === 0, r.ok ? r.value.table.cellsOver : r.error);
check('the date cell does not wrap onto two lines', r.ok && !r.value.table.whenWrapped, r.ok ? String(r.value.table.whenWrapped) : r.error);

// 1d. Money, dates, tap targets and placeholders, measured on the rendered page.
check('money is grouped the Indian way, not printed as 25000.00', r.ok && r.value.rows[0][1] === '25,000.00', r.ok ? r.value.rows[0][1] : r.error);
check('dates read with a month name, not as 2025-11-08', r.ok && /8 Nov 2025/.test(r.value.renderedText) && !/[12][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]/.test(r.value.renderedText), r.ok ? r.value.renderedText.slice(0, 120) : r.error);
check('every interactive element is at least 44px tall at phone width', r.ok && r.value.smallTargets.length === 0, r.ok ? r.value.smallTargets : r.error);
check('no input carries a placeholder that looks like a value', r.ok && r.value.valuePlaceholders.length === 0, r.ok ? r.value.valuePlaceholders : r.error);

// 1b. The rounding boundary, in the DOM. Case 41: exact total 469.135 paise-wise under ACT/360, so
// the displayed total must be 469.14 (half-up) and the visible interest column must add to it through
// a rounding row. A page that showed 469.13 here passed every function test it had.
await load();
const mid = await evaluateSafe(RUN({ apr: 30, statement: '2026-02-18', chargedTotal: '',
  rows: [{ date: '2026-02-04', amount: 26951, kind: 'purchase' }, { date: '2026-02-13', amount: 44208, kind: 'purchase' },
         { date: '2026-01-11', amount: 2528, kind: 'payment' }, { date: '2026-02-05', amount: 591, kind: 'charge' }] }));
check('midpoint: the APR/360 reading shows the half-up paisa, 469.14 not 469.13',
  mid.ok && mid.value.readings.some((x) => x[1] === '\u20B9469.14'),
  mid.ok ? JSON.stringify(mid.value.readings) : mid.error);
const roundRow = mid.ok ? mid.value.rows.find((row) => row[0].includes('rounding')) : null;
// The row belongs to the DISPLAYED reading only. Case 41's displayed (ACT/365) lines reconcile
// exactly, so the correct state is no row at all, and the ACT/360 difference belongs in the readings
// table where its total is on screen.
check('midpoint: no rounding row, because the displayed reading reconciles exactly',
  mid.ok && !roundRow, mid.ok ? mid.value.rows.map((row) => row[0]) : mid.error);
// THE EXPECTATION MOVED BECAUSE THE DEFECT IT ENCODED WAS FIXED. This used to require a 0.01 line-rounding gap on the
// ACT/360 row - which existed only because Math.round on a float rounds an exact half-paisa DOWN, where the page
// promises half up. The oracle found five such lines in 18,324 computations and the engine now rounds half up exactly,
// so the lines reconcile and the column shows a dash. Asserting the reconciliation is asserting what should be true.
check('midpoint: the ACT/360 row reconciles its lines to its total, with no line-rounding gap left',
  mid.ok && mid.value.readings.some((x) => /360/.test(x[0]) && /^(–|-|0\.00)$/.test(String(x[3] || '').trim())),
  mid.ok ? mid.value.readings : mid.error);
const num = (t) => parseFloat(String(t).replace(/[^0-9.-]/g, ''));
if (mid.ok) {
  const lineSum = mid.value.rows.filter((row) => row[0].includes('Purchase')).reduce((a, row) => a + num(row[2]), 0);
  const adj = num(roundRow ? roundRow[2] : '0');
  const shown = mid.value.readings.map((x) => num(x[1])).sort((a, b) => a - b);
  check('midpoint: the visible interest column plus the rounding row equals the lower reading',
    Math.abs(lineSum + adj - shown[0]) < 0.005, { lineSum, adj, shown });
} else {
  check('midpoint: the visible interest column plus the rounding row equals the lower reading', false, mid.error);
}
check('a case whose lines already add renders no rounding row',
  r.ok && !r.value.rows.some((row) => row[2] === 'rounding'), r.ok ? r.value.rows.map((row) => row[2]) : r.error);

// 2. A charge is never charged interest; the same amount as a purchase costs more.
await load();
const withCharge = await evaluateSafe(RUN({ apr: 42, statement: '2026-12-31', chargedTotal: '644.38',
  rows: [{ date: '2026-11-05', amount: 10000, kind: 'purchase', charged: '644.38' },
         { date: '2026-11-05', amount: 500, kind: 'charge', charged: '0' }] }));
const asPurchase = await evaluateSafe(RUN({ apr: 42, statement: '2026-12-31', chargedTotal: '676.60',
  rows: [{ date: '2026-11-05', amount: 10000, kind: 'purchase', charged: '676.60' },
         { date: '2026-11-05', amount: 500, kind: 'purchase', charged: '0' }] }));
check('charge row is excluded and shown as not charged',
  withCharge.ok && withCharge.value.rows.some((x) => x[0].includes('Fee, tax or charge') && x[4].includes('not charged')), withCharge.ok ? JSON.stringify(withCharge.value.rows) : withCharge.error);
// The exclusion is proven by the cycle total, not by one line: the purchase line's own interest does
// not move when a second purchase is added, because a flat rate does not make lines interact.
const totalOf = (res) => parseFloat(res.value.readings[0][1].replace(/[^0-9.]/g, ''));  // APR / 365, the first row
check('the same amount as a purchase costs strictly more',
  totalOf(asPurchase) > totalOf(withCharge) + 1,
  'charge total ' + totalOf(withCharge) + ' vs purchase total ' + totalOf(asPurchase));
check('the charge case reproduces the engine figure of 644.38',
  Math.round(totalOf(withCharge) * 100) === 64438, String(totalOf(withCharge)));

// 3. One disagreeing line must produce a headline naming it.
await load();
r = await evaluateSafe(RUN({ apr: 24, statement: '2026-12-31', chargedTotal: '900',
  rows: [{ date: '2026-12-01', amount: 10000, kind: 'purchase', charged: '900' }] }));
check('a wrong figure produces a differs headline', r.ok && r.value.headlineClass.includes('differs'), r.ok ? r.value.headline : r.error);
check('the headline names the line that differs', r.ok && /statement total|1 Dec 2026/.test(r.value.note), r.ok ? r.value.note : r.error);

// 4. A figure between the two readings is cannot-check, not differs.
await load();
r = await evaluateSafe(RUN({ apr: 24, statement: '2026-12-31', chargedTotal: '198.50',
  rows: [{ date: '2026-12-01', amount: 10000, kind: 'purchase', charged: '198.50' }] }));
check('a figure between the readings is cannot-check', r.ok && r.value.headlineClass.includes('cannot'), r.ok ? r.value.headline + ' | ' + r.value.headlineClass : r.error);

// 4b. One line differs among several, with no total entered: the headline must name that line.
//     A headline taken from a summary rather than from the rows cannot pass this, because there is
//     no summary for it to take the verdict from.
await load();
r = await evaluateSafe(RUN({ apr: 24, statement: '2026-12-31',
  rows: [{ date: '2026-12-01', amount: 10000, kind: 'purchase', charged: '197.26' },
         { date: '2026-12-15', amount: 5000, kind: 'purchase', charged: '999' }] }));
check('one differing line among several produces a differs headline',
  r.ok && r.value.headlineClass.includes('differs'), r.ok ? r.value.headline + ' | ' + r.value.headlineClass : r.error);
check('the headline names the line that differs, not the one that agrees',
  r.ok && /15 Dec 2026/.test(r.value.note) && !/1 Dec 2026/.test(r.value.note), r.ok ? r.value.note : r.error);

// 4c. The interest-free period is a branch, not decoration: a purchase paid in full before the due
//     date must cost nothing. Without this case, a model that charges from the transaction date
//     unconditionally passes every other check on the page.
await load();
r = await evaluateSafe(RUN({ apr: 24, statement: '2026-12-31', due: '2026-12-20', cleared: true,
  rows: [{ date: '2026-12-01', amount: 10000, kind: 'purchase' },
         { date: '2026-12-10', amount: 10000, kind: 'payment' }] }));
check('a cleared cycle costs nothing',
  r.ok && r.value.readings.every((x) => x[1] === '\u20B90.00'), r.ok ? JSON.stringify(r.value.readings) : r.error);
check('a cleared cycle says so instead of showing a bare table',
  r.ok && r.value.headlineClass.includes('match'), r.ok ? r.value.headline : r.error);

// 5. Refusals: each names its field, none leaves a stale figure on screen.
await load();
await evaluate(RUN({ apr: 24, statement: '2026-12-31', chargedTotal: '200',
  rows: [{ date: '2026-12-01', amount: 10000, kind: 'purchase', charged: '200' }] }));
const stale = await evaluateSafe(RUN({ apr: '', statement: '2026-12-31', chargedTotal: '200',
  rows: [{ date: '2026-12-01', amount: 10000, kind: 'purchase', charged: '200' }] }));
check('missing rate is refused by name', stale.ok && /rate/i.test(stale.value.error), stale.ok ? stale.value.error : stale.error);
check('a refusal hides the previous result', stale.ok && stale.value.hidden === true, stale.ok ? 'hidden=' + stale.value.hidden : stale.error);

for (const [name, fields, pattern] of [
  ['no purchase', { apr: 24, statement: '2026-12-31', rows: [{ date: '2026-12-01', amount: 100, kind: 'payment' }] }, /purchase/i],
  ['zero amount', { apr: 24, statement: '2026-12-31', rows: [{ date: '2026-12-01', amount: 0, kind: 'purchase' }] }, /greater than zero/i],
  ['line after the statement', { apr: 24, statement: '2026-12-31', rows: [{ date: '2027-01-05', amount: 100, kind: 'purchase' }] }, /after the statement date/i],
  ['cleared with no due date', { apr: 24, statement: '2026-12-31', cleared: true, rows: [{ date: '2026-12-01', amount: 100, kind: 'purchase' }] }, /due date/i],
]) {
  await load();
  const out = await evaluateSafe(RUN(fields));
  check(`refused: ${name}`, out.ok && pattern.test(out.value.error) && out.value.hidden, out.ok ? out.value.error : out.error);
}

// Cleanup must never decide the verdict. Chrome keeps writing into its profile directory after the
// kill, so rmSync can throw ENOTEMPTY a moment later - and because this line ran before the summary
// was printed, that race threw away a complete result set and exited non-zero. To a caller that only
// reads the exit code, a crashed harness is indistinguishable from a page that failed a check, which
// is how a mutant can look caught when nothing was measured.
// THE FIRST-SCREEN CONTROL IS CHECKED FIRST, ON A PAGE NOBODY HAS TOUCHED.
// This check exists because the proxy wiring was once inserted one brace too deep - inside the #run handler - so its
// listener only existed after #run had been clicked and the first-screen button was inert. Nothing in the fleet
// noticed: the page still worked through the real button, and no suite ever pressed the proxy on a fresh page.
// "No page defect exists, the button was inert" is the shape this check is here to catch.
await load();
const proxy = await evaluateSafe(`(() => {
  const top = document.getElementById('runTop');
  if (!top) return { error: 'no #runTop on the page' };
  top.click();
  const err = (document.getElementById('err').textContent || '').trim();
  const out = document.getElementById('out');
  return { err, outHidden: out.classList.contains('hidden'), runDisabled: document.getElementById('run').disabled,
           outBlocks: out.querySelectorAll('.answer, [data-answer], .figure').length };
})()`);
check('a fresh page: the first-screen control alone names what to fix',
  proxy.ok && /interest rate/i.test(proxy.value.err || ''), proxy.ok ? JSON.stringify(proxy.value) : proxy.error);
check('a fresh page: the first-screen control leaves the answer hidden',
  proxy.ok && proxy.value.outHidden === true, proxy.ok ? JSON.stringify(proxy.value) : proxy.error);
check('the real button is never disabled, so a proxy click cannot land on a dead control',
  proxy.ok && proxy.value.runDisabled === false, proxy.ok ? String(proxy.value.runDisabled) : proxy.error);
const twice = await evaluateSafe(`(() => {
  document.getElementById('runTop').click(); document.getElementById('runTop').click();
  const out = document.getElementById('out');
  return { blocks: out.querySelectorAll('.answer, [data-answer], .figure').length, err: (document.getElementById('err').textContent||'').trim() };
})()`);
check('two first-screen clicks in one tick still leave one answer, never two',
  twice.ok && twice.value.blocks <= 1, twice.ok ? JSON.stringify(twice.value) : twice.error);

// STATIC: the wiring must sit at the level of the real handler, not inside it. A text-anchored insertion that matches
// the first `});` in a handler lands one level too deep and silently changes the enclosing scope, so the assertion
// here is about the scope the text landed in, not about the text that matched.
const html = readFileSync(page, 'utf8');
const handlerBody = (text, marker) => {
  const i = text.indexOf(marker);
  if (i < 0) return null;
  const start = text.indexOf('{', i);
  let depth = 0;
  for (let k = start; k < text.length; k++) {
    if (text[k] === '{') depth++;
    else if (text[k] === '}') { depth--; if (depth === 0) return text.slice(start, k + 1); }
  }
  return null;
};
const runBody = handlerBody(html, "document.getElementById('run').addEventListener('click'");
check('the first-screen wiring is NOT inside the #run handler (the defect found 2026-12-17)',
  runBody !== null && !/runTop/.test(runBody), runBody === null ? 'the #run handler was not found at all' : 'runTop appears inside the #run handler body');
check('the first-screen wiring exists on the page',
  html.includes("document.getElementById('runTop').addEventListener('click'"), 'no runTop listener in the built page');

child.kill('SIGKILL');
let cleaned = false;
for (let attempt = 0; attempt < 8 && !cleaned; attempt++) {
  try { rmSync(dir, { recursive: true, force: true }); cleaned = true; }
  catch { await new Promise((r) => setTimeout(r, 150)); }
}
if (!cleaned) console.log('note: the temporary Chrome profile could not be removed; the verdict above does not depend on it');


let bad = 0;
for (const c of cases) {
  if (!c.ok) bad++;
  console.log(`${c.ok ? 'pass' : 'FAIL'}  ${c.name}${c.ok ? '' : '\n        ' + c.detail}`);
}
console.log(`\ncc-page: ${cases.length - bad} of ${cases.length} checks pass on ${page.split('/').pop()}`);
process.exit(bad ? 1 : 0);
