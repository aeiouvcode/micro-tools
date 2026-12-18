// The passbook page, driven as a reader drives it.
//
// Run:  node tests/epf-page.mjs
// Needs puppeteer-core and a Chrome binary.
//
// Assertions are on rendered text and on the clipboard, not on source: this lane has shipped a page whose source looked
// right and whose rendered sentence was false, and the paste is the thing that travels.
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
// Served over localhost rather than opened from the filesystem, because the clipboard is the thing being checked and
// a file:// origin cannot be granted clipboard permission: the first version of this suite reported "refused" and was
// measuring the harness, not the page.
const PORT = 8793;
const PAGE = `http://localhost:${PORT}/epf-interest-check.html`;
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));

let checks = 0;
const failures = [];
function ok(condition, label) {
  checks += 1;
  if (!condition) failures.push(label);
}
function equal(actual, expected, label) {
  ok(String(actual) === String(expected), `${label}: expected ${expected}, got ${actual}`);
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  await browser.defaultBrowserContext().overridePermissions(`http://localhost:${PORT}`, ['clipboard-read', 'clipboard-write']);
  const page = await browser.newPage();
  await page.setViewport({ width: 393, height: 900 });
  await page.goto(PAGE, { waitUntil: 'load' });

  const text = await page.evaluate(() => document.body.innerText);
  ok(text.includes('not affiliated with the EPFO'), 'the independence line is on the page');
  ok(!/EPFO/i.test(await page.title()), `the title does not carry the office's name: ${await page.title()}`);
  ok((await page.title()).toLowerCase().includes('epf'), 'the title carries the scheme name people search');
  ok(text.includes('para 60'), 'the page names the paragraph its method comes from');
  ok(text.includes('INV-11/2/2021-INV/E-41960/2519'), 'the page names the letter the rate comes from');
  ok(text.includes('indiankanoon.org'), 'the page says where the paragraph was read');

  // The example state.
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹18,769.00', 'the worked example figure at load');
  ok((await page.$eval('#framing', (el) => el.textContent)).includes('worked example'), 'the framing says the figures are the example');
  equal(await page.$$eval('#contribs input', (els) => els.length), 12, 'twelve months of contributions');
  equal(await page.$$eval('#balances .line', (els) => els.length), 12, 'twelve derived balances');
  // The page builds no letter until there is a difference to query. A passbook that agrees, and a page with nothing
  // typed in it, have nothing to send, so the block says so in one line and the copy control is disabled. The
  // payload's own voice is asserted below, in the state where a payload exists.
  equal(await page.$eval('#statement', (el) => el.value), '', 'no statement before the credited figure is typed');
  equal(await page.$eval('#copy', (el) => el.disabled), true, 'nothing to copy while the check has not run');
  ok((await page.$eval('#nothingToSend', (el) => el.textContent)).includes('Nothing to check yet'), 'the block says why there is no statement yet');

  async function set(id, value) {
    await page.$eval('#' + id, (el, v) => {
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
  }
  const which = () => page.$eval('#verdictWhich', (el) => el.textContent.trim());
  const statement = () => page.$eval('#statement', (el) => el.value);

  // The credited figure matching to the rupee.
  await set('credited', '18769');
  ok((await which()).includes('is right'), `a correct passbook reads as right: ${await which()}`);
  equal(await page.$eval('#sendBlock', (el) => el.hidden), true, 'a passbook that agrees has nothing to send');
  equal(await page.$eval('#sendHeading', (el) => el.textContent.trim()), 'There is nothing to send', 'the heading states the consequence');
  equal(await page.$eval('#nothingToSend', (el) => el.hidden), true, 'and nothing restates the verdict the bar already gives');

  // Rounding: inside the band reads as a match named as rounding, outside it does not.
  await set('credited', '18775.5');
  ok((await which()).includes('within rounding'), `650 paise away reads as rounding: ${await which()}`);
  await set('credited', '18775.51');
  ok(!(await which()).includes('within rounding'), '651 paise away is not rounding');

  // The closing-balance convention: explained, not accused.
  await set('credited', '19181');
  ok((await which()).includes('closing balance') && !(await which()).toLowerCase().includes('shortfall'), `the convention figure is explained: ${await which()}`);

  // A shortfall neither explains: named as something to check, not as a verdict against the passbook.
  await set('credited', '18000');
  ok((await which()).includes('Check the months'), `an unexplained shortfall asks for a check: ${await which()}`);

  // The wrong-document case: a withdrawal larger than the balance behind it names its row and stops.
  await set('credited', '');
  await set('withdrawal', '900000');
  await set('withdrawalMonth', '3');
  const fault = await page.$eval('#faultLine', (el) => ({ hidden: el.hidden, text: el.textContent }));
  ok(!fault.hidden && fault.text.includes('Row 3'), `the wrong-document case names its row: ${JSON.stringify(fault)}`);
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '-', 'no verdict figure beside a fault');
  equal(await page.$eval('#copy', (el) => el.disabled), true, 'nothing to copy on a fault');
  ok(!(await statement()).includes('Interest'), 'no statement is built on a fault');

  // Back to a real passbook: the statement carries the rate's source only when that is the rate used.
  await set('withdrawal', '');
  await set('withdrawalMonth', '0');
  await set('credited', '18000'); // a difference, so a letter exists to read
  ok((await statement()).includes('INV-11/2/2021'), 'the payload names the letter when the declared rate is used');
  // The payload's own voice, in the only state where a payload exists. These three checks lived in example-voice.mjs
  // until the page stopped shipping a payload at load; they moved here rather than being dropped.
  ok((await statement()).includes('Independent check, not affiliated with the EPFO'), 'the payload carries the independence line');
  ok(/^I have checked /.test(await statement()), 'the payload opens as a message the reader sends');
  ok(!/\b(you|your|yours)\b/i.test(await statement()), 'the payload does not address the reader it came from');
  await set('rate', '8');
  ok(!(await statement()).includes('INV-11/2/2021'), 'the payload does not name the letter for a rate the reader typed');
  await set('rate', '8.25');

  // The clipboard is the payload, and the payload says whose figures they are once they are the reader's.
  // A real click, not a synthetic one: a dispatched click is not a user gesture, so the clipboard write is refused and
  // the page correctly falls back to selecting the text. The first version of this check clicked from inside
  // page.evaluate and read an empty clipboard, which was the harness being wrong about the page.
  await page.click('#copy');
  await new Promise((r) => setTimeout(r, 300));
  const clip = await page.evaluate(async () => {
    try { return { read: 'ok', text: await navigator.clipboard.readText() }; } catch (e) { return { read: 'refused: ' + e.name }; }
  });
  if (clip.read === 'ok') {
    ok(clip.text.includes('my provident fund passbook'), 'the reader\u2019s own payload speaks in the first person');
    ok(!clip.text.includes('worked example'), 'the reader\u2019s own payload is not labelled an example');
  } else {
    ok(false, `the clipboard could not be read back: ${clip.read}`);
  }

  // Clear returns to the example, and the example is the page's, not the reader's.
  await page.click('#clearSaved');
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹18,769.00', 'clear returns to the worked example');
  ok((await page.$eval('#framing', (el) => el.textContent)).includes('worked example'), 'and says so again');

  await page.close();
} finally {
  await browser.close();
  server.kill();
}

if (failures.length) {
  console.error(`epf-page: ${failures.length} of ${checks} checks failed`);
  for (const f of failures) console.error('  - ' + f);
  process.exit(1);
}
console.log(`epf-page: ${checks} checks passed`);
