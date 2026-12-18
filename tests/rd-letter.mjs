// The recurring deposit letter: predictions P1-P10 from recurring-deposit-letter-PRE-REGISTRATION.md.
//
// Run:  node tests/rd-letter.mjs
//
// P10 is the standing prediction for every letter in this lane: no number in the letter that is not on the
// statement below it. Both are built from the same result with the same formatters, and this suite proves
// it over generated deposits in all three convention classes rather than on one example.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { checkRecurringDeposit, rdStatementText, rdMessage } from '../rd.mjs';
import { formatMoney } from '../settlement.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'recurring-deposit-maturity-check.html';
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
  const next = rng(20261216);
  for (let i = 0; i < 1200; i += 1) {
    const amountPaise = BigInt(500 + Math.floor(next() * 20000)) * 100n;
    const rateMicro = BigInt(Math.round((5 + next() * 5) * 100));
    const instalments = 6 + Math.floor(next() * 55);
    const tdsPct = next() < 0.5 ? 10 : 0;
    const probe = checkRecurringDeposit({ amountPaise, rateMicro, instalments, tdsPct, creditedPaise: null });
    if (probe.refused) continue;
    const off = [0n, 49411n, -49411n][Math.floor(next() * 3)];
    const creditedPaise = probe.basis.statedPaise - probe.lines.find((l) => l.key === 'tds').recomputedPaise + off;
    const result = checkRecurringDeposit({ amountPaise, rateMicro, instalments, tdsPct, creditedPaise });
    const meta = { terms: `₹${(Number(amountPaise) / 100).toLocaleString('en-IN')} a month for ${instalments} months at ${Number(rateMicro) / 100} per cent` };
    CASES.push({ result, meta, letter: rdMessage(result, meta), statement: rdStatementText(result, meta) });
  }
}
const classes = CASES.reduce((acc, c) => { acc[c.result.convention] = (acc[c.result.convention] || 0) + 1; return acc; }, {});
console.log(`     ${CASES.length} deposits produced a letter: ${JSON.stringify(classes)}`);

// ---- P1: the figures in the letter are the statement's own strings ----
{
  let same = 0;
  const bad = [];
  for (const c of CASES) {
    const b = c.result.basis;
    const stated = formatMoney(b.statedPaise, '₹');
    const simple = formatMoney(b.simplePaise, '₹');
    const figures = c.letter.match(/[₹]\d+(?:,\d+)*(?:\.\d+)?/g) || [];
    const ok = figures.length > 0 && figures.every((f) => c.statement.includes(f)) && c.letter.includes(stated) && c.letter.includes(simple) && c.statement.includes(stated);
    if (ok) same += 1;
    else if (bad.length < 3) bad.push({ figures, statement: c.statement.slice(0, 240) });
  }
  check(`P1: every figure in the letter is one the statement prints, on ${CASES.length} deposits`, same === CASES.length, { same, bad });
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
  check(`P10: every numeral in the letter also appears on the statement, on ${CASES.length} deposits`, clean === CASES.length, { clean, bad });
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
  check('P3: no letter points at the page or at something the branch cannot see', pointed.length === 0, pointed.slice(0, 2).map((c) => (c.letter.match(PAGE_RELATIVE) || [])[0]));
  const accused = CASES.filter((c) => { LAW_ACCUSE.lastIndex = 0; return LAW_ACCUSE.test(c.letter); });
  LAW_ACCUSE.lastIndex = 0;
  check('P4: no letter states a right, a law, or says the bank is wrong', accused.length === 0, accused.slice(0, 2).map((c) => (c.letter.match(LAW_ACCUSE) || [])[0]));
  const oneQuestion = CASES.filter((c) => (c.letter.match(/\?/g) || []).length === 1);
  check('P5: every letter carries exactly one question', oneQuestion.length === CASES.length, { withOne: oneQuestion.length, total: CASES.length });
  // CHANGED 18 DECEMBER: this used to assert the letter carries NO tool URL. The decision was reversed for every
  // page whose letter asks the recipient to confirm figures - a letter that asks for confirmation and gives no way to
  // check cannot be verified by the person it is addressed to. The letter now offers the working in one sentence with
  // exactly one URL. ledger-runs/DECISION-2026-12-18-letter-reference.md records the decision.
  const WORKING = /^The working is at https:\/\/aeiouvcode\.github\.io\/micro-tools\/recurring\-deposit\-maturity\-check\.html if you want to check any line\.$/m;
  const withUrl = CASES.filter((c) => (c.letter.match(/https?:\/\//g) || []).length === 1 && WORKING.test(c.letter));
  check('P5: every letter offers the working in one sentence, exactly one URL', withUrl.length === CASES.length, { ok: withUrl.length, total: CASES.length });
}

// ---- P9 ----
{
  const c = CASES[0];
  check('P9: the same inputs produce the same letter twice', rdMessage(c.result, c.meta) === c.letter, { first: c.letter.slice(0, 80) });
}

// ---- P7 ----
{
  const bytes = readFileSync(join(root, PAGE));
  const brotli = brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  console.log(`weight: raw ${bytes.length} B, brotli -q11 ${brotli} B`);
  check('P7: brotli -q11 is under 25 KB, the number that governs what a reader downloads', brotli < 25 * 1024, { brotli });
}

// ---- P6: both boxes, filled by the page, whole and wide enough on a phone ----
{
  const built = readFileSync(join(root, PAGE), 'utf8');
  check('P6: the page fills the letter from the engine rather than from a hand-typed string', /byId\('message'\)\.textContent = state\.letter/.test(built), null);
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
      set('amount', '5000'); set('rate', '7.5'); set('instalments', '24'); set('paid', '24'); set('firstDate', '2026-01-05'); set('credited', '134500');
      // The page refuses to compute without a named rate of tax at source, so the letter cannot appear until
      // one is chosen. That refusal is right - the page does not assume a tax rate - and the test has to
      // satisfy it rather than work around it.
      const mode = document.getElementById('tdsMode');
      mode.value = '10';
      mode.dispatchEvent(new Event('change', { bubbles: true }));
      set('tdsMode', '10');
      const boxes = ['message', 'statement'].map((id) => document.getElementById(id));
      return {
        lengths: boxes.map((b) => b.textContent.length),
        widths: boxes.map((b) => Math.round(b.getBoundingClientRect().width)),
        viewport: window.innerWidth,
        overflow: boxes.map((b) => b.scrollHeight - b.clientHeight),
        headings: [...document.querySelectorAll('h2')].map((h) => h.textContent.trim()).filter((t) => /letter|statement/i.test(t)),
        button: (document.getElementById('copy') || {}).textContent,
      };
    });
    if (shape.lengths.some((n) => n === 0)) problems.push({ width, empty: shape.lengths });
    if (shape.widths.some((w) => w < shape.viewport * 0.8)) problems.push({ width, narrow: shape.widths, viewport: shape.viewport });
    if (shape.overflow.some((n) => n > 1)) problems.push({ width, overflow: shape.overflow });
    if (width === 390) {
      check('P6: the two headings name the two artefacts', shape.headings.join(' | ') === 'The letter to send | The statement, to keep', shape.headings);
      check('P6: the copy button copies the letter', /copy the letter/i.test(shape.button || ''), shape.button);
    }
  }
  check('P6: both boxes are filled, whole and at least 80 per cent of the viewport wide at 320 and 390 px', problems.length === 0, problems);
  await browser.close();
  server.close();
}

console.log(fails === 0 ? '\nrd-letter: the letter and the statement are one unit, measured against the pre-registration' : `\nrd-letter: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
