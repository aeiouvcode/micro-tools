// The move-out letter: predictions P1-P9 from move-out-letter-PRE-REGISTRATION.md, plus the tenth the
// parent added - no number in the letter that is not also on the statement below it.
//
// Run:  node tests/mo-letter.mjs
//
// The two artefacts are one unit: the letter is what the tenant sends, the statement is the evidence that
// every figure in it came from the reader's own numbers. P1 and P10 are what hold that unit together, so
// they are measured over generated settlements rather than on one hand-written example.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { settlement, settlementMessage, statementText, formatMoney } from '../settlement.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'move-out-settlement.html';
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

const rng = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (next, list) => list[Math.floor(next() * list.length)];

// A letter is read by someone who never saw the page, so it cannot point at it.
const PAGE_RELATIVE = /\bentered above\b|\bthe rate I gave\b|\bthis page\b|\bas typed above\b|\bthe recheck\b|\byou entered\b|\bthe calculator\b|\bthe fields above\b/gi;
// The tool does no law: it does the arithmetic on what the reader typed.
const LAW_ADVICE = /\blegal(ly)?\b|\blaw\b|\bentitled\b|\bentitlement\b|\brights\b|\billegal\b|\bcourt\b|\bmust pay\b|\bliable\b|\bsue\b|\badvise\b|\byou should\b/gi;
const numerals = (text) => (String(text).match(/\d+(?:,\d+)*(?:\.\d+)?/g) || []);

const CASES = [];
{
  const next = rng(20261212);
  const days = ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-15', '2026-06-30', '2026-12-31', '2027-02-28', '2025-12-31'];
  for (let i = 0; i < 3000; i += 1) {
    const rent = String(5000 + Math.floor(next() * 200000));
    const deposit = String(Math.floor(next() * 6) * Number(rent));
    const paid = pick(next, ['0', rent, String(Math.floor(Number(rent) / 2))]);
    const hasNotice = next() < 0.6;
    const required = pick(next, ['0', '15', '30', '60', '90']);
    const lastDay = pick(next, days);
    const given = hasNotice ? pick(next, ['2026-01-01', '2026-02-01', '2026-03-01', '2026-05-15', '2026-11-01']) : '';
    const ded = [];
    for (let d = 0; d < Math.floor(next() * 3); d += 1) ded.push(`D${d}: ${Math.floor(next() * 20000)}`);
    const cr = [];
    for (let c = 0; c < Math.floor(next() * 2); c += 1) cr.push(`C${c}: ${Math.floor(next() * 20000)}`);
    const input = {
      currency: pick(next, ['₹', '$']),
      rent, lastDay, rentPaid: paid, deposit,
      method: pick(next, ['actual', 'thirty', 'annual']),
      hasNotice, noticeRequired: required, noticeGiven: given,
      deductions: ded.join('\n'), credits: cr.join('\n'),
    };
    const result = settlement(input);
    if (result && result.ok) CASES.push({ input, result, letter: settlementMessage(result), statement: statementText(result) });
  }
}
console.log(`     ${CASES.length} settlements produced a letter`);

// ---- P1: the letter's net is the statement's net, character for character ----
{
  let same = 0;
  const bad = [];
  for (const c of CASES) {
    const letterNet = /That leaves (.+?) (due back to me|due from me)\./.exec(c.letter);
    const statementNet = /Net the tenant should receive: (.+)/.exec(c.statement) || /Net the tenant still owes: (.+)/.exec(c.statement);
    const nil = /That leaves nothing due either way\./.test(c.letter);
    if (nil) { if (/Net the tenant should receive/.test(c.statement)) { if (bad.length < 3) bad.push({ nil: true, statement: c.statement.slice(0, 120) }); } else same += 1; continue; }
    if (letterNet && statementNet && letterNet[1] === statementNet[1].trim()) same += 1;
    else if (bad.length < 3) bad.push({ letter: letterNet && letterNet[1], statement: statementNet && statementNet[1] });
  }
  check(`P1: the letter's net is the statement's net, character for character, on ${CASES.length} settlements`, same === CASES.length, { same, total: CASES.length, bad });
}

// ---- P10: no number in the letter that is not also on the statement below it ----
{
  let clean = 0;
  const bad = [];
  for (const c of CASES) {
    const inStatement = new Set(numerals(c.statement));
    const stray = numerals(c.letter).filter((n) => !inStatement.has(n));
    if (stray.length === 0) clean += 1;
    else if (bad.length < 3) bad.push({ stray, letter: c.letter.slice(0, 200) });
  }
  check(`P10: every numeral in the letter also appears on the statement, on ${CASES.length} settlements`, clean === CASES.length, { clean, total: CASES.length, bad });
}

// ---- P2: and every rupee figure in the letter is one the result carries ----
{
  let clean = 0;
  const bad = [];
  for (const c of CASES) {
    const r = c.result;
    const known = new Set([r.netText, formatMoney(-r.netMinor, r.currency), r.rentText, r.partMonthText, ...r.lines.map((l) => l.text), ...r.lines.map((l) => l.text.replace('−', ''))]);
    const figures = c.letter.match(/[₹$][\d,.]+/g) || [];
    const stray = figures.filter((f) => !known.has(f));
    if (stray.length === 0) clean += 1;
    else if (bad.length < 3) bad.push({ stray });
  }
  check('P2: every money figure in the letter is one the result carries', clean === CASES.length, { clean, bad });
}

// ---- P3, P4, P5: the words ----
{
  const pointed = CASES.filter((c) => PAGE_RELATIVE.test(c.letter));
  PAGE_RELATIVE.lastIndex = 0;
  check('P3: no letter points at the page or at something the reader cannot see', pointed.length === 0, pointed.slice(0, 2).map((c) => c.letter.slice(0, 200)));
  const legal = CASES.filter((c) => { LAW_ADVICE.lastIndex = 0; return LAW_ADVICE.test(c.letter); });
  LAW_ADVICE.lastIndex = 0;
  check('P4: no letter states a right, a law or advice', legal.length === 0, legal.slice(0, 2).map((c) => (c.letter.match(LAW_ADVICE) || [])[0]));
  const asked = CASES.filter((c) => /Could you confirm whether this agrees with your calculation, and if a line differs, tell me which line and on what basis\?/.test(c.letter));
  check('P5: every letter asks the one question the recipient can answer', asked.length === CASES.length, { asked: asked.length, total: CASES.length });
  // CHANGED 18 DECEMBER, and the reason is the point of the check itself. This used to assert that a letter carries NO
  // tool URL, on the reasoning that a letter is prose you send and a URL in it reads like a footer. The decision was
  // reversed because the letter asks the recipient to check the arithmetic and gave them no way to do it: a landlord
  // holding 841 characters of figures could not see the working behind them. So the assertion flips from "no URL" to
  // "exactly one URL, inside the sentence that offers the working, and never a bare one on its own line".
  // ledger-runs/DECISION-2026-12-18-letter-reference.md records the decision; this check is what holds it.
  const WORKING = /^The working is at https:\/\/aeiouvcode\.github\.io\/micro-tools\/move-out-settlement\.html if you want to check any line\.$/m;
  const bare = CASES.filter((c) => /^\s*https?:\/\//m.test(c.letter));
  check('P5: no letter carries a bare URL on its own line', bare.length === 0, bare.slice(0, 1).map((c) => c.letter.slice(0, 120)));
  const withWorking = CASES.filter((c) => (c.letter.match(/https?:\/\//g) || []).length === 1 && WORKING.test(c.letter));
  check('P5: every letter offers the working in one sentence, exactly one URL', withWorking.length === CASES.length, { ok: withWorking.length, total: CASES.length });
  // THE OTHER DIRECTION, because a letter with no URL passes whether or not the statement still has its line: without
  // this, deleting the provenance line everywhere would satisfy the check above and lose the thing it exists for.
  const statementUrl = CASES.filter((c) => (String(c.statement).match(/https?:\/\//g) || []).length !== 1);
  check('P5: the statement carries exactly one provenance URL', statementUrl.length === 0, statementUrl.slice(0, 1).map((c) => ({ urls: (String(c.statement).match(/https?:\/\//g) || []).length })));
}

// ---- P9: determinism ----
{
  const c = CASES[0];
  check('P9: the same inputs produce the same letter twice', settlementMessage(settlement(c.input)) === c.letter, { first: c.letter.slice(0, 80) });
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

// ---- P6: both boxes show their whole content on a phone ----
{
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
    await page.evaluate(() => {
      const set = (id, value) => { const el = document.getElementById(id); el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); };
      set('rent', '45000'); set('lastDay', '2026-03-31'); set('rentPaid', '0'); set('deposit', '135000');
    });
    const shape = await page.evaluate(() => {
      const boxes = ['message', 'statement'].map((id) => document.getElementById(id));
      return {
        texts: boxes.map((b) => b.value.length),
        overflow: boxes.map((b) => b.scrollHeight - b.clientHeight),
        headings: [...document.querySelectorAll('h2')].map((h) => h.textContent.trim()).filter((t) => /letter|statement/i.test(t)),
        button: (document.getElementById('copy') || {}).textContent,
      };
    });
    if (shape.texts.some((n) => n === 0)) overflows.push({ width, empty: shape.texts });
    if (shape.overflow.some((n) => n > 1)) overflows.push({ width, overflow: shape.overflow });
    if (width === 390) {
      check('P6: the two headings name the two artefacts', shape.headings.join(' | ') === 'The letter to send | The statement, to keep', shape.headings);
      check('P6: the copy button copies the letter, which is the thing that gets sent', /copy the letter/i.test(shape.button || ''), shape.button);
    }
  }
  check('P6: both boxes show their whole content at 320 and 390 px', overflows.length === 0, overflows);
  await browser.close();
  server.close();
}

// ---- The state line: what the page may say about the law, and what it must not ----
//
// The assertion that matters here is NEGATIVE. A positive check ("Delhi's line mentions deposits") passes while a cap
// sentence rides along beside it, and a cap sentence in a state whose Act has none is the one error that would put a
// false right in front of a tenant. So every state is checked for what its line must NOT contain, and the letter is
// checked for statutory language in every state - it stays law-free by design (settlementMessage), so a section number
// appearing in it means the branch leaked into the thing the landlord reads.
{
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
  await page.setViewport({ width: 390, height: 900, deviceScaleFactor: 2, isMobile: true });
  await page.goto(`${origin}/${PAGE}`, { waitUntil: 'load' });
  await page.evaluate(() => {
    const set = (id, value) => { const el = document.getElementById(id); el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('rent', '45000'); set('lastDay', '2026-03-31'); set('rentPaid', '0'); set('deposit', '135000');
  });

  const lineFor = async (key) => {
    await page.evaluate((k) => { const el = document.getElementById('state'); el.value = k; el.dispatchEvent(new Event('change', { bubbles: true })); }, key);
    return page.evaluate(() => ({ line: document.getElementById('lawLine').textContent, letter: document.getElementById('message').value }));
  };

  const CAP = /two months/i;
  const SECTION = /\bs(?:ection)?\.?\s?1[16]\b|section 16\(2\)|s\.11\(1\)\(a\)|s\.11\(2\)/i;
  const out = {};
  for (const key of ['none', 'delhi', 'karnataka', 'uttarakhand', 'arunachal']) out[key] = await lineFor(key);

  check('the state line: Delhi says the Act has no deposit provision', /no security-deposit provision/i.test(out.delhi.line), out.delhi.line);
  check('the state line: Delhi claims NO cap and borrows NO receipt section', !CAP.test(out.delhi.line) && !SECTION.test(out.delhi.line), out.delhi.line);
  check('the state line: Karnataka cites s.16(2) and claims NO cap', /s\.16\(2\)/i.test(out.karnataka.line) && !CAP.test(out.karnataka.line), out.karnataka.line);
  check('the state line: Uttarakhand cites the cap and the refund sections', CAP.test(out.uttarakhand.line) && /s\.11\(1\)\(a\)/.test(out.uttarakhand.line) && /s\.11\(2\)/.test(out.uttarakhand.line), out.uttarakhand.line);
  check('the state line: Arunachal cites its own Act and both sections', CAP.test(out.arunachal.line) && /Arunachal Pradesh Tenancy Act, 2022/.test(out.arunachal.line), out.arunachal.line);
  check('the state line: a state not listed claims nothing from a statute', /does not carry your state/i.test(out.none.line) && !CAP.test(out.none.line) && !SECTION.test(out.none.line), out.none.line);
  const leaks = Object.entries(out).filter(([, v]) => CAP.test(v.letter) || SECTION.test(v.letter)).map(([k]) => k);
  check('the letter stays law-free in every state: no cap and no section number reaches it', leaks.length === 0, { leaks, sample: out.karnataka.letter.slice(0, 160) });
  await browser.close();
  server.close();
}

console.log(fails === 0 ? '\nmo-letter: the letter and the statement are one unit, measured against the pre-registration' : `\nmo-letter: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
