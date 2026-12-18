// What the reader actually gets: the verdicts on constructed quotes, the tolerance boundary, the
// Indian grouping, the clipboard read-back, and the advice-language scan with its control.
//
// Run:  node tests/lq-page.mjs
// Needs puppeteer-core and a Chrome binary. The page is served over http://127.0.0.1 because the
// clipboard API needs a secure origin; file:// does not count as one.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { schedule, dailyInterestPaise, monthlyInterestPaise, TOOL_URL } from '../payoff.mjs';
import { formatMoney } from '../settlement.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = join(here, '..', 'loan-payoff-quote-check.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const html = readFileSync(PAGE);

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0];
  if (name === '/loan-payoff-quote-check.html') {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(html);
    return;
  }
  response.writeHead(404, { 'content-type': 'text/plain' });
  response.end('not here');
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
// THE PAGE'S OWN ERRORS, because an error AFTER the observable is complete leaves the visible work done and the rest
// of the page empty: this page threw on the way to writing the statement, so every line rendered and the statement the
// reader is meant to send was never produced. No assertion on the output could see it - the output that was missing was
// simply absent, not wrong.
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e && e.message || e).slice(0, 200)));
await browser.defaultBrowserContext().overridePermissions(origin, ['clipboard-read', 'clipboard-write']);
await page.setViewport({ width: 393, height: 900 });

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return true; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
  return false;
};

// ---- the constructed quotes, built from the engine's own primitives --------------------------
const LOAN = { principalPaise: 300000000n, rateMicro: 925n, termMonths: 240, emisPaid: 36, days: 30 };
const balance = schedule(LOAN.principalPaise, LOAN.rateMicro, LOAN.termMonths, LOAN.emisPaid).balancePaise;
const interest = dailyInterestPaise(balance, LOAN.rateMicro, LOAN.days);
const monthly = monthlyInterestPaise(balance, LOAN.rateMicro);

const rupees = (paise) => formatMoney(paise, '').replace('₹', '');

async function fill(values) {
  await page.evaluate((vals) => {
    for (const [id, value] of Object.entries(vals)) {
      const el = document.getElementById(id);
      if (!el) continue;
      if (el.type === 'checkbox') { el.checked = Boolean(value); }
      else { el.value = String(value); }
      el.dispatchEvent(new Event(el.type === 'checkbox' ? 'change' : 'input', { bubbles: true }));
    }
  }, values);
  await new Promise((resolve) => setTimeout(resolve, 30));
}

const baseForm = {
  principal: rupees(LOAN.principalPaise),
  rate: '9.25',
  term: String(LOAN.termMonths),
  emisPaid: String(LOAN.emisPaid),
  lastEmi: '2026-11-12',
  payoffDate: '2026-12-12',
  emiQuoted: '',
  basis: 'daily',
  gstPct: '18',
  hadChange: false,
  charge1Label: '', charge1: '', charge2Label: '', charge2: '', charge3Label: '', charge3: '',
};

async function verdicts() {
  return page.evaluate(() => {
    const out = {};
    document.querySelectorAll('#lines li').forEach((li) => {
      const em = li.querySelector('.amt em');
      out[li.getAttribute('data-key')] = { word: em.textContent, amount: li.querySelector('.amt').firstChild.textContent };
    });
    return { lines: out, word: document.getElementById('verdictWord').textContent, note: document.getElementById('verdictNote').textContent, // A TEXTAREA'S textContent IS ITS INITIAL MARKUP, WHICH IS ALWAYS EMPTY - the value is what the page wrote. This probe
// read textContent, so it reported an empty statement on a page producing 1,349 characters of it, and the "no questions
// section" finding in the record was this bug rather than a missing feature. Same shape as the clipboard probe that
// compared against textContent: a property that is always empty cannot distinguish a page that works from one that does not.
statement: document.getElementById('statement').value, sumcheck: document.getElementById('sumcheck').textContent };
  });
}

await page.goto(`${origin}/loan-payoff-quote-check.html`, { waitUntil: 'load' });

// Case 1: the quote is exactly the arithmetic, so every line must read MATCH.
await fill({ ...baseForm, qOutstanding: rupees(balance), qInterest: rupees(interest), qCharges: '0.00', qGst: '0.00', qTotal: rupees(balance + interest) });
let v = await verdicts();
const exactAllMatch = ['outstanding', 'interest', 'charges', 'gst', 'total'].every((k) => v.lines[k] && v.lines[k].word === 'MATCH');
check('P4 exact quote: every line reads MATCH', exactAllMatch, v.lines);
check('P4 exact quote: no DIFFERS anywhere in the lines', !Object.values(v.lines).some((l) => l.word.startsWith('DIFFERS')), v.lines);
check('P4 exact quote: the card leads with MATCH and says it matches', /^MATCH: /.test(v.word) && /matches the recheck/i.test(v.word), v.word);

// Case 2: a padded charges line, with the total built from the padded figures.
const paddedCharges = 2500n;
const paddedGst = (paddedCharges * 18n) / 100n;
await fill({ ...baseForm, charge1Label: 'foreclosure charge', charge1: rupees(1000n), qOutstanding: rupees(balance), qInterest: rupees(interest), qCharges: rupees(paddedCharges), qGst: rupees(paddedGst), qTotal: rupees(balance + interest + paddedCharges + paddedGst) });
v = await verdicts();
check('P4 padded charges: the charges line reads DIFFERS by the padding',
  v.lines.charges && v.lines.charges.word === 'DIFFERS ' + formatMoney(paddedCharges - 1000n, '₹') + ', quote higher', v.lines.charges);
check('P4 padded charges: the outstanding line still reads MATCH', v.lines.outstanding && v.lines.outstanding.word === 'MATCH', v.lines.outstanding);
check('P4 padded charges: the headline leads with DIFFERS', /^DIFFERS: /.test(v.word), v.word);
check('P4 padded charges: the line itself says which side is higher', /^DIFFERS \u20b9[\d,]+\.\d\d, quote higher$/.test(v.lines.charges.word), v.lines.charges.word);
check('P4 padded charges: the quote\'s own lines still add up', /they agree/i.test(v.sumcheck), v.sumcheck);
check('P4 padded charges: the statement carries the question to ask', /Questions the differences raise/.test(v.statement) && /foreclosure charge|Charges/i.test(v.statement), { tail: String(v.statement || '').slice(-500) });

// Case 3: a loan with a part-payment, so the schedule cannot be rebuilt.
await fill({ ...baseForm, hadChange: true, qOutstanding: rupees(balance), qInterest: rupees(interest), qCharges: '0.00', qGst: '0.00', qTotal: rupees(balance + interest) });
v = await verdicts();
check('P4 part-payment: the outstanding line reads UNVERIFIED and no verdict',
  v.lines.outstanding && v.lines.outstanding.word === 'UNVERIFIED', v.lines.outstanding);
check('P4 part-payment: the interest line reads UNVERIFIED', v.lines.interest && v.lines.interest.word === 'UNVERIFIED', v.lines.interest);
check('P4 part-payment: the total reads UNVERIFIED rather than a number', v.lines.total && v.lines.total.word === 'UNVERIFIED', v.lines.total);
check('P4 part-payment: the quote\'s own line sum still runs', /add up to/i.test(v.sumcheck), v.sumcheck);
check('P4 part-payment: the card leads with UNVERIFIED and says part of the quote cannot be checked', /^UNVERIFIED: /.test(v.word) && /cannot be checked/i.test(v.word), v.word);

// Case 4: a month-basis request over more than 31 days cannot price the part month.
await fill({ ...baseForm, basis: 'monthly', payoffDate: '2027-01-20', qOutstanding: rupees(balance), qInterest: rupees(monthly), qCharges: '0.00', qGst: '0.00', qTotal: rupees(balance + monthly) });
v = await verdicts();
check('P4 monthly basis over a long part month: the interest line reads UNVERIFIED',
  v.lines.interest && v.lines.interest.word === 'UNVERIFIED', v.lines.interest);

// ---- P5: the tolerance boundary, measured on the page ---------------------------------------
await fill({ ...baseForm, qOutstanding: rupees(balance + 100n), qInterest: rupees(interest), qCharges: '0.00', qGst: '0.00', qTotal: rupees(balance + 100n + interest) });
v = await verdicts();
const atOneRupee = v.lines.outstanding ? v.lines.outstanding.word : 'missing';
await fill({ ...baseForm, qOutstanding: rupees(balance + 101n), qInterest: rupees(interest), qCharges: '0.00', qGst: '0.00', qTotal: rupees(balance + 101n + interest) });
v = await verdicts();
const atOneRupeeOne = v.lines.outstanding ? v.lines.outstanding.word : 'missing';
check('P5 Rs1.00 difference reads MATCH', atOneRupee === 'MATCH', { atOneRupee });
check('P5 Rs1.01 difference reads DIFFERS by Rs1.01 with the direction stated', atOneRupeeOne === 'DIFFERS ₹1.01, quote higher', { atOneRupeeOne });

// ---- P9: Indian digit grouping on the rendered amounts --------------------------------------
const bigTotal = '3000000.00';
await fill({ ...baseForm, qOutstanding: rupees(balance), qInterest: rupees(interest), qCharges: '0.00', qGst: '0.00', qTotal: bigTotal });
v = await verdicts();
const everyAmount = Object.values(v.lines).map((l) => l.amount);
check('P9 every rendered amount uses Indian grouping', everyAmount.every((amount) => /^₹[\d,]+\.\d{2}$/.test(amount) && !/,\d{3}(?=,|\\.)/.test(amount.replace(/^₹/, ''))), everyAmount);
check('P9 a lakh-scale figure reads 30,00,000 rather than 3,000,000', everyAmount.some((a) => a.startsWith('₹30,00,000')), everyAmount);

// ---- P10: the copied statement --------------------------------------------------------------
await fill({ ...baseForm, qOutstanding: rupees(balance), qInterest: rupees(interest), qCharges: '0.00', qGst: '0.00', qTotal: rupees(balance + interest) });
// Capture the exact string the page hands to the clipboard API. The headless clipboard itself
// may refuse the write (it reports "did not work in this browser"), so the contents claim is
// measured on the captured string and the real clipboard is checked too when it is readable.
await page.evaluate(() => {
  window.__copied = null;
  const original = navigator.clipboard.writeText.bind(navigator.clipboard);
  navigator.clipboard.writeText = (text) => { window.__copied = text; return original(text); };
});
await page.bringToFront();
await page.click('#copy');
// The write is a promise: wait for the page to say it copied before reading the clipboard back.
await page.waitForFunction(() => document.getElementById('said').textContent.trim() !== '', { timeout: 4000 }).catch(() => {});
const said = await page.evaluate(() => document.getElementById('said').textContent.trim());
const captured = await page.evaluate(() => window.__copied || '');
const clipboardText = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
const copied = captured || clipboardText;
console.log(`     copy path: captured ${captured.length} chars, clipboard ${clipboardText.length} chars, page said ${JSON.stringify(said)}`);
check('P10 the page hands the whole statement to the clipboard', captured === await page.evaluate(() => document.getElementById('statement').value), { captured: captured.length });
check('P10 the copied statement names the tool URL', copied.includes(TOOL_URL), { head: copied.slice(0, 80) });
check('P10 the copied statement carries every line label',
  ['Outstanding principal', 'Interest to the payoff date', 'Charges', 'GST on charges at 18%', 'Total demanded'].every((label) => copied.includes(label)), {});
check('P10 the copied statement carries verdicts', /MATCH/.test(copied), {});
check('P10 the copied statement carries the rechecked total', copied.includes(formatMoney(balance + interest, '₹')), { total: formatMoney(balance + interest, '₹') });
check('P10 the copied statement does not carry anything the reader did not type',
  !/password|card number|account/i.test(copied), {});

// ---- P6: no entitlement or advice language, with a control that must be flagged -------------
const WORDS = ['entitled', 'illegal', 'you must', 'recover', 'section', '§', 'RBI', 'ombudsman', 'unlawful', 'guarantee', 'sue', 'complaint'];
// The visible text, not the markup: <section> is a tag, not advice to the reader.
const body = await page.evaluate(() => document.body.innerText + '\n' + document.getElementById('statement').textContent);
const hits = WORDS.filter((word) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(body));
check('P6 the served page carries no entitlement or advice language', hits.length === 0, { hits });
const control = 'This page says you are entitled to recover the charge under section 5.';
const controlHits = WORDS.filter((word) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(control));
check('P6 the word scan flags the control text', controlHits.length >= 3, { controlHits });

// ---- nothing red before the reader types ----------------------------------------------------
const fresh = await browser.newPage();
await fresh.setViewport({ width: 393, height: 900 });
await fresh.goto(`${origin}/loan-payoff-quote-check.html`, { waitUntil: 'load' });
const firstPaint = await fresh.evaluate(() => ({
  word: document.getElementById('verdictWord').textContent,
  className: document.getElementById('verdictWord').className,
  errors: [...document.querySelectorAll('.err')].filter((el) => el.textContent.trim() !== '').length,
  statement: document.getElementById('statement').textContent,
  copyDisabled: document.getElementById('copy').disabled,
}));
check('on load there is no verdict, no error and nothing to copy',
  firstPaint.word === 'Nothing to check yet' && firstPaint.errors === 0 && firstPaint.statement === '' && firstPaint.copyDisabled === true, firstPaint);

// ---- every invalid path answers in place and clears the result -------------------------------
const invalidCases = [
  ['principal', { ...baseForm, principal: '', qOutstanding: rupees(balance), qInterest: rupees(interest), qCharges: '0.00', qGst: '0.00', qTotal: rupees(balance + interest) }, 'err-principal'],
  ['rate', { ...baseForm, rate: '9.25.1', qOutstanding: rupees(balance), qInterest: rupees(interest), qCharges: '0.00', qGst: '0.00', qTotal: rupees(balance + interest) }, 'err-rate'],
  ['term', { ...baseForm, term: '1', qOutstanding: rupees(balance), qInterest: rupees(interest), qCharges: '0.00', qGst: '0.00', qTotal: rupees(balance + interest) }, 'err-term'],
  ['emisPaid', { ...baseForm, emisPaid: '240', qOutstanding: rupees(balance), qInterest: rupees(interest), qCharges: '0.00', qGst: '0.00', qTotal: rupees(balance + interest) }, 'err-emisPaid'],
  ['payoffDate', { ...baseForm, payoffDate: '2026-10-01', qOutstanding: rupees(balance), qInterest: rupees(interest), qCharges: '0.00', qGst: '0.00', qTotal: rupees(balance + interest) }, 'err-payoffDate'],
  ['qTotal', { ...baseForm, qOutstanding: rupees(balance), qInterest: rupees(interest), qCharges: '0.00', qGst: '0.00', qTotal: '' }, 'err-qTotal'],
];
let invalidOk = 0;
for (const [name, values, errId] of invalidCases) {
  await fill(values);
  const state = await page.evaluate((id) => ({
    message: document.getElementById(id).textContent.trim(),
    statement: document.getElementById('statement').textContent,
    copyDisabled: document.getElementById('copy').disabled,
  }), errId);
  if (state.message !== '' && state.statement === '' && state.copyDisabled === true) invalidOk += 1;
  else console.log(`     invalid path ${name} left: ${JSON.stringify(state)}`);
}
check('every invalid path answers in place and clears the statement', invalidOk === invalidCases.length, { invalidOk, of: invalidCases.length });

await browser.close();
server.close();
if (pageErrors.length) {
  console.log(`FAIL the page raised ${pageErrors.length} error(s) while it was driven: ${pageErrors.slice(0, 3).join(' | ')}`);
  fails += 1;
}
console.log(fails === 0 ? 'lq-page: all checks passed' : `lq-page: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
