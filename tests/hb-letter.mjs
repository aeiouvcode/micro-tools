// The hospital bill letter: predictions P1-P10 from hospital-letter-PRE-REGISTRATION.md, measured.
//
// Run:  node tests/hb-letter.mjs
//
// P10 is the standing prediction for every letter in this lane: no number in the letter that is not on the
// statement below it. Both come from the same result and the same formatter, and this suite proves it over
// generated bills in every verdict class rather than on one example.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { checkBill, hbMessage, statementText } from '../hospital.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'hospital-bill-check.html';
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
const LAW_ACCUSE = /\blegal(ly)?\b|\blaw\b|\bentitled\b|\brights\b|\billegal\b|\bovercharg|\bfraud\b|\bcheat|\bmust pay\b|\bliable\b|\bcomplaint\b|\bsue\b|\badvise\b|\byou should\b|\bis wrong\b/gi;

const CASES = [];
{
  const next = rng(20261217);
  const names = ['Consultation', 'Room charge', 'Nursing', 'Dressing', 'Lab test', 'X-ray'];
  for (let i = 0; i < 800; i += 1) {
    const lines = [];
    const n = 1 + Math.floor(next() * 4);
    for (let k = 0; k < n; k += 1) {
      lines.push({ description: names[Math.floor(next() * names.length)], rate: String(100 + Math.floor(next() * 5000)), quantity: String(1 + Math.floor(next() * 3)), taxable: next() < 0.5 });
    }
    const input = {
      currency: '₹', lines,
      discount: String(Math.floor(next() * 3) * 500),
      taxPct: ['0', '5', '12'][Math.floor(next() * 3)],
      taxBase: next() < 0.5 ? 'taxable' : 'all',
      paid: String(Math.floor(next() * 2) * 1000),
      printed: '',
      meta: { hospital: 'City Hospital', billRef: 'B-' + (1000 + Math.floor(next() * 9000)) },
    };
    const probe = checkBill(input);
    if (!probe.ok) continue;
    const off = [0n, 40n, 25000n, -25000n][Math.floor(next() * 4)];
    input.printed = String(Number((probe.netPaise + off)) / 100);
    const result = checkBill(input);
    if (!result.ok) continue;
    CASES.push({ result, meta: input.meta, letter: hbMessage(result, input.meta), statement: statementText(result, input.meta) });
  }
}
const classes = CASES.reduce((acc, c) => { acc[c.result.verdict] = (acc[c.result.verdict] || 0) + 1; return acc; }, {});
console.log(`     ${CASES.length} bills produced a letter: ${JSON.stringify(classes)}`);

// ---- the absent class: a bill that states no total ----
// The page asks for a total "only if the bill states one", so leaving it empty is a path it offers. It was never
// generated here, and the letter threw on it - formatting the null that stands for the absent figure - so the box
// stayed empty on that path with no visible error. These cases exist so the class cannot go quiet again.
{
  const next = rng(20261218);
  const ABSENT = [];
  for (let i = 0; i < 120; i += 1) {
    const lines = [{ description: 'Consultation', rate: String(500 + Math.floor(next() * 3000)), quantity: '1', taxable: next() < 0.5 }];
    const input = {
      currency: '₹', lines,
      discount: String(Math.floor(next() * 2) * 300),
      taxPct: ['0', '5'][Math.floor(next() * 2)],
      taxBase: 'all',
      paid: String(Math.floor(next() * 2) * 500),
      printed: '',
      meta: { hospital: 'City Hospital', billRef: 'B-' + (1000 + Math.floor(next() * 9000)) },
    };
    const result = checkBill(input);
    if (!result.ok || result.verdict !== 'absent') continue;
    ABSENT.push({ result, meta: input.meta, letter: hbMessage(result, input.meta), statement: statementText(result, input.meta) });
  }
  CASES.push(...ABSENT);
  const empty = ABSENT.filter((c) => !c.letter.trim());
  check(`the absent class produces a letter, on ${ABSENT.length} bills that state no total`, ABSENT.length > 0 && empty.length === 0, { cases: ABSENT.length, empty: empty.length });
  const invented = ABSENT.filter((c) => /\bthe bill states\b/i.test(c.letter));
  check('no letter for a bill with no total says the bill states a figure', invented.length === 0, invented.slice(0, 1).map((c) => c.letter.slice(0, 120)));
  const asked = ABSENT.filter((c) => (c.letter.match(/\?/g) || []).length === 1);
  check('every letter for a bill with no total still carries the one question to the desk', asked.length === ABSENT.length, { with: asked.length, total: ABSENT.length });
}

// The guard that stops the absent class going quiet again: a run where one of the three never appeared cannot pass.
const classesAll = CASES.reduce((acc, c) => { acc[c.result.verdict] = (acc[c.result.verdict] || 0) + 1; return acc; }, {});
check('the generator reached all three letter classes', classesAll.match > 0 && classesAll.differs > 0 && classesAll.absent > 0, classesAll);

// ---- P1: the figures in the letter are the statement's own strings ----
{
  let same = 0;
  const bad = [];
  for (const c of CASES) {
    const figures = c.letter.match(/[₹]\d+(?:,\d+)*(?:\.\d+)?/g) || [];
    const ok = figures.length > 0 && figures.every((f) => c.statement.includes(f));
    if (ok) same += 1;
    else if (bad.length < 3) bad.push({ figures, statement: c.statement.slice(0, 240) });
  }
  check(`P1: every figure in the letter is one the statement prints, on ${CASES.length} bills`, same === CASES.length, { same, bad });
}

// ---- P10, standing ----
{
  let clean = 0;
  const bad = [];
  for (const c of CASES) {
    const inStatement = new Set(numerals(c.statement));
    const stray = numerals(c.letter).filter((n) => !inStatement.has(n));
    if (stray.length === 0) clean += 1;
    else if (bad.length < 3) bad.push({ stray, letter: c.letter.slice(0, 220) });
  }
  check(`P10: every numeral in the letter also appears on the statement, on ${CASES.length} bills`, clean === CASES.length, { clean, bad });
}

// ---- P2 ----
{
  let clean = 0;
  const bad = [];
  for (const c of CASES) {
    const statementFigures = new Set(c.statement.match(/[₹]\d+(?:,\d+)*(?:\.\d+)?/g) || []);
    const stray = (c.letter.match(/[₹]\d+(?:,\d+)*(?:\.\d+)?/g) || []).filter((f) => !statementFigures.has(f));
    if (stray.length === 0) clean += 1;
    else if (bad.length < 3) bad.push({ stray });
  }
  check('P2: every money figure in the letter is one the statement carries', clean === CASES.length, { clean, bad });
}

// ---- P3, P4, P5 ----
{
  const pointed = CASES.filter((c) => { PAGE_RELATIVE.lastIndex = 0; return PAGE_RELATIVE.test(c.letter); });
  PAGE_RELATIVE.lastIndex = 0;
  check('P3: no letter points at the page or at something the desk cannot see', pointed.length === 0, pointed.slice(0, 2).map((c) => (c.letter.match(PAGE_RELATIVE) || [])[0]));
  const accused = CASES.filter((c) => { LAW_ACCUSE.lastIndex = 0; return LAW_ACCUSE.test(c.letter); });
  LAW_ACCUSE.lastIndex = 0;
  check('P4: no letter states a right, a law, or accuses the hospital', accused.length === 0, accused.slice(0, 2).map((c) => (c.letter.match(LAW_ACCUSE) || [])[0]));
  const oneQuestion = CASES.filter((c) => (c.letter.match(/\?/g) || []).length === 1);
  check('P5: every letter carries exactly one question', oneQuestion.length === CASES.length, { withOne: oneQuestion.length, total: CASES.length });
  // CHANGED 18 DECEMBER: this used to assert the letter carries NO tool URL. The decision was reversed for every
  // page whose letter asks the recipient to confirm figures - a letter that asks for confirmation and gives no way to
  // check cannot be verified by the person it is addressed to. The letter now offers the working in one sentence with
  // exactly one URL. ledger-runs/DECISION-2026-12-18-letter-reference.md records the decision.
  const WORKING = /^The working is at https:\/\/aeiouvcode\.github\.io\/micro-tools\/hospital\-bill\-check\.html if you want to check any line\.$/m;
  const withUrl = CASES.filter((c) => (c.letter.match(/https?:\/\//g) || []).length === 1 && WORKING.test(c.letter));
  check('P5: every letter offers the working in one sentence, exactly one URL', withUrl.length === CASES.length, { ok: withUrl.length, total: CASES.length });
}

// ---- P9 ----
{
  const c = CASES[0];
  check('P9: the same inputs produce the same letter twice', hbMessage(c.result, c.meta) === c.letter, { first: c.letter.slice(0, 80) });
}

// ---- P7: weight, with the budget line the pre-registration fixed before the writing ----
{
  const bytes = readFileSync(join(root, PAGE));
  const brotli = brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  console.log(`weight: raw ${bytes.length} B, brotli -q11 ${brotli} B (was 7,661 B before the letter; ceiling 25,600 B)`);
  check('P7: brotli -q11 is under 25 KB with the letter added', brotli < 25 * 1024, { brotli });
}

// ---- P6: both boxes, filled by the page, whole and wide enough on a phone ----
{
  const built = readFileSync(join(root, PAGE), 'utf8');
  check('P6: the page fills the letter from the engine rather than from a hand-typed string', /byId\('message'\)\.value = state\.letter/.test(built), null);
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
  const problems = [];
  for (const width of [320, 390]) {
    await page.setViewport({ width, height: 900, deviceScaleFactor: 2, isMobile: true });
    await page.goto(`${origin}/${PAGE}`, { waitUntil: 'load' });
    const shape = await page.evaluate(() => {
      const set = (id, v) => { const el = document.getElementById(id); if (!el) return; el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
      const line = document.querySelector('.line');
      if (line) {
        const inputs = line.querySelectorAll('input');
        if (inputs[0]) { inputs[0].value = 'Consultation'; inputs[0].dispatchEvent(new Event('input', { bubbles: true })); }
        if (inputs[1]) { inputs[1].value = '500'; inputs[1].dispatchEvent(new Event('input', { bubbles: true })); }
        if (inputs[2]) { inputs[2].value = '1'; inputs[2].dispatchEvent(new Event('input', { bubbles: true })); }
      }
      set('printed', '600');
      const boxes = ['message', 'statement'].map((id) => document.getElementById(id));
      return {
        lengths: boxes.map((b) => b.value.length),
        widths: boxes.map((b) => Math.round(b.getBoundingClientRect().width)),
        viewport: window.innerWidth,
        overflow: boxes.map((b) => b.scrollHeight - b.clientHeight),
        headings: [...document.querySelectorAll('h2')].map((h) => h.textContent.trim()).filter((t) => /letter|statement/i.test(t)),
      };
    });
    if (shape.lengths.some((n) => n === 0)) problems.push({ width, empty: shape.lengths });
    if (shape.widths.some((w) => w < shape.viewport * 0.8)) problems.push({ width, narrow: shape.widths, viewport: shape.viewport });
    if (shape.overflow.some((n) => n > 1)) problems.push({ width, overflow: shape.overflow });
    if (width === 390) check('P6: the two headings name the two artefacts', shape.headings.join(' | ') === 'The letter to send | The statement, to keep', shape.headings);
  }
  check('P6: both boxes are filled, whole and at least 80 per cent of the viewport wide at 320 and 390 px', problems.length === 0, problems);
  await browser.close();
  server.close();
}

console.log(fails === 0 ? '\nhb-letter: the letter and the statement are one unit, measured against the pre-registration' : `\nhb-letter: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
