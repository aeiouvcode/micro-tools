// The credit card letter: predictions P1-P10 from credit-card-letter-PRE-REGISTRATION.md, measured.
//
// Run:  node tests/cc-letter.mjs
//
// P10 is the standing prediction for every letter in this lane: no number in the letter that is not on the
// statement below it. Both artefacts are built from ccFigures(), so the property is structural, and this
// suite proves the structure holds on generated statements rather than on one example.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { survey, excludedCharges, ccStatementText, ccMessage, ccFigures } from '../cc-interest.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'credit-card-interest-check.html';
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

const rng = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const numerals = (text) => (String(text).match(/\d+(?:,\d+)*(?:\.\d+)?/g) || []);
const PAGE_RELATIVE = /\bentered above\b|\bthe rate I gave\b|\bthis page\b|\bas typed above\b|\bthe recheck\b|\byou entered\b|\bthe calculator\b|\bthe fields above\b/gi;
const LAW_ACCUSE = /\blegal(ly)?\b|\blaw\b|\bentitled\b|\brights\b|\billegal\b|\bovercharg|\bfraud\b|\bcheat|\bmust pay\b|\bliable\b|\bcomplaint\b|\bsue\b|\badvise\b|\byou should\b/gi;

const CASES = [];
{
  const next = rng(20261215);
  const day = (n) => `2026-${String(1 + Math.floor(n / 28)).padStart(2, '0')}-${String(1 + (n % 28)).padStart(2, '0')}`;
  for (let i = 0; i < 800; i += 1) {
    const rows = [];
    const purchases = 1 + Math.floor(next() * 3);
    for (let p = 0; p < purchases; p += 1) rows.push({ kind: 'purchase', date: day(Math.floor(next() * 20)), amount: Math.round((500 + next() * 40000) * 100) / 100 });
    if (next() < 0.6) rows.push({ kind: 'payment', date: day(20 + Math.floor(next() * 6)), amount: Math.round((200 + next() * 20000) * 100) / 100 });
    if (next() < 0.2) rows.push({ kind: 'charge', date: day(10 + Math.floor(next() * 10)), amount: Math.round((100 + next() * 900) * 100) / 100 });
    const apr = Math.round((12 + next() * 30) * 100) / 100;
    const statementDate = '2026-03-05';
    let readings;
    try { readings = survey({ apr, statementDate, rows, priorCleared: false, dueDate: null }); } catch { continue; }
    const base = { readings, apr, statementDate, chargedTotal: null, excluded: excludedCharges(rows) };
    const first = readings.filter((r) => r.convention !== 'monthly30')[0];
    const offBy = [0, 250][Math.floor(next() * 2)];
    const withTotal = { ...base, chargedTotal: first.total + offBy / 100 };
    for (const ctx of [base, withTotal]) CASES.push({ ctx, letter: ccMessage(ctx), statement: ccStatementText(ctx) });
  }
}
console.log(`     ${CASES.length} statements produced a letter`);

// ---- P1: the figures in the letter are the statement's own strings ----
{
  let same = 0;
  const bad = [];
  for (const c of CASES) {
    const f = ccFigures(c.ctx);
    const ok = c.letter.includes(f.computed) && c.statement.includes(f.computed)
      && c.letter.includes(f.other) && c.statement.includes(f.other)
      && c.letter.includes(f.date) && c.statement.includes(f.date)
      && (f.charged === null || (c.letter.includes(f.charged) && c.statement.includes(f.charged)));
    if (ok) same += 1;
    else if (bad.length < 3) bad.push({ letter: c.letter.slice(0, 200), statement: c.statement.slice(0, 200) });
  }
  check(`P1: the figures in the letter are the statement's own strings, on ${CASES.length} statements`, same === CASES.length, { same, bad });
}

// ---- P10, standing: no number in the letter that is not on the statement ----
{
  let clean = 0;
  const bad = [];
  for (const c of CASES) {
    const inStatement = new Set(numerals(c.statement));
    const stray = numerals(c.letter).filter((n) => !inStatement.has(n));
    if (stray.length === 0) clean += 1;
    else if (bad.length < 3) bad.push({ stray, letter: c.letter.slice(0, 220) });
  }
  check(`P10: every numeral in the letter also appears on the statement, on ${CASES.length} statements`, clean === CASES.length, { clean, bad });
}

// ---- P2: every money figure in the letter is one the statement carries ----
{
  let clean = 0;
  const bad = [];
  for (const c of CASES) {
    const statementFigures = new Set(c.statement.match(/[\u20b9]\d+(?:,\d+)*(?:\.\d+)?/g) || []);
    const stray = (c.letter.match(/[\u20b9]\d+(?:,\d+)*(?:\.\d+)?/g) || []).filter((f) => !statementFigures.has(f));
    if (stray.length === 0) clean += 1;
    else if (bad.length < 3) bad.push({ stray });
  }
  check('P2: every money figure in the letter is one the statement carries', clean === CASES.length, { clean, bad });
}

// ---- P3, P4, P5 ----
{
  const pointed = CASES.filter((c) => { PAGE_RELATIVE.lastIndex = 0; return PAGE_RELATIVE.test(c.letter); });
  PAGE_RELATIVE.lastIndex = 0;
  check('P3: no letter points at the page or at something the issuer cannot see', pointed.length === 0, pointed.slice(0, 2).map((c) => (c.letter.match(PAGE_RELATIVE) || [])[0]));
  const accused = CASES.filter((c) => { LAW_ACCUSE.lastIndex = 0; return LAW_ACCUSE.test(c.letter); });
  LAW_ACCUSE.lastIndex = 0;
  check('P4: no letter states a right, a law, or accuses the issuer', accused.length === 0, accused.slice(0, 2).map((c) => (c.letter.match(LAW_ACCUSE) || [])[0]));
  const oneQuestion = CASES.filter((c) => (c.letter.match(/\?/g) || []).length === 1);
  check('P5: every letter carries exactly one question', oneQuestion.length === CASES.length, { withOne: oneQuestion.length, total: CASES.length });
  // CHANGED 18 DECEMBER: this used to assert the letter carries NO tool URL. The decision was reversed for every
  // page whose letter asks the recipient to confirm figures - a letter that asks for confirmation and gives no way to
  // check cannot be verified by the person it is addressed to. The letter now offers the working in one sentence with
  // exactly one URL. ledger-runs/DECISION-2026-12-18-letter-reference.md records the decision.
  const WORKING = /^The working is at https:\/\/aeiouvcode\.github\.io\/micro-tools\/credit\-card\-interest\-check\.html if you want to check any line\.$/m;
  const withUrl = CASES.filter((c) => (c.letter.match(/https?:\/\//g) || []).length === 1 && WORKING.test(c.letter));
  check('P5: every letter offers the working in one sentence, exactly one URL', withUrl.length === CASES.length, { ok: withUrl.length, total: CASES.length });
}

// ---- P9: determinism ----
{
  const c = CASES[0];
  check('P9: the same inputs produce the same letter twice', ccMessage(c.ctx) === c.letter, { first: c.letter.slice(0, 80) });
}

// ---- P7: weight ----
{
  const bytes = readFileSync(join(root, PAGE));
  const brotli = brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  const gzip = gzipSync(bytes, { level: 9 }).length;
  console.log(`weight: raw ${bytes.length} B, gzip -9 ${gzip} B, brotli -q11 ${brotli} B`);
  check('P7: brotli -q11 is under 25 KB, the number that governs what a reader downloads', brotli < 25 * 1024, { brotli });
}

// ---- P6: both boxes, filled by the page, whole on a phone ----
{
  const built = readFileSync(join(root, PAGE), 'utf8');
  check('P6: the page fills the letter from the engine rather than from a hand-typed string', /letterBox\.value = ccMessage\(ccCtx\)/.test(built), null);
  const server = createServer((request, response) => {
    const name = String(request.url || '/').split('?')[0].replace(/^\//, '') || PAGE;
    try {
      response.writeHead(200, { 'content-type': name.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
      response.end(readFileSync(join(root, name)));
    } catch { response.writeHead(404); response.end('not here'); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage();
  const overflows = [];
  for (const width of [320, 390]) {
    await page.setViewport({ width, height: 900, deviceScaleFactor: 2, isMobile: true });
    await page.goto(`${origin}/${PAGE}`, { waitUntil: 'load' });
    const shape = await page.evaluate(() => {
      const set = (id, v) => { const el = document.getElementById(id); if (!el) return; el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
      set('apr', '42');
      set('statement', '2026-03-05');
      document.getElementById('add').click();
      const row = document.getElementById('rows').children[0];
      const date = row.querySelector('input[type=date]');
      date.value = '2026-01-10';
      date.dispatchEvent(new Event('input', { bubbles: true }));
      const amount = row.querySelector('input[type=number]');
      amount.value = '25000';
      amount.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('run').click();
      const m = document.getElementById('message');
      const r = document.getElementById('record');
      return {
        lengths: [m.value.length, r.value.length],
        overflow: [m, r].map((b) => b.scrollHeight - b.clientHeight),
        widths: [m, r].map((b) => Math.round(b.getBoundingClientRect().width)),
        viewport: window.innerWidth,
        headings: [...document.querySelectorAll('h2')].map((h) => h.textContent.trim()).filter((t) => /letter|statement/i.test(t)),
        button: (document.getElementById('copy') || {}).textContent,
      };
    });
    if (shape.lengths.some((n) => n === 0)) overflows.push({ width, empty: shape.lengths });
    // A box that is present but narrow is the same defect as one that scrolls: the letter wraps at twenty
    // characters and reads as a broken page. Measured against the viewport, not against the box's own idea.
    if (shape.widths.some((w) => w < shape.viewport * 0.8)) overflows.push({ width, narrow: shape.widths, viewport: shape.viewport });
    if (shape.overflow.some((n) => n > 1)) overflows.push({ width, overflow: shape.overflow });
    if (width === 390) {
      check('P6: the two headings name the two artefacts', shape.headings.join(' | ') === 'The letter to send | The statement, to keep', shape.headings);
      check('P6: the copy button copies the letter', /copy the letter/i.test(shape.button || ''), shape.button);
      console.log(`     the page filled: letter ${shape.lengths[0]} chars, statement ${shape.lengths[1]} chars`);
    }
  }
  check('P6: both boxes show their whole content at 320 and 390 px', overflows.length === 0, overflows);
  await browser.close();
  server.close();
}

console.log(fails === 0 ? '\ncc-letter: the letter and the statement are one unit, measured against the pre-registration' : `\ncc-letter: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
