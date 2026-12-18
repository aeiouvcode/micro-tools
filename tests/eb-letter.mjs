// The electricity letter: predictions P1-P10 from electricity-letter-PRE-REGISTRATION.md, measured.
//
// Run:  node tests/eb-letter.mjs
//
// P10 is the standing prediction for every letter in this lane: no number in the letter that is not also on
// the statement below it. The statement is the evidence, the letter is the message, and a letter that knows
// something the evidence does not is the two artefacts disagreeing about what is true.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { checkBill, ebillMessage, statementText, formatMoney, VERDICTS } from '../ebill.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'electricity-bill-check.html';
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

// ---- the generated bills: every verdict class, both duty bases, part months, multipliers ----
const CASES = [];
{
  const next = rng(20261214);
  const months = ['2026-01', '2026-02', '2026-03', '2026-07', '2026-12'];
  for (let i = 0; i < 3000; i += 1) {
    const r1 = 3 + Math.floor(next() * 6);
    const r2 = r1 + 1 + Math.floor(next() * 4);
    const r3 = r2 + 1 + Math.floor(next() * 5);
    const slabs = [{ upTo: '100', rate: String(r1) + '.50' }, { upTo: '300', rate: String(r2) + '.25' }, { upTo: '', rate: String(r3) + '.40' }];
    const units = String(50 + Math.floor(next() * 700));
    const fixed = String(Math.floor(next() * 400));
    const dutyPct = String(Math.floor(next() * 3) * 2);
    const input = {
      month: months[Math.floor(next() * months.length)],
      units,
      multiplier: next() < 0.2 ? '2' : '1',
      slabs,
      fixed,
      prorataDays: next() < 0.15 ? '15' : '',
      dutyPct,
      dutyBase: next() < 0.5 ? 'energyFixed' : 'energy',
      printed: '0',
      others: '',
    };
    const probe = checkBill(input);
    // THIS SKIP IS A GENERATOR FILTER, NOT A CHECK SKIPPING A RESULT, and the difference is the whole point of the
    // sweep: the draws are random, so some are invalid by construction. They are counted and printed rather than
    // silently dropped, so a reader can see how much of the population was discarded and whether it is growing.
    if (probe.errors && probe.errors.length) { discardedDraws += 1; continue; }
    // Three classes: the printed total is the arithmetic (match), the arithmetic rounded (rounding), and a
    // printed figure that follows a convention the page cannot see (differs).
    const off = [0n, 40n, 5000n, -5000n, 15000n][Math.floor(next() * 5)];
    input.printed = String(Number(formatMoney(probe.total + off, '₹').replace(/[₹,]/g, '')));
    const result = checkBill(input);
    if (result.errors && result.errors.length) { discardedDraws += 1; continue; }
    if (result.total == null) continue;
    CASES.push({ input, result, letter: ebillMessage(result), statement: statementText(result, { date: '2026-12-12', url: 'https://aeiouvcode.github.io/micro-tools/electricity-bill-check.html' }) });
  }
}
let discardedDraws = 0;
const byVerdict = CASES.reduce((acc, c) => { acc[c.result.verdict] = (acc[c.result.verdict] || 0) + 1; return acc; }, {});
console.log(`     ${CASES.length} bills produced a letter: ${JSON.stringify(byVerdict)}; ${discardedDraws} random draw(s) discarded as invalid before a letter existed`);
check('the generator reached every verdict class the letter has a sentence for', byVerdict[VERDICTS.match] > 0 && byVerdict[VERDICTS.differs] > 0, byVerdict);

// ---- P1: the letter's two figures are the statement's own strings ----
{
  let same = 0;
  const bad = [];
  for (const c of CASES) {
    const total = formatMoney(c.result.total, c.result.currency);
    const printed = formatMoney(c.result.printed, c.result.currency);
    const ok = c.letter.includes(`the lines come to ${total}`) && c.letter.includes(`The bill prints ${printed}`) && c.statement.includes(`The lines add to: ${total}`) && c.statement.includes(`The bill printed: ${printed}`);
    if (ok) same += 1;
    else if (bad.length < 3) bad.push({ letter: c.letter.slice(0, 200), statement: c.statement.slice(0, 200) });
  }
  check(`P1: both figures in the letter are the statement's own strings, on ${CASES.length} bills`, same === CASES.length, { same, bad });
}

// ---- P10, the standing prediction: no number in the letter that is not on the statement ----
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

// ---- P2: every money figure in the letter is one the result carries ----
{
  let clean = 0;
  const bad = [];
  for (const c of CASES) {
    const r = c.result;
    const known = new Set([formatMoney(r.total, r.currency), formatMoney(r.printed, r.currency), formatMoney(r.magnitude, r.currency), formatMoney(r.duty, r.currency), formatMoney(r.fixedCharged, r.currency), ...r.slabLines.map((l) => formatMoney(l.amount, r.currency)), ...r.others.map((o) => formatMoney(o.amount, r.currency))]);
    const figures = c.letter.match(/[₹]\d+(?:,\d+)*(?:\.\d+)?/g) || [];
    const stray = figures.filter((f) => !known.has(f));
    if (stray.length === 0) clean += 1;
    else if (bad.length < 3) bad.push({ stray });
  }
  check('P2: every money figure in the letter is one the result carries', clean === CASES.length, { clean, bad });
}

// ---- P3, P4, P5: the words ----
{
  const pointed = CASES.filter((c) => { PAGE_RELATIVE.lastIndex = 0; return PAGE_RELATIVE.test(c.letter); });
  PAGE_RELATIVE.lastIndex = 0;
  check('P3: no letter points at the page or at something the board cannot see', pointed.length === 0, pointed.slice(0, 2).map((c) => (c.letter.match(PAGE_RELATIVE) || [])[0]));
  const accused = CASES.filter((c) => { LAW_ACCUSE.lastIndex = 0; return LAW_ACCUSE.test(c.letter); });
  LAW_ACCUSE.lastIndex = 0;
  check('P4: no letter states a right, a law, or accuses the board', accused.length === 0, accused.slice(0, 2).map((c) => (c.letter.match(LAW_ACCUSE) || [])[0]));
  const oneQuestion = CASES.filter((c) => (c.letter.match(/\?/g) || []).length === 1);
  check('P5: every letter carries exactly one question', oneQuestion.length === CASES.length, { withOne: oneQuestion.length, total: CASES.length });
  // CHANGED 18 DECEMBER: this used to assert the letter carries NO tool URL. The decision was reversed for every
  // page whose letter asks the recipient to confirm figures - a letter that asks for confirmation and gives no way to
  // check cannot be verified by the person it is addressed to. The letter now offers the working in one sentence with
  // exactly one URL. ledger-runs/DECISION-2026-12-18-letter-reference.md records the decision.
  const WORKING = /^The working is at https:\/\/aeiouvcode\.github\.io\/micro-tools\/electricity\-bill\-check\.html if you want to check any line\.$/m;
  const withUrl = CASES.filter((c) => (c.letter.match(/https?:\/\//g) || []).length === 1 && WORKING.test(c.letter));
  check('P5: every letter offers the working in one sentence, exactly one URL', withUrl.length === CASES.length, { ok: withUrl.length, total: CASES.length });
}

// ---- P9: determinism ----
{
  const c = CASES[0];
  check('P9: the same inputs produce the same letter twice', ebillMessage(checkBill(c.input)) === c.letter, { first: c.letter.slice(0, 80) });
}

// ---- P7: weight, brotli governing ----
{
  const bytes = readFileSync(join(root, PAGE));
  const brotli = brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  const gzip = gzipSync(bytes, { level: 9 }).length;
  console.log(`weight: raw ${bytes.length} B, gzip -9 ${gzip} B, brotli -q11 ${brotli} B`);
  check('P7: brotli -q11 is under 25 KB, the number that governs what a reader downloads', brotli < 25 * 1024, { brotli });
  check('P7: raw is under the 80 KB bloat guard, reported beside the governing brotli figure', bytes.length < 80 * 1024, { raw: bytes.length });
}

// ---- P6: both boxes show their whole content on a phone, and the page fills them from the engine ----
{
  const built = readFileSync(join(root, PAGE), 'utf8');
  check('P6: the page fills the letter from the engine rather than from a hand-typed string', /byId\('message'\)\.value = ebillMessage\(res\)/.test(built), null);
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
  // The longest letter the generator produced, so the boxes are measured on the worst case rather than a short one.
  const longest = CASES.reduce((a, b) => (b.letter.length > a.letter.length ? b : a));
  const overflows = [];
  for (const width of [320, 390]) {
    await page.setViewport({ width, height: 900, deviceScaleFactor: 2, isMobile: true });
    await page.goto(`${origin}/${PAGE}`, { waitUntil: 'load' });
    const shape = await page.evaluate(({ letter, statement }) => {
      const m = document.getElementById('message');
      const s = document.getElementById('statement');
      m.value = letter; s.value = statement;
      for (const box of [m, s]) { box.style.height = 'auto'; box.style.height = (box.scrollHeight + 6) + 'px'; }
      return {
        overflow: [m, s].map((b) => b.scrollHeight - b.clientHeight),
        headings: [...document.querySelectorAll('h2')].map((h) => h.textContent.trim()).filter((t) => /letter|statement/i.test(t)),
        button: (document.getElementById('copy') || {}).textContent,
      };
    }, { letter: longest.letter, statement: longest.statement });
    if (shape.overflow.some((n) => n > 1)) overflows.push({ width, overflow: shape.overflow });
    if (width === 390) {
      check('P6: the two headings name the two artefacts', shape.headings.join(' | ') === 'The letter to send | The statement, to keep', shape.headings);
      check('P6: the copy button copies the letter, which is the thing that gets sent', /copy the letter/i.test(shape.button || ''), shape.button);
    }
  }
  check('P6: both boxes show their whole content at 320 and 390 px on the longest letter generated', overflows.length === 0, overflows);
  await browser.close();
  server.close();
}

console.log(fails === 0 ? '\neb-letter: the letter and the statement are one unit, measured against the pre-registration' : `\neb-letter: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
