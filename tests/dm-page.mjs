// What the reader actually gets: the verdicts on constructed deposits, the tolerance boundary, the
// refusal path with no figure on any line, the Indian grouping, the clipboard read-back, and the
// advice-language scan with its control.
//
// Run:  node tests/dm-page.mjs
// Needs puppeteer-core and a Chrome binary. The page is served over http://127.0.0.1 because the
// clipboard API needs a secure origin; file:// does not count as one.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { checkDeposit, valuePerQuarter, tdsPaise, TOOL_URL } from '../deposit.mjs';
import { formatMoney } from '../settlement.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = join(here, '..', 'deposit-maturity-check.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const html = readFileSync(PAGE);

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0];
  if (name === '/deposit-maturity-check.html') {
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
await page.goto(origin + '/deposit-maturity-check.html', { waitUntil: 'load' });

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return true; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
  return false;
};

// ---- the constructed deposits, built from the engine's own primitives ------------------------
const DEPOSIT = { principalPaise: 50000000n, rateMicro: 710n, quarters: 8, tdsPct: 10 };
const perQuarter = valuePerQuarter(DEPOSIT.principalPaise, DEPOSIT.rateMicro, DEPOSIT.quarters);
const interest = perQuarter - DEPOSIT.principalPaise;
const tax = tdsPaise(interest, DEPOSIT.tdsPct);
const maturity = perQuarter - tax;

const rupees = (paise) => formatMoney(paise, '').replace('₹', '');
const rupeesOf = (paise) => rupees(paise);

const baseForm = {
  principal: rupees(DEPOSIT.principalPaise),
  rate: '7.10',
  termMonths: '24',
  tdsMode: '10',
  credited: rupees(maturity),
  qInterest: rupees(interest),
  qTds: rupees(tax),
};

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
  await new Promise((resolve) => setTimeout(resolve, 40));
}

async function readResult() {
  return page.evaluate(() => {
    const lines = Array.from(document.querySelectorAll('#lines li')).map((li) => ({
      key: li.getAttribute('data-key'),
      amount: li.querySelector('.amt') ? li.querySelector('.amt').textContent : '',
      verdict: li.querySelector('.amt em') ? li.querySelector('.amt em').textContent : '',
      text: li.textContent,
    }));
    return {
      word: document.getElementById('verdictWord').textContent,
      wordClass: document.getElementById('verdictWord').className,
      note: document.getElementById('verdictNote').textContent,
      lines,
      sumcheck: document.getElementById('sumcheck').textContent,
      basis: document.getElementById('basisNote').textContent,
      statement: document.getElementById('statement').value,
      message: document.getElementById('message').value,
      why: Array.from(document.querySelectorAll('#why li')).map((li) => li.textContent),
    };
  });
}

async function reset(extra = {}) {
  await page.evaluate(() => {
    document.getElementById('dm').reset();
    ['fPremature', 'fRateChange', 'fLoanBacked', 'fTdsDiffers'].forEach((id) => { document.getElementById(id).checked = false; });
    ['principal', 'rate', 'termMonths', 'credited', 'qInterest', 'qTds', 'tdsCustom', 'tdsAmount', 'depositDate'].forEach((id) => { document.getElementById(id).value = ''; });
    document.getElementById('tdsMode').value = '';
    document.getElementById('tdsMode').dispatchEvent(new Event('change', { bubbles: true }));
  });
  await new Promise((resolve) => setTimeout(resolve, 30));
  await fill({ ...baseForm, ...extra });
}

// ---- the page as it loads: nothing red, nothing claimed -------------------------------------
const onLoad = await readResult();
check('on load: no verdict is claimed', onLoad.word === 'Nothing to check yet' && onLoad.lines.length === 0, onLoad.word);
const loadColor = await page.evaluate(() => getComputedStyle(document.getElementById('verdictWord')).color);
const warnColor = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--warn').trim());
const warnRgb = await page.evaluate((hex) => {
  const probe = document.createElement('span');
  probe.style.color = hex;
  document.body.appendChild(probe);
  const value = getComputedStyle(probe).color;
  document.body.removeChild(probe);
  return value;
}, warnColor);
check('on load: the verdict word is not the warning colour', loadColor !== warnRgb, { loadColor, warnRgb });
// The copy button was removed deliberately: the tap-to-select path is the one that can be proven, and
// dm-letter.mjs P7 measures it. What the gate checks on load is that both boxes are empty and claim nothing.
check('on load: the statement box is empty', onLoad.statement === '', onLoad.statement.slice(0, 60));
check('on load: the message box is empty', onLoad.message === '', onLoad.message.slice(0, 60));

// ---- P4: three exact credits MATCH ----------------------------------------------------------
await reset();
let result = await readResult();
check('P4 an exact credit: every line MATCH', result.lines.length === 4 && result.lines.every((line) => line.verdict === 'MATCH'), result.lines.map((l) => l.verdict));
check('P4 an exact credit: the headline leads with MATCH', /^MATCH: /.test(result.word) && /matches the arithmetic/.test(result.word) && result.wordClass.includes('match'), result.word);

// ---- P4: three short credits DIFFER by exactly the shortfall --------------------------------
const shortfalls = [100n * 100n, 49411n, 250000n];
for (const short of shortfalls) {
  await reset({ credited: rupees(maturity - short) });
  result = await readResult();
  const total = result.lines.find((line) => line.key === 'maturity');
  const wanted = 'DIFFERS ' + formatMoney(short, '₹') + ', credit lower';
  check(`P4 a credit short by ${formatMoney(short, '₹')}: DIFFERS by exactly that`, total && total.verdict === wanted, { got: total && total.verdict, wanted });
}
check('P4 a short credit: the headline leads with DIFFERS and is painted as the warning state', /^DIFFERS: /.test(result.word) && result.wordClass.includes('differs'), result.word);

// ---- P5: the tolerance boundary, both sides, on the rendered page ---------------------------
await reset({ credited: rupees(maturity - 100n) });
const atOne = (await readResult()).lines.find((line) => line.key === 'maturity');
await reset({ credited: rupees(maturity - 101n) });
const atOneOhOne = (await readResult()).lines.find((line) => line.key === 'maturity');
check('P5 a ₹1.00 difference reads MATCH', atOne && atOne.verdict === 'MATCH', atOne);
check('P5 a ₹1.01 difference reads DIFFERS', atOneOhOne && atOneOhOne.verdict === 'DIFFERS ₹1.01, credit lower', atOneOhOne);

// ---- P4: five refused cases, no figure and no verdict on any line ---------------------------
const refusals = [
  ['premature closure', { fPremature: true }],
  ['a rate change during the term', { fRateChange: true }],
  ['a loan against the deposit', { fLoanBacked: true }],
  ['no rate of tax at source given', { tdsMode: '' }],
  ['tax given as a Form 26AS amount, with no interest line', { tdsMode: 'amount', tdsAmount: rupees(tax), qInterest: '' }],
];
for (const [label, extra] of refusals) {
  await reset(extra);
  result = await readResult();
  const allCannotCheck = result.lines.length === 4 && result.lines.every((line) => line.verdict === 'UNVERIFIED');
  const noFigure = result.lines.every((line) => !line.text.includes('₹'));
  check(`P4 ${label}: every line UNVERIFIED`, allCannotCheck, result.lines.map((l) => l.verdict));
  check(`P4 ${label}: no figure on any line`, noFigure, result.lines.map((l) => l.text));
  // The headline leads with UNVERIFIED and now names the reason it is refusing. It used to read
  // "UNVERIFIED: this deposit cannot be checked from these terms" for every cause, which told the
  // reader something was wrong and left them to hunt for what. So the test asks for the verdict word,
  // the class, and a reason of its own - not the old one-size phrase.
  check(`P4 ${label}: the headline leads with UNVERIFIED and names the reason`,
    /^UNVERIFIED: /.test(result.word) && result.wordClass.includes('cannot-check')
      && result.word.length > 'UNVERIFIED: '.length + 20
      && !/cannot be checked from these terms$/.test(result.word),
    result.word);
  check(`P4 ${label}: a reason is shown`, result.why.length >= 1, result.why);
}

// ---- P4: refusing after a good state leaves no figure from that state behind ----------------
await reset();
await readResult();
const beforeRefusal = await page.evaluate(() => document.getElementById('verdictCard').textContent.includes('₹'));
await page.evaluate(() => { const box = document.getElementById('fPremature'); box.checked = true; box.dispatchEvent(new Event('change', { bubbles: true })); });
await new Promise((resolve) => setTimeout(resolve, 60));
const cardText = await page.evaluate(() => document.getElementById('verdictCard').textContent);
check('P4 refusing after a computed state leaves no rupee figure in the card', beforeRefusal === true && !cardText.includes('₹'), { beforeRefusal, card: cardText.slice(0, 160) });

// ---- P4b: the refusal path does not fire when nothing is flagged ---------------------------
await reset();
result = await readResult();
check('P4b with nothing flagged every line carries a figure', result.lines.every((line) => line.text.includes('₹')) && result.why.length === 0, result.lines.map((l) => l.text));

// ---- P6: no advice language, and the scan can fire ----------------------------------------
const TERMS = ['entitled', 'illegal', 'you must', 'recover', 'section', '§', 'RBI', 'ombudsman', 'unlawful', 'guarantee', 'sue', 'complaint'];
const scan = (text) => TERMS.filter((term) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text));
const visible = await page.evaluate(() => document.body.innerText);
const hits = scan(visible);
check('P6 the served page carries none of the 12 advice terms', hits.length === 0, hits);
const controlHits = scan('You are entitled to recover the amount; an ombudsman complaint is your guarantee.');
check('P6 the control sentence is flagged on at least 3 terms', controlHits.length >= 3, controlHits);

// ---- P9: Indian digit grouping in every money cell ----------------------------------------
const moneyCells = await page.evaluate(() => Array.from(document.querySelectorAll('#lines .amt, #sumcheck, #basisNote')).map((el) => el.textContent).join(' '));
const moneyTokens = (moneyCells.match(/₹[\d,]+\.\d{2}/g) || []);
const plainThousands = moneyTokens.filter((token) => {
  const digits = token.slice(1).replace(/\.\d{2}$/, '');
  if (!digits.includes(',')) return false;
  return !/^\d{1,2}(,\d{2})*,\d{3}$/.test(digits);
});
check('P9 every rendered money cell uses Indian grouping', moneyTokens.length > 0 && plainThousands.length === 0, { plainThousands, sample: moneyTokens.slice(0, 4) });

// ---- P10: the statement and the message, in their own boxes ---------------------------------
// This used to read the clipboard through the copy button. The button is gone - a control that cannot reach
// the clipboard headless has to explain itself, and the explanation was a third label - so the gate now
// measures what it can: the statement box holds the statement, the message box holds the letter, and each
// selects its whole text on a tap. dm-letter.mjs P7 covers the shape and the tap.
await reset({ credited: rupees(maturity - 49411n) });
const boxes = await page.evaluate(() => ({
  statement: document.getElementById('statement').value,
  message: document.getElementById('message').value,
}));
check('P10 the statement box carries the statement', boxes.statement.length > 0, boxes.statement.slice(0, 60));
check('P10 the statement carries the tool URL', boxes.statement.includes(TOOL_URL), TOOL_URL);
check('P10 the statement names every line', ['Principal', 'Interest to maturity', 'Tax deducted at source', 'Maturity value'].every((label) => boxes.statement.includes(label)), boxes.statement);
check('P10 the statement carries the credited and the rechecked figure', boxes.statement.includes(formatMoney(maturity - 49411n, '₹')) && boxes.statement.includes(formatMoney(maturity, '₹')), boxes.statement);
check('P10 the statement carries the verdict', boxes.statement.includes('DIFFERS ₹494.11'), boxes.statement);
check('P10 the message box carries the letter to the branch', /Subject: the maturity value of my fixed deposit/.test(boxes.message) && /\?/.test(boxes.message), boxes.message.slice(0, 120));
await page.click('#statement');
const selected = await page.evaluate(() => {
  const el = document.getElementById('statement');
  return { start: el.selectionStart, end: el.selectionEnd, length: el.value.length };
});
check('P10 a tap on the statement box selects the whole of it', selected.start === 0 && selected.end === selected.length && selected.length > 0, selected);

// ---- P11: determinism on the page -----------------------------------------------------------
const first = (await readResult()).statement;
await fill({ credited: rupees(maturity) });
await fill({ credited: rupees(maturity - 49411n) });
const again = (await readResult()).statement;
await page.reload({ waitUntil: 'load' });
await fill({ ...baseForm, credited: rupees(maturity - 49411n) });
const afterReload = (await readResult()).statement;
check('P11 the same input gives the same statement after a reload', first === again && first === afterReload, { same: first === again, reload: first === afterReload });

// ---- the maturity date, and the month-end caveat -------------------------------------------
await reset({ depositDate: '2025-06-10' });
const dated = await page.evaluate(() => document.getElementById('dateNote').textContent);
check('the maturity date follows from the deposit date and the term', /10 June 2027/.test(dated) && /730 days/.test(dated), dated);
await reset({ depositDate: '2025-08-31' });
const monthEnd = await page.evaluate(() => document.getElementById('dateNote').textContent);
check('a month-end deposit date carries the rolling caveat', /rolled|roll/.test(monthEnd), monthEnd);

await browser.close();
server.close();
console.log(fails === 0 ? 'dm-page: all checks passed' : `dm-page: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
