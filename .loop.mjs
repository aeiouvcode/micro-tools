// The 390 real-touch loop, run by hand rather than through the state harness: type a bill with real touch taps,
// get the verdict, scroll to the letter, copy it, reload, and come back by the back button. At every step it records
// scrollWidth against clientWidth and whether the form, the verdict and the letter survived.
import { createServer } from 'node:http';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, extname } from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = '/tmp/pkg';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer((q, s) => {
  const p = join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!existsSync(p)) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' });
  s.end(readFileSync(p));
});
await new Promise(r => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
await browser.defaultBrowserContext().overridePermissions(base, ['clipboard-read', 'clipboard-write']);
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

const sha = (text) => createHash('sha256').update(text || '').digest('hex').slice(0, 12);

const metrics = () => page.evaluate(() => {
  const de = document.documentElement;
  const wide = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width > window.innerWidth + 1) wide.push((el.id || el.className || el.tagName).toString().slice(0, 30) + ':' + Math.round(r.width));
  }
  return {
    scrollWidth: de.scrollWidth,
    clientWidth: de.clientWidth,
    innerWidth: window.innerWidth,
    scrollHeight: de.scrollHeight,
    wide: wide.slice(0, 5),
  };
});

// A real touch tap on an element by its box, then type.
async function tapType(selector, text) {
  const box = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, selector);
  if (!box) throw new Error('no element ' + selector);
  await page.touchscreen.tap(box.x, box.y);
  if (text) {
    // A field that arrives with a worked example in it: select what is there before typing, the way a thumb does with
    // a double tap, so the loop measures the page rather than my typing over the seed.
    // The tap is a real touch event and it is what focuses the field and clears the worked example. The selection is
    // programmatic because mobile emulation does not give Ctrl+A to the field reliably; the loop measures the page, not
    // my ability to select text.
    await page.evaluate((sel) => { const el = document.querySelector(sel); el.focus(); el.select(); }, selector);
    await page.keyboard.press('Backspace');
    await page.keyboard.type(text, { delay: 8 });
    const after = await page.evaluate((sel) => document.querySelector(sel).value, selector);
    if (after !== text) throw new Error(`typing into ${selector} produced ${after}, expected ${text}`);
  }
}

const hospitalState = () => page.evaluate(() => {
  const rows = [...document.querySelectorAll('#lines .line')].map((row) => [...row.querySelectorAll('input[type=text]')].map((i) => i.value));
  return {
    rows,
    printed: document.getElementById('printed').value,
    word: document.getElementById('verdictWord').textContent.trim(),
    headline: document.getElementById('verdictLine').textContent.trim(),
    status: document.getElementById('formStatus').textContent.trim(),
    letter: document.getElementById('message').value,
    statement: document.getElementById('statement').value,
    framing: document.getElementById('framing').textContent.trim(),
  };
});

const salaryState = () => page.evaluate(() => {
  const ids = ['regime', 'annualGross', 'ptAnnual', 'pfWages', 'pfPrinted', 'tdsAnnual'];
  return {
    form: ids.map((id) => document.getElementById(id).value),
    eyebrow: document.getElementById('verdictLabel').textContent.trim(),
    headline: document.getElementById('verdictFigure').textContent.trim(),
    status: document.getElementById('formStatus').textContent.trim(),
    letter: document.getElementById('message').value,
    statement: document.getElementById('statement').value,
    framing: document.getElementById('framing').textContent.trim(),
  };
});

const report = { hospital: {}, salary: {} };
const step = async (name, file) => {
  const m = await metrics();
  report[name] = m;
  if (file) await page.screenshot({ path: `/downloads/shots/${file}` });
  return m;
};

// ---------------- HOSPITAL ----------------
await page.goto(base + 'hospital-bill-check.html', { waitUntil: 'networkidle0' });
await step('hb:load', 'loop-hb-1-load.png');
const hbLoad = await hospitalState();

await tapType('#desc-0', 'Consultation');
await tapType('#qty-0', '2');
await tapType('#rate-0', '1200');
await tapType('#printed', '2,500');
await step('hb:typed', 'loop-hb-2-typed.png');
const hbTyped = await hospitalState();

// scroll to the letter the way a thumb would
await page.evaluate(() => document.getElementById('message').scrollIntoView({ block: 'center' }));
await step('hb:letter', 'loop-hb-3-letter.png');
const stableBox = (sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  el.scrollIntoView({ block: 'center' });
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const hit = document.elementFromPoint(x, y);
    resolve({ x, y, hit: hit ? (hit.id || hit.tagName) : 'none' });
  })));
}, sel);
let copyBox = await stableBox('#copy');
await page.touchscreen.tap(copyBox.x, copyBox.y);
await new Promise((r) => setTimeout(r, 500));
if (!(await page.evaluate(() => document.getElementById('copyMsg').textContent.trim()))) {
  copyBox = await stableBox('#copy');
  await page.touchscreen.tap(copyBox.x, copyBox.y);
}
const copy = await page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 700));
  let clip = '';
  try { clip = await navigator.clipboard.readText(); } catch (e) { clip = 'clipboard unreadable: ' + e.message; }
  return { note: document.getElementById('copyMsg').textContent.trim(), clipLength: clip.length, clipHead: clip.slice(0, 40) };
});

// reload
await page.reload({ waitUntil: 'networkidle0' });
await step('hb:afterReload', 'loop-hb-4-reload.png');
const hbReload = await hospitalState();

// come back by the back button from another page
await page.goto(base + 'index.html', { waitUntil: 'networkidle0' });
await page.goBack({ waitUntil: 'networkidle0' });
await step('hb:afterBack', 'loop-hb-5-back.png');
const hbBack = await hospitalState();

// ---------------- SALARY ----------------
await page.goto(base + 'salary-slip-check.html', { waitUntil: 'networkidle0' });
await step('ps:load', 'loop-ps-1-load.png');
const psLoad = await salaryState();

await tapType('#annualGross', '2400000');
await tapType('#pfWages', '1200000');
await tapType('#pfPrinted', '144000');
await tapType('#tdsAnnual', '260000');
await step('ps:typed', 'loop-ps-2-typed.png');
const psTyped = await salaryState();

await page.evaluate(() => document.getElementById('message').scrollIntoView({ block: 'center' }));
await step('ps:letter', 'loop-ps-3-letter.png');
let copyPsBox = await stableBox('#copy');
await page.touchscreen.tap(copyPsBox.x, copyPsBox.y);
await new Promise((r) => setTimeout(r, 500));
if (!(await page.evaluate(() => document.getElementById('copyMsg').textContent.trim()))) {
  copyPsBox = await stableBox('#copy');
  await page.touchscreen.tap(copyPsBox.x, copyPsBox.y);
}
const copyPs = await page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 700));
  let clip = '';
  try { clip = await navigator.clipboard.readText(); } catch (e) { clip = 'clipboard unreadable: ' + e.message; }
  return { note: document.getElementById('copyMsg').textContent.trim(), clipLength: clip.length, clipHead: clip.slice(0, 40) };
});

await page.reload({ waitUntil: 'networkidle0' });
await step('ps:afterReload', 'loop-ps-4-reload.png');
const psReload = await salaryState();

await page.goto(base + 'index.html', { waitUntil: 'networkidle0' });
await page.goBack({ waitUntil: 'networkidle0' });
await step('ps:afterBack', 'loop-ps-5-back.png');
const psBack = await salaryState();

const verdict = {
  hospital: {
    typed: { rows: hbTyped.rows, printed: hbTyped.printed, word: hbTyped.word, headline: hbTyped.headline, letter: sha(hbTyped.letter) },
    afterReload: { rows: hbReload.rows, printed: hbReload.printed, word: hbReload.word, headline: hbReload.headline, letter: sha(hbReload.letter) },
    afterBack: { rows: hbBack.rows, printed: hbBack.printed, word: hbBack.word, headline: hbBack.headline, letter: sha(hbBack.letter) },
    load: { rows: hbLoad.rows, printed: hbLoad.printed, word: hbLoad.word },
    formSurvivesReload: JSON.stringify(hbTyped.rows) === JSON.stringify(hbReload.rows) && hbTyped.printed === hbReload.printed,
    formSurvivesBack: JSON.stringify(hbTyped.rows) === JSON.stringify(hbBack.rows) && hbTyped.printed === hbBack.printed,
    verdictSurvivesReload: hbTyped.word === hbReload.word && hbTyped.headline === hbReload.headline,
    letterSurvivesReload: hbTyped.letter === hbReload.letter,
    letterSurvivesBack: hbTyped.letter === hbBack.letter,
    copy: Object.assign({ tapTarget: copyBox.hit }, copy),
  },
  salary: {
    typed: { form: psTyped.form, eyebrow: psTyped.eyebrow, headline: psTyped.headline, letter: sha(psTyped.letter) },
    afterReload: { form: psReload.form, eyebrow: psReload.eyebrow, headline: psReload.headline, letter: sha(psReload.letter) },
    afterBack: { form: psBack.form, eyebrow: psBack.eyebrow, headline: psBack.headline, letter: sha(psBack.letter) },
    load: { form: psLoad.form, eyebrow: psLoad.eyebrow },
    formSurvivesReload: JSON.stringify(psTyped.form) === JSON.stringify(psReload.form),
    formSurvivesBack: JSON.stringify(psTyped.form) === JSON.stringify(psBack.form),
    verdictSurvivesReload: psTyped.eyebrow === psReload.eyebrow && psTyped.headline === psReload.headline,
    letterSurvivesReload: psTyped.letter === psReload.letter,
    letterSurvivesBack: psTyped.letter === psBack.letter,
    copy: Object.assign({ tapTarget: copyPsBox.hit }, copyPs),
  },
  metrics: report,
};
writeFileSync('/tmp/loop.json', JSON.stringify(verdict, null, 1));
console.log(JSON.stringify(verdict, null, 1));
await browser.close();
server.close();
