// What the reader actually gets on the recurring deposit page: the verdicts on constructed
// schedules, the tolerance boundary, the convention rule both ways, the refusal path with no figure
// on any line, the grouping, the clipboard, and the advice scan with its control.
//
// Run:  node tests/rd-page.mjs
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { rdTotals, tdsPaise, TOOL_URL } from '../rd.mjs';
import { formatMoney } from '../settlement.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, '..', 'recurring-deposit-maturity-check.html'));
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0];
  if (name === '/recurring-deposit-maturity-check.html') {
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
await browser.defaultBrowserContext().overridePermissions(origin, ['clipboard-read', 'clipboard-write']);
await page.setViewport({ width: 393, height: 900 });
await page.goto(origin + '/recurring-deposit-maturity-check.html', { waitUntil: 'load' });

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return true; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
  return false;
};

const AMOUNT = 500000n;
const RATE = 700n;
const TERM = 24;
const totals = rdTotals(AMOUNT, RATE, TERM);
const tax = tdsPaise(totals.statedInterestPaise, 10);
const maturity = totals.statedPaise - tax;
const simpleTax = tdsPaise(totals.simpleInterestPaise, 10);
const simpleMaturity = totals.simplePaise - simpleTax;
const rupees = (paise) => formatMoney(paise, '').replace('₹', '');

const base = {
  amount: rupees(AMOUNT), rate: '7.00', instalments: String(TERM), paid: String(TERM), tdsMode: '10',
  credited: rupees(maturity), qInterest: rupees(totals.statedInterestPaise), qTds: rupees(tax),
};

async function reset(extra = {}) {
  await page.evaluate(() => {
    document.getElementById('rd').reset();
    ['fPremature', 'fRateChange', 'fLoanBacked', 'fTdsDiffers', 'fAmountChanged'].forEach((id) => { document.getElementById(id).checked = false; });
    ['amount', 'rate', 'instalments', 'paid', 'credited', 'qInterest', 'qTds', 'tdsCustom', 'tdsAmount', 'firstDate'].forEach((id) => { document.getElementById(id).value = ''; });
    document.getElementById('tdsMode').value = '';
    document.getElementById('tdsMode').dispatchEvent(new Event('change', { bubbles: true }));
  });
  await new Promise((resolve) => setTimeout(resolve, 30));
  await page.evaluate((vals) => {
    for (const [id, value] of Object.entries(vals)) {
      const el = document.getElementById(id);
      if (!el) continue;
      if (el.type === 'checkbox') el.checked = Boolean(value); else el.value = String(value);
      el.dispatchEvent(new Event(el.type === 'checkbox' ? 'change' : 'input', { bubbles: true }));
    }
  }, { ...base, ...extra });
  await new Promise((resolve) => setTimeout(resolve, 50));
}

const read = () => page.evaluate(() => ({
  word: document.getElementById('verdictWord').textContent,
  wordClass: document.getElementById('verdictWord').className,
  note: document.getElementById('verdictNote').textContent,
  lines: Array.from(document.querySelectorAll('#lines li')).map((li) => ({ key: li.getAttribute('data-key'), text: li.textContent, verdict: li.querySelector('.amt em').textContent })),
  convention: document.getElementById('conventionNote').textContent,
  card: document.getElementById('verdictCard').textContent,
  sched: document.querySelectorAll('#schedBody tr').length,
  schedCells: Array.from(document.querySelectorAll('#schedBody tr')).slice(0, 3).map((tr) => tr.lastElementChild.textContent),
  statement: document.getElementById('statement').textContent,
  message: document.getElementById('message').textContent,
  copyDisabled: document.getElementById('copy').disabled,
  why: Array.from(document.querySelectorAll('#why li')).map((li) => li.textContent),
}));

const onLoad = await read();
check('on load: no verdict is claimed', onLoad.word === 'Nothing to check yet' && onLoad.lines.length === 0, onLoad.word);
check('on load: copy is disabled and the schedule is empty', onLoad.copyDisabled === true && onLoad.sched === 0, { copy: onLoad.copyDisabled, rows: onLoad.sched });

await reset();
let result = await read();
const compared = result.lines.filter((line) => line.key !== 'deposited');
const depositedLine = result.lines.find((line) => line.key === 'deposited');
check('P4 an exact credit: the three lines with a passbook figure MATCH', compared.length === 3 && compared.every((line) => line.verdict === 'MATCH'), compared.map((l) => l.verdict));
check('the amount paid in is shown with no verdict word, because there is nothing to match it against', depositedLine && depositedLine.verdict === '' && depositedLine.text.indexOf('\u20b9') !== -1, depositedLine);
check('P4 an exact credit: the headline leads with MATCH', /^MATCH: /.test(result.word) && /matches the arithmetic/.test(result.word) && result.wordClass.includes('match'), result.word);
check('the schedule shows one row per instalment', result.sched === TERM, { rows: result.sched });
check('the schedule amounts use Indian grouping', result.schedCells.every((cell) => /^₹[\d,]+\.\d{2}$/.test(cell)), result.schedCells);

for (const short of [10000n, 49411n, 250000n]) {
  await reset({ credited: rupees(maturity - short) });
  result = await read();
  const total = result.lines.find((line) => line.key === 'maturity');
  check(`P4 a credit short by ${formatMoney(short, '₹')}: DIFFERS by exactly that`, total && total.verdict === 'DIFFERS ' + formatMoney(short, '₹') + ', credit lower', total);
}
check('P4 a short credit: the headline leads with DIFFERS', /^DIFFERS: /.test(result.word) && result.wordClass.includes('differs'), result.word);

await reset({ credited: rupees(maturity - 100n) });
const atOne = (await read()).lines.find((line) => line.key === 'maturity');
await reset({ credited: rupees(maturity - 101n) });
const atOneOhOne = (await read()).lines.find((line) => line.key === 'maturity');
check('P5 a ₹1.00 difference reads MATCH', atOne && atOne.verdict === 'MATCH', atOne);
check('P5 a ₹1.01 difference reads DIFFERS', atOneOhOne && atOneOhOne.verdict === 'DIFFERS ₹1.01, credit lower', atOneOhOne);

const refusals = [
  ['premature closure', { fPremature: true }],
  ['a rate change', { fRateChange: true }],
  ['a loan against the deposit', { fLoanBacked: true }],
  ['tax differing from the rate given', { fTdsDiffers: true }],
  ['an instalment amount that changed', { fAmountChanged: true }],
  ['no tax rate given', { tdsMode: '' }],
  ['tax given as a Form 26AS amount', { tdsMode: 'amount', tdsAmount: rupees(tax) }],
];
for (const [label, extra] of refusals) {
  await reset(extra);
  result = await read();
  const comparedRefused = result.lines.filter((line) => line.key !== 'deposited');
  const depositedRefused = result.lines.find((line) => line.key === 'deposited');
  check(`P4 ${label}: every compared line UNVERIFIED`, comparedRefused.length === 3 && comparedRefused.every((line) => line.verdict === 'UNVERIFIED') && depositedRefused.verdict === '', result.lines.map((l) => l.verdict));
  check(`P4 ${label}: no figure anywhere in the card`, !result.card.includes('₹'), result.card.slice(0, 120));
  check(`P4 ${label}: a reason is shown`, result.why.length >= 1, result.why);
}
await reset({ paid: String(TERM - 2) });
result = await read();
check('P4 instalments paid not matching the term: every compared line UNVERIFIED with no figure', result.lines.filter((line) => line.key !== 'deposited').every((line) => line.verdict === 'UNVERIFIED') && !result.card.includes('₹'), result.why);

await reset();
result = await read();
check('P4b with nothing flagged every line carries a figure', result.lines.every((line) => line.text.includes('₹')) && result.why.length === 0, result.why);

await reset({ credited: rupees(simpleMaturity), qInterest: rupees(totals.simpleInterestPaise), qTds: rupees(simpleTax) });
result = await read();
check('a credit matching the simple convention is not painted as a warning', /^MATCH: /.test(result.word) && /matches the other convention/.test(result.word) && !result.wordClass.includes('differs'), { word: result.word, cls: result.wordClass });
check('the page names it as a convention, not a different answer', /different convention, not a different answer/.test(result.note), result.note);
const simpleMarks = await page.evaluate(() => ({
  classes: Array.from(document.querySelectorAll('#lines .amt em')).map((el) => el.className),
  colors: Array.from(document.querySelectorAll('#lines .amt em')).map((el) => getComputedStyle(el).color),
  maturity: (document.querySelector('#lines li.total .amt em') || {}).textContent,
}));
check('no line is painted as a warning when the credit matches the other convention', simpleMarks.classes.every((cls) => !cls.includes('differs')), simpleMarks.classes);
check('the maturity line says which convention the credit matches', simpleMarks.maturity === 'OTHER CONVENTION', simpleMarks.maturity);
check('every line on that state is painted in one neutral colour', simpleMarks.colors.every((c) => c === simpleMarks.colors[0]), simpleMarks.colors);

const sentenceAt = async (delta) => {
  await reset({ credited: rupees(maturity - delta) });
  return (await read()).convention;
};
const sentenceOne = await sentenceAt(101n);
const sentenceThousand = await sentenceAt(100000n);
check('the "what a difference means" sentence appears in the result', /A difference means your bank used a different one/.test(sentenceOne), sentenceOne);
check('that sentence is identical for a ₹1.01 gap and a ₹1,000 gap', sentenceOne === sentenceThousand && sentenceOne.length > 0, { same: sentenceOne === sentenceThousand });

const TERMS = ['entitled', 'illegal', 'you must', 'recover', 'section', '§', 'RBI', 'ombudsman', 'unlawful', 'guarantee', 'sue', 'complaint', 'owed', 'underpaid', 'cheated', 'lost', 'shortfall'];
const scan = (text) => TERMS.filter((term) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text));
const visible = await page.evaluate(() => document.body.innerText);
const hits = scan(visible);
check('P6 the page carries none of the 17 forbidden terms', hits.length === 0, hits);
const controlHits = scan('You are owed the shortfall; the bank cheated you and you must recover it.');
check('P6 the control sentence is flagged on at least 3 terms', controlHits.length >= 3, controlHits);

const moneyTokens = (await page.evaluate(() => Array.from(document.querySelectorAll('#lines .amt, #sumcheck, #basisNote, #statement, #schedBody td:last-child')).map((el) => el.textContent).join(' '))).match(/₹[\d,]+\.\d{2}/g) || [];
const plain = moneyTokens.filter((token) => {
  const digits = token.slice(1).replace(/\.\d{2}$/, '');
  if (!digits.includes(',')) return false;
  return !/^\d{1,2}(,\d{2})*,\d{3}$/.test(digits);
});
check('P9 every money cell uses Indian grouping', moneyTokens.length > 0 && plain.length === 0, { plain, sample: moneyTokens.slice(0, 4) });

await reset({ credited: rupees(maturity - 49411n) });
await page.click('#copy');
await new Promise((resolve) => setTimeout(resolve, 120));
const copied = await page.evaluate(() => navigator.clipboard.readText());
// The copy button copies the letter, because the letter is what leaves the page. The statement stays on the
// page as the record, so the two assertions split: the clipboard carries the letter and no URL, and the
// statement in its own box still carries the URL, every label and the verdict.
check('P10 the clipboard carries the letter', copied.length > 0 && copied === (await read()).message && /^Subject: the maturity value of my recurring deposit/.test(copied), copied.slice(0, 60));
// CHANGED 18 DECEMBER: this used to require the copied letter to carry NO tool URL. The decision was reversed for every
// page whose letter asks the recipient to confirm figures - a letter that asks for confirmation and gives no way to check
// cannot be verified by the person it is addressed to. The letter now offers the working in one sentence with exactly one
// URL; what this still checks is that it points at nothing else and asks a question. See
// ledger-runs/DECISION-2026-12-18-letter-reference.md. This was the EIGHTH check holding the old decision and the only
// one outside the letter suites - found because a page suite ran after the letters were rebuilt.
check('P10 the letter offers the working once and points at nothing the branch cannot see',
  (copied.match(/https?:\/\//g) || []).length === 1 && copied.includes(TOOL_URL) && /\?/.test(copied), copied.slice(-160));
const statementShown = (await read()).statement;
check('P10 the statement still carries the URL, the labels and the verdict', statementShown.includes(TOOL_URL) && ['Instalments paid in', 'Interest to maturity', 'Tax deducted at source', 'Maturity value'].every((label) => statementShown.includes(label)) && /DIFFERS ₹494\.11/.test(statementShown), statementShown.slice(-160));

const first = (await read()).statement;
await reset({ credited: rupees(maturity) });
await reset({ credited: rupees(maturity - 49411n) });
const again = (await read()).statement;
await page.reload({ waitUntil: 'load' });
await page.evaluate((vals) => {
  for (const [id, value] of Object.entries(vals)) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (el.type === 'checkbox') el.checked = Boolean(value); else el.value = String(value);
    el.dispatchEvent(new Event(el.type === 'checkbox' ? 'change' : 'input', { bubbles: true }));
  }
}, { ...base, credited: rupees(maturity - 49411n) });
await new Promise((resolve) => setTimeout(resolve, 60));
const afterReload = (await read()).statement;
check('P11 the same input gives the same statement after a reload', first === again && first === afterReload, { same: first === again, reload: first === afterReload });

await reset({ firstDate: '2025-06-10' });
const dated = await page.evaluate(() => document.getElementById('dateNote').textContent);
check('the maturity date follows from the first instalment and the term', /10 June 2027/.test(dated) && /730 days/.test(dated), dated);
await reset({ firstDate: '2025-08-31' });
const monthEnd = await page.evaluate(() => document.getElementById('dateNote').textContent);
check('a month-end first instalment carries the rolling caveat', /roll/.test(monthEnd), monthEnd);

await browser.close();
server.close();
console.log(fails === 0 ? 'rd-page: all checks passed' : `rd-page: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
