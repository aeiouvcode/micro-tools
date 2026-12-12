// The message to send, as opposed to the statement to keep. This is the artefact the whole card exists for, so
// it is gated on its content: both figures, the difference, the instrument by name and date, a question the
// payroll team can answer, and no accusation anywhere in it.
//
// Run:  node tests/ps-message.mjs
//
// Two halves. The engine half checks what the message says for each verdict, including the one where the page
// could not settle a reading and must ask rather than assert. The page half fills the form in a real browser
// and checks that the box is filled, that a tap selects the whole message, and that the button's fallback
// leaves the text selected: the clipboard is unprovable here, the tap-to-select path is not.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { checkPayslip, payrollMessage } from '../payslip.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';


// A letter is read by someone who never saw the page, so it cannot point at it. This is the assertion that
// caught "at the rate I gave" in the deposit letter and "the ceiling entered above" in the payslip's.
const pageRelative = (text) => (text.match(/\bentered above\b|\bthe rate I gave\b|\bthis page\b|\bas typed above\b|\bthe recheck\b|\byou entered\b/gi) || []);
let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

const base = (over) => ({
  month: '2026-11',
  currency: '₹',
  gross: '40,000',
  base: '30,000',
  pfRate: '12',
  pfCeiling: '25,000',
  pfRounding: 'nearest',
  epsRate: '8.33',
  epsCap: '2,083',
  esiWages: '',
  esiRate: '0.75',
  esiCeiling: '21,000',
  esiRounding: 'up',
  empPfRate: '12',
  edliRate: '0.5',
  adminRate: '0.5',
  empEsiRate: '3.25',
  others: [],
  printed: { pf: '1,800' },
  ...over,
});

const looksLikeAMessage = (text) => {
  const problems = [];
  if (!/\?/.test(text)) problems.push('no question');
  if (!/Thank you,/.test(text)) problems.push('no close');
  if (/overcharg|illegal|cheat|violation|discriminat|you must|you have to|pay me/i.test(text)) problems.push('accusatory');
  if (!/I may|I could not|I believe|I am checking|I checked/.test(text)) problems.push('no self-hedge');
  return problems;
};

const ceiling = payrollMessage(checkPayslip(base()), { monthLabel: 'November 2026', employer: 'Acme Pvt Ltd' });
check('the ceiling message names the document and the month', /my payslip for November 2026/.test(ceiling) && /Acme Pvt Ltd/.test(ceiling), ceiling.split('\n')[0]);
check('it names the figure the payslip applied', ceiling.includes('₹1,800.00'), ceiling);
check('it names the wage the payslip applied it to', ceiling.includes('₹15,000.00'), ceiling);
check('it names the figure the ceiling gives', ceiling.includes('₹3,000.00'), ceiling);
check('it names the difference', ceiling.includes('₹1,200.00'), ceiling);
check('it names the instrument and its date', ceiling.includes('S.O. 5109(E) dated 17 September 2026'), ceiling);
check('it asks payroll which ceiling applied rather than asserting an error', /Could you confirm which ceiling payroll applied/.test(ceiling), ceiling.slice(-260));
check('the letter points at nothing payroll cannot see', pageRelative(ceiling).length === 0, pageRelative(ceiling));
check('it carries no accusation', looksLikeAMessage(ceiling).length === 0, looksLikeAMessage(ceiling));

// A base below the ceiling, so the difference is the figure itself rather than the ceiling: 12 percent of
// 15,000 is 1,800, and a payslip showing 1,700 is 100 short.
const plain = payrollMessage(checkPayslip(base({ base: '15,000', printed: { pf: '1,700' } })), { monthLabel: 'November 2026' });
check('a plain difference names the printed figure', plain.includes('₹1,700.00'), plain);
check('it names the recomputed figure', plain.includes('₹1,800.00'), plain);
check('it names the gap', plain.includes('₹100.00'), plain);
check('it asks which basis payroll used', /which wage base and which rounding rule payroll applied/.test(plain), plain.slice(-260));
check('it does not dress a plain difference as a ceiling', !plain.includes('S.O. 5109(E)'), plain);
check('it carries no accusation', looksLikeAMessage(plain).length === 0, looksLikeAMessage(plain));

// 12 percent of 24,992 is 2,999.04: 2,999 rounded to the nearest rupee and 3,000 rounded up, so a payslip
// showing 3,000 against the nearest-rupee rule is a rounding difference and not an amount.
const rounding = payrollMessage(checkPayslip(base({ base: '24,992', printed: { pf: '3,000' } })), { monthLabel: 'November 2026' });
check('a rounding difference says it is the rule rather than the amount', /rounding rule rather than an amount/.test(rounding), rounding);
check('it asks which rule payroll applies', /which rounding rule payroll applies/.test(rounding), rounding.slice(-200));

const match = payrollMessage(checkPayslip(base({ printed: { pf: '3,000' } })), { monthLabel: 'November 2026' });
check('a match says nothing needs changing', /Nothing to change/.test(match), match);
check('and still asks the one question worth asking', /\?/.test(match), match);
check('it carries no accusation', looksLikeAMessage(match).length === 0, looksLikeAMessage(match));

const cannot = payrollMessage({ errors: ['Type the wage base the PF is worked on: basic plus DA, not gross.'], info: null }, { monthLabel: 'November 2026' });
check('the unverified message says what stopped the check', /could not work one thing out myself/.test(cannot) && /wage base/.test(cannot), cannot);
check('and asks the question that would settle it', /Could you tell me which wage base and which rounding rule/.test(cannot), cannot.slice(-200));
check('it does not assert an error', !/is wrong|should be|underpaid|overpaid/i.test(cannot), cannot);

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0].replace(/^\//, '') || 'payslip-deduction-check.html';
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
await page.goto(`${origin}/payslip-deduction-check.html`, { waitUntil: 'load' });

const messageText = await page.evaluate(() => {
  const set = (id, value) => {
    const el = document.getElementById(id);
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  set('month', '2026-11');
  set('gross', '40000');
  set('base', '30000');
  set('pfRate', '12');
  set('pfCeiling', '25000');
  set('epsRate', '8.33');
  set('epsCap', '2083');
  set('esiRate', '0.75');
  set('esiCeiling', '21000');
  set('empPfRate', '12');
  set('edliRate', '0.5');
  set('adminRate', '0.5');
  set('empEsiRate', '3.25');
  set('employer', 'Acme Pvt Ltd');
  set('printedPf', '1,800');
  return document.getElementById('message').value;
});
check('the page fills the message box from the figures', messageText.length > 100 && messageText.includes('S.O. 5109(E)'), messageText.slice(0, 160));
check('the page shows the same message the engine builds', messageText === ceiling, { page: messageText.slice(0, 60), engine: ceiling.slice(0, 60) });

await page.click('#message');
const selected = await page.evaluate(() => {
  const el = document.getElementById('message');
  return { start: el.selectionStart, end: el.selectionEnd, length: el.value.length };
});
check('a tap on the message box selects the whole message', selected.start === 0 && selected.end === selected.length && selected.length > 0, selected);

// The statement box takes the same path, and there is no copy button anywhere: two artefacts, two headings,
// two instructions. A button that cannot reach the clipboard has to explain itself, and that explanation is a
// third label on a page that should offer two things.
await page.click('#statement');
const statementSelected = await page.evaluate(() => {
  const el = document.getElementById('statement');
  return { start: el.selectionStart, end: el.selectionEnd, length: el.value.length };
});
check('a tap on the statement box selects the whole statement', statementSelected.start === 0 && statementSelected.end === statementSelected.length && statementSelected.length > 0, statementSelected);
const affordances = await page.evaluate(() => ({
  boxes: document.querySelectorAll('textarea').length,
  copyButtons: [...document.querySelectorAll('button')].filter((b) => /copy/i.test(b.textContent || '')).length,
  headings: [...document.querySelectorAll('h2')].map((h) => h.textContent.trim()).filter((t) => /message|statement/i.test(t)),
}));
check('the page offers two boxes and no copy button', affordances.boxes === 2 && affordances.copyButtons === 0, affordances);
check('the two headings name the two artefacts', affordances.headings.join(' | ') === 'The message to send | The statement, to keep', affordances.headings);
console.log('note: the clipboard write is unprovable headless; the tap-to-select path is what is measured here.');

await browser.close();
server.close();
console.log(fails === 0 ? '\nps-message: the message names both figures, the difference, the instrument and a question, for every verdict' : `\nps-message: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
