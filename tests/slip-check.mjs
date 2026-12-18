// The salary slip page: predictions P3, P5-P10 and P12 from salary-slip-check-PRE-REGISTRATION.md.
//
// Run:  node tests/slip-check.mjs
//
// P1, P2, P4 and P11 are measured in slip-engine.mjs against the statute and the tax page's worked figures.
// This suite covers what only the page can be asked: the letter's properties, the two boxes, the weight, and
// whether the fixture a reader sees first is a plausible slip.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { checkSlip, slipMessage, statementText, formatMoney, CESS_PCT } from '../salary-slip.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'salary-slip-check.html';
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};
const numerals = (text) => (String(text).match(/\d+(?:,\d+)*(?:\.\d+)?/g) || []);
const PAGE_RELATIVE = /\bentered above\b|\bthe rate I gave\b|\bthis page\b|\bas typed above\b|\bthe recheck\b|\byou entered\b|\bthe calculator\b|\bthe fields above\b/gi;
const LAW_ACCUSE = /\blegal(ly)?\b|\blaw\b|\bentitled\b|\brights\b|\billegal\b|\bovercharg|\bfraud\b|\bcheat|\bmust pay\b|\bliable\b|\bcomplaint\b|\bsue\b|\badvise\b|\byou should\b|\bis wrong\b/gi;

const rng = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const CASES = [];
const AGREE = [];
{
  const next = rng(20261218);
  for (let i = 0; i < 600; i += 1) {
    const annualGross = String(300000 + Math.floor(next() * 3000000));
    const pfWages = String(Math.floor(Number(annualGross) * (0.3 + next() * 0.4)));
    const pfExpected = Math.round(Number(pfWages) * 0.12);
    const agree = next() < 0.34;
    const base = {
      regime: next() < 0.5 ? 'new' : 'old',
      annualGross,
      ptAnnual: ['0', '2500', '2400'][Math.floor(next() * 3)],
      pfWages,
      pfPrinted: String(pfExpected + [0, 0, 1200, -1200][Math.floor(next() * 4)]),
      tdsAnnual: '0',
    };
    // A slip that agrees on every line is a class the suite must reach: the agreeing letter is what the
    // sign-flip rows are compared against, so it cannot be assumed rather than produced.
    if (agree) {
      const probe = checkSlip(base);
      if (probe.ok) {
        const total = probe.tax.total;
        base.pfPrinted = String(pfExpected);
        base.tdsAnnual = total % 100n === 0n ? String(total / 100n) : `${total / 100n}.${String(total % 100n).padStart(2, '0')}`;
      }
    } else {
      base.tdsAnnual = String(Math.floor(next() * 400000));
    }
    const input = base;
    const result = checkSlip(input);
    if (!result.ok) continue;
    const letter = slipMessage(result);
    if (letter === '') { AGREE.push({ input, result }); continue; }
    CASES.push({ input, result, letter, statement: statementText(result) });
  }
}
const classes = CASES.reduce((acc, c) => { const k = c.result.lines.filter((l) => l.verdict === 'differs').length; acc[k] = (acc[k] || 0) + 1; return acc; }, {});
console.log(`     ${CASES.length} slips produced a letter, by number of differing lines: ${JSON.stringify(classes)}`);
check('the generator reached both agreeing and differing slips', AGREE.length > 0 && CASES.length > 0, { agreeing: AGREE.length, differing: CASES.length });
check('P13: a slip where every figure agrees produces no letter at all', AGREE.length > 0 && AGREE.every((c) => slipMessage(c.result) === ''), { agreeing: AGREE.length });
check('P13: and that slip still gets its statement', AGREE.every((c) => statementText(c.result).includes('Salary slip check')), AGREE.length);

// ---- P6, standing: no numeral in the letter that is not on the statement ----
{
  let clean = 0;
  const bad = [];
  for (const c of CASES) {
    const inStatement = new Set(numerals(c.statement));
    const stray = numerals(c.letter).filter((n) => !inStatement.has(n));
    if (stray.length === 0) clean += 1;
    else if (bad.length < 3) bad.push({ stray, letter: c.letter.slice(0, 220) });
  }
  check(`P6: every numeral in the letter also appears on the statement, on ${CASES.length} slips`, clean === CASES.length, { clean, bad });
}

// ---- P15: the letter carries the three figures the taxable income is built from ----
{
  const missing = CASES.filter((c) => {
    const want = [formatMoney(c.result.annualGross), formatMoney(c.result.standard)];
    return want.some((figure) => !c.letter.includes(figure));
  });
  check(`P15: every letter carries the gross and the standard deduction it used, on ${CASES.length} slips`, missing.length === 0, missing.length);
  const ptMissing = CASES.filter((c) => !c.letter.includes(formatMoney(c.result.ptAnnual)));
  check('P15: and the professional tax figure, deducted or explicitly not', ptMissing.length === 0, ptMissing.length);
  const wrongWay = CASES.filter((c) => (c.result.ptDeductible ? !/less the standard deduction of .* and the professional tax of/.test(c.letter) : !/not deducted from it, because section 202\(2\)\(a\)\(iv\)/.test(c.letter)));
  check('P15: the letter states PT as deducted in the old regime and as excluded in the new one', wrongWay.length === 0, wrongWay.slice(0, 2).map((c) => c.result.regime));
}

// ---- P3: the payroll caveat appears in every letter whose tax figure moved ----
{
  const taxMoved = CASES.filter((c) => c.result.lines.some((l) => l.key === 'tax' && l.verdict === 'differs'));
  const withCaveat = taxMoved.filter((c) => /investment declaration payroll holds|surcharge and its marginal relief/.test(c.letter));
  check('P3: every letter whose tax differs says it may be about the declaration', withCaveat.length === taxMoved.length, { with: withCaveat.length, total: taxMoved.length });
  const taxHeld = CASES.filter((c) => c.result.lines.every((l) => !(l.key === 'tax' && l.verdict === 'differs')));
  const wrongly = taxHeld.filter((c) => /investment declaration payroll holds/.test(c.letter));
  check('P3: and no letter whose tax agrees asks about the declaration', wrongly.length === 0, wrongly.length);
}

// ---- P5: one question per figure that moved, no URL ----
{
  // The question follows the figure. A letter that states a PF shortfall and then asks about the investment
  // declaration asks payroll to answer about a figure that did not move.
  const wrongCount = CASES.filter((c) => {
    const expected = c.result.lines.filter((l) => l.verdict === 'differs' && (l.key === 'pf' || l.key === 'tax')).length;
    return (c.letter.match(/\?/g) || []).length !== expected;
  });
  check('P5: every letter carries one question per figure that moved', wrongCount.length === 0, wrongCount.length);
  const pfMoved = CASES.filter((c) => c.result.lines.some((l) => l.key === 'pf' && l.verdict === 'differs'));
  const asksAboutPF = pfMoved.filter((c) => /PF wages payroll applied/.test(c.letter));
  check('P5: a letter whose PF differs asks payroll about the PF wages', asksAboutPF.length === pfMoved.length, { with: asksAboutPF.length, total: pfMoved.length });
  // CHANGED 18 DECEMBER: this used to assert the letter carries NO tool URL. The decision was reversed for every
  // page whose letter asks the recipient to confirm figures - a letter that asks for confirmation and gives no way to
  // check cannot be verified by the person it is addressed to. The letter now offers the working in one sentence with
  // exactly one URL. ledger-runs/DECISION-2026-12-18-letter-reference.md records the decision.
  const WORKING = /^The working is at https:\/\/aeiouvcode\.github\.io\/micro-tools\/salary\-slip\-check\.html if you want to check any line\.$/m;
  const withUrl = CASES.filter((c) => (c.letter.match(/https?:\/\//g) || []).length === 1 && WORKING.test(c.letter));
  check('P5: every letter offers the working in one sentence, exactly one URL', withUrl.length === CASES.length, { ok: withUrl.length, total: CASES.length });
  const pointed = CASES.filter((c) => { PAGE_RELATIVE.lastIndex = 0; return PAGE_RELATIVE.test(c.letter); });
  PAGE_RELATIVE.lastIndex = 0;
  check('P5: no letter points at the page', pointed.length === 0, pointed.length);
  const accused = CASES.filter((c) => { LAW_ACCUSE.lastIndex = 0; return LAW_ACCUSE.test(c.letter); });
  LAW_ACCUSE.lastIndex = 0;
  check('P5: no letter states a right, a law, or accuses payroll', accused.length === 0, accused.length);
}

// ---- P7, standing: flipping the sign changes the letter ----
{
  const base = { regime: 'new', annualGross: '1800000', ptAnnual: '2500', pfWages: '900000', pfPrinted: '108000' };
  const short = checkSlip({ ...base, tdsAnnual: '60000' });
  const over = checkSlip({ ...base, tdsAnnual: '140000' });
  check('P7: the two letters differ when the TDS crosses the computed tax', slipMessage(short) !== slipMessage(over), null);
  const pfLow = checkSlip({ ...base, pfPrinted: '90000', tdsAnnual: '100000' });
  const pfHigh = checkSlip({ ...base, pfPrinted: '126000', tdsAnnual: '100000' });
  check('P7: and when the PF figure moves either way', slipMessage(pfLow) !== slipMessage(pfHigh), null);
  check('P7: both PF figures appear in their own statement', statementText(pfLow).includes('\u20b990,000.00') && statementText(pfHigh).includes('\u20b91,26,000.00'), null);
}

// ---- P16: the PF clause says whether it agrees, in words a reader does not have to decode ----
{
  const matching = CASES.filter((c) => c.result.pfDiff === 0n);
  const differing = CASES.filter((c) => c.result.pfDiff !== 0n);
  check('P16: a matching PF figure is stated as matching', matching.length > 0 && matching.every((c) => /comes to .* which matches the slip\./.test(c.letter)), { matching: matching.length, sample: (matching[0] || {}).letter && matching[0].letter.split('\n').find((l) => /PF employee/.test(l)) });
  check('P16: a differing PF figure states the direction and the amount', differing.length > 0 && differing.every((c) => /(short by|over by) /.test(c.letter)), { differing: differing.length, sample: (differing[0] || {}).letter && differing[0].letter.split('\n').find((l) => /PF employee/.test(l)) });
  const doubled = CASES.filter((c) => /on the slip, against .* on the slip/.test(c.letter));
  check('P16: and no letter says "on the slip" twice in the same clause', doubled.length === 0, doubled.length);
}

// ---- P17: the page does not promise a letter narrower than the one it writes ----
{
  const built = readFileSync(join(root, PAGE), 'utf8');
  check('P17: the page never claims the letter names only the differing figure', !/naming the one that differs/.test(built), null);
  check('P17: it says what the letter does, which is set out what was checked and what differs', /sets out what was checked and what differs/.test(built), null);
}

{
  const bytes = readFileSync(join(root, PAGE));
  const brotli = brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  console.log(`weight: raw ${bytes.length} B, brotli -q11 ${brotli} B`);
  check('P9: brotli -q11 is under 25 KB, the number that governs what a reader downloads', brotli < 25 * 1024, { brotli });
  check('P9: raw is under the 80 KB bloat guard', bytes.length < 80 * 1024, { raw: bytes.length });
}

// ---- P8 and P12: the boxes, and the fixture a reader sees first ----
const built = readFileSync(join(root, PAGE), 'utf8');
check('P8: the page fills the letter from the engine rather than from a hand-typed string', /slipMessage\(result\)/.test(built), null);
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
  await page.setViewport({ width, height: 1000, deviceScaleFactor: 2, isMobile: true });
  await page.goto(`${origin}/${PAGE}`, { waitUntil: 'load' });
  const shape = await page.evaluate(() => {
    const boxes = ['message', 'statement'].map((id) => document.getElementById(id));
    return {
      lengths: boxes.map((b) => b.value.length),
      widths: boxes.map((b) => Math.round(b.getBoundingClientRect().width)),
      viewport: window.innerWidth,
      overflow: boxes.map((b) => b.scrollHeight - b.clientHeight),
      headings: [...document.querySelectorAll('h2')].map((h) => h.textContent.trim()).filter((t) => /letter|statement/i.test(t)),
      defaults: ['annualGross', 'ptAnnual', 'pfWages', 'pfPrinted', 'tdsAnnual'].map((id) => document.getElementById(id).value),
    };
  });
  if (shape.lengths.some((n) => n === 0)) problems.push({ width, empty: shape.lengths });
  if (shape.widths.some((w) => w < shape.viewport * 0.8)) problems.push({ width, narrow: shape.widths, viewport: shape.viewport });
  if (shape.overflow.some((n) => n > 1)) problems.push({ width, overflow: shape.overflow });
  if (width === 390) {
    check('P8: the two headings name the two artefacts', shape.headings.join(' | ') === 'The letter to send | The statement, to keep', shape.headings);
    const plausible = Number(shape.defaults[0]) >= 300000 && Number(shape.defaults[1]) > 0 && Number(shape.defaults[3]) > 0 && Number(shape.defaults[4]) > 0;
    check('P12: the fixture a reader sees first is a plausible slip', plausible, shape.defaults);
  }
}
check('P8: both boxes are filled, whole and at least 80 per cent of the viewport wide at 320 and 390 px', problems.length === 0, problems);

// ---- P13 through the page: a clean slip must show the reader that there is nothing to send ----
// The engine refuses to produce a letter; this is the check that the refusal reaches a person.
{
  await page.evaluate(() => {
    const set = (id, value) => {
      const el = document.getElementById(id);
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    set('regime', 'new');
    set('annualGross', '1800000');
    set('ptAnnual', '2500');
    set('pfWages', '900000');
    set('pfPrinted', '108000');
    set('tdsAnnual', '150800');
  });
  const clean = await page.evaluate(() => ({
    letter: document.getElementById('message').value,
    note: document.getElementById('sendNote').textContent,
    copyDisabled: document.getElementById('copy').disabled,
    statement: document.getElementById('statement').value,
  }));
  check('P13 in the page: a clean slip leaves the letter box empty', clean.letter === '', clean.letter.slice(0, 80));
  check('P13 in the page: and says there is nothing to send', /Nothing to send/.test(clean.note), clean.note);
  check('P13 in the page: Copy is disabled, so a clean slip cannot be sent', clean.copyDisabled === true, clean.copyDisabled);
  check('P13 in the page: the statement is still written, with the new-regime figures', clean.statement.includes('17,25,000.00') && clean.statement.includes('1,50,800.00'), clean.statement.split('\n').filter((l) => /Taxable|Tax on the slip/.test(l)));
  check('P14 in the page: the statement shows the PT reason, not just the outcome', /section 202\(2\)\(a\)\(iv\)/.test(clean.statement), null);
}

// P15: three copy defects, none of them a figure. The cess rate in the prose is the engine's constant, so the
// check fails the day the rate changes instead of the letter quietly lying; the error message names no count of
// fields, so it cannot go stale the way "all six figures" did over a five-field form; and the lede no longer
// says the standard deduction is a figure on the slip, which it never was.
{
  const page = readFileSync(join(root, PAGE), 'utf8');
  check('P15 the prose names the cess rate the engine holds', page.includes(`the ${CESS_PCT} per cent cess`), null);
  check('P15 the error message counts no fields', !/all (one|two|three|four|five|six) figures/i.test(page), page.match(/all \w+ figures/gi) || []);
  check('P15 the lede does not call the standard deduction a figure on the slip', !/figures on your slip, checked against the Act/i.test(page), page.match(/Three figures[^.]*\./) || []);
  check('P15 the badge speaks only for figures that were compared', page.includes('Every figure compared agrees') && !page.includes('Every figure agrees'), null);
  check('P15 the rounding rule is stated on the page', /computed to the paisa and the comparison with the TDS is exact to the paisa/.test(page), null);
  check('P15 the surcharge warning has a place that only appears when it applies', /id="surchargeNote" hidden/.test(page) && page.includes('surcharge starts'), null);
  // Provenance per number: four of the page's figures descend from the Finance Act, not from the Income-tax Act,
  // and a reader checking them has to be told which instrument to open.
  check('P15 the page names the Finance Act for the four figures that come from it',
      /Finance Act, 2026, First Schedule/.test(page) && /Part I-A, Paragraph A\(I\)/.test(page) && /Health and Education Cess in section 2\(6\)/.test(page), null);
  check('P15 the standard deduction cites section 19(1) and not Schedule II',
      !/Schedule II, Sl\. No\. 2/.test(page) && /section 19\(1\), Table, Sl\. No\. 2/.test(page), (page.match(/Schedule II[^.]{0,40}/) || []));
}

await browser.close();
server.close();

console.log(fails === 0 ? '\nslip-check: the page, the letter and the boxes, measured against the pre-registration' : `\nslip-check: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
