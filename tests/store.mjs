// The figures a reader types have to survive a reload and a back-navigation, and must not outlive the tab.
//
// The 390 real-touch loop found the failure this suite exists for: type a bill, read the verdict, scroll to the
// letter, copy it, reload - and the bill was gone, the page back on its worked example, with a verdict about figures
// the reader never typed. sessionStorage fixes exactly that and nothing more: the tab keeps it, closing the tab
// clears it. localStorage would put a bill with a name on it at rest on a shared phone, and an unencrypted bill there
// is neither local-first nor encrypted.
//
// Run:  node tests/store.mjs
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' };

const server = createServer((request, response) => {
  const path = join(ROOT, decodeURIComponent(request.url.split('?')[0]));
  if (!existsSync(path)) { response.writeHead(404); response.end('not here'); return; }
  response.writeHead(200, { 'content-type': TYPES[path.slice(path.lastIndexOf('.'))] || 'application/octet-stream' });
  response.end(readFileSync(path));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

const open = async (file) => {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(origin + '/' + file, { waitUntil: 'load', timeout: 60000 });
  await page.evaluate(() => { try { sessionStorage.clear(); localStorage.clear(); } catch (error) {} });
  await page.reload({ waitUntil: 'load', timeout: 60000 });
  return page;
};

const hospitalRead = (page) => page.evaluate(() => ({
  rows: [...document.querySelectorAll('#lines .line')].map((row) => [...row.querySelectorAll('input[type=text]')].map((input) => input.value)),
  printed: document.getElementById('printed').value,
  word: document.getElementById('verdictWord').textContent.trim(),
  headline: document.getElementById('verdictLine').textContent.trim(),
  letter: document.getElementById('message').value,
  framing: document.getElementById('framing').textContent.trim(),
  exampleNoteHidden: document.getElementById('exampleNote').hidden,
  storeNote: document.getElementById('storeNote').textContent.trim(),
  sessionKeys: Object.keys(sessionStorage),
  localKeys: Object.keys(localStorage),
}));

const salaryRead = (page) => page.evaluate(() => ({
  form: ['regime', 'annualGross', 'ptAnnual', 'pfWages', 'pfPrinted', 'tdsAnnual'].map((id) => document.getElementById(id).value),
  eyebrow: document.getElementById('verdictLabel').textContent.trim(),
  headline: document.getElementById('verdictFigure').textContent.trim(),
  letter: document.getElementById('message').value,
  framing: document.getElementById('framing').textContent.trim(),
  exampleNoteHidden: document.getElementById('exampleNote').hidden,
  storeNote: document.getElementById('storeNote').textContent.trim(),
  sessionKeys: Object.keys(sessionStorage),
  localKeys: Object.keys(localStorage),
}));

const typeHospital = (page) => page.evaluate(() => {
  const set = (id, value) => { const el = document.getElementById(id); el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); };
  set('desc-0', 'Consultation');
  set('qty-0', '2');
  set('rate-0', '1200');
  set('printed', '2,500');
});

const typeSalary = (page) => page.evaluate(() => {
  const set = (id, value) => { const el = document.getElementById(id); el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); };
  set('annualGross', '2400000');
  set('pfWages', '1200000');
  set('pfPrinted', '144000');
  set('tdsAnnual', '260000');
});

// ---------------------------------------------------------------- hospital
{
  const page = await open('hospital-bill-check.html');
  const seeded = await hospitalRead(page);
  check('hospital: a fresh tab opens on the worked example', seeded.rows[0][0] === 'Room, private' && seeded.printed === '13,500', seeded.rows[0]);
  check('hospital: the note says the figures stay in this tab until it closes or is cleared', /stay in this tab until it closes or you clear them/i.test(seeded.storeNote) && /never sent anywhere/i.test(seeded.storeNote), seeded.storeNote);
  check('hospital: the note does not claim the browser keeps them', !/kept in this browser|stored in your browser/i.test(seeded.storeNote), seeded.storeNote);

  await typeHospital(page);
  const typed = await hospitalRead(page);
  check('hospital: typing stores the figures in the tab', typed.sessionKeys.length === 1, typed.sessionKeys);
  check('hospital: nothing goes to localStorage', typed.localKeys.length === 0, typed.localKeys);
  check('hospital: the worked-example note goes away once the figures are the reader\'s', typed.exampleNoteHidden === true, typed.exampleNoteHidden);
  check('hospital: the framing line stops calling them the example', !/worked example/.test(typed.framing), typed.framing);

  await page.reload({ waitUntil: 'load' });
  const reloaded = await hospitalRead(page);
  check('hospital: a reload keeps the reader\'s figures', JSON.stringify(reloaded.rows) === JSON.stringify(typed.rows) && reloaded.printed === typed.printed, { before: typed.rows, after: reloaded.rows, printed: reloaded.printed });
  check('hospital: a reload keeps the verdict', reloaded.word === typed.word && reloaded.headline === typed.headline, { before: typed.headline, after: reloaded.headline });
  check('hospital: a reload keeps the letter word for word', reloaded.letter === typed.letter, { before: typed.letter.length, after: reloaded.letter.length });

  await page.goto(origin + '/index.html', { waitUntil: 'load' });
  await page.goBack({ waitUntil: 'load' });
  const back = await hospitalRead(page);
  check('hospital: the back button keeps the reader\'s figures too', JSON.stringify(back.rows) === JSON.stringify(typed.rows) && back.letter === typed.letter, { rows: back.rows, letterLength: back.letter.length });

  await page.click('#clearSaved');
  const cleared = await hospitalRead(page);
  check('hospital: clear removes the store', cleared.sessionKeys.length === 0, cleared.sessionKeys);
  check('hospital: clear puts the worked example back', cleared.rows[0][0] === 'Room, private' && cleared.printed === '13,500', { rows: cleared.rows, printed: cleared.printed });
  check('hospital: clear puts the example wording back on the framing line', /worked example/.test(cleared.framing) && cleared.exampleNoteHidden === false, cleared.framing);
  await page.close();

  // A second tab in the same browser has its own sessionStorage, which is what "until it closes" means.
  const first = await open('hospital-bill-check.html');
  await typeHospital(first);
  const second = await open('hospital-bill-check.html');
  const secondRead = await hospitalRead(second);
  check('hospital: a second tab does not inherit the first tab\'s figures', secondRead.rows[0][0] === 'Room, private', secondRead.rows[0]);
  await first.close();
  await second.close();
}

// ---------------------------------------------------------------- salary
{
  const page = await open('salary-slip-check.html');
  const seeded = await salaryRead(page);
  check('salary: a fresh tab opens on the worked example', seeded.form[1] === '1800000' && seeded.form[5] === '90000', seeded.form);
  check('salary: the note says the figures stay in this tab until it closes or is cleared', /stay in this tab until it closes or you clear them/i.test(seeded.storeNote) && /never sent anywhere/i.test(seeded.storeNote), seeded.storeNote);

  await typeSalary(page);
  const typed = await salaryRead(page);
  check('salary: typing stores the figures in the tab', typed.sessionKeys.length === 1, typed.sessionKeys);
  check('salary: nothing goes to localStorage', typed.localKeys.length === 0, typed.localKeys);
  check('salary: the worked-example note goes away', typed.exampleNoteHidden === true, typed.exampleNoteHidden);

  await page.reload({ waitUntil: 'load' });
  const reloaded = await salaryRead(page);
  check('salary: a reload keeps the reader\'s figures', JSON.stringify(reloaded.form) === JSON.stringify(typed.form), { before: typed.form, after: reloaded.form });
  check('salary: a reload keeps the verdict', reloaded.headline === typed.headline && reloaded.eyebrow === typed.eyebrow, { before: typed.headline, after: reloaded.headline });
  check('salary: a reload keeps the letter word for word', reloaded.letter === typed.letter, { before: typed.letter.length, after: reloaded.letter.length });

  await page.click('#clearSaved');
  const cleared = await salaryRead(page);
  check('salary: clear removes the store', cleared.sessionKeys.length === 0, cleared.sessionKeys);
  check('salary: clear puts the worked example back', cleared.form[1] === '1800000' && cleared.form[5] === '90000', cleared.form);
  await page.close();
}

await browser.close();
server.close();
if (fails) { console.log(`store: ${fails} check(s) failed`); process.exit(1); }
console.log('store: the tab keeps the figures across a reload and a back-navigation, and the clear control removes them');
