// Does the closed state of every select fit its own box at phone width?
//
// Run:  node tests/select-fit.mjs [file.html ...]
// Needs puppeteer-core and a Chrome binary.
//
// Why this exists: a <select> shows one option's text in its closed state, and the browser clips that text with no
// ellipsis and no scrollbar. A long option therefore reads as a cut-off sentence with the chevron sitting on top of
// the last letters - which on a money page looks like a bug even when the arithmetic is right. Nothing else in the
// suite looks at option text: the text floor reads font-size, no-clipped-text reads element boxes, and neither sees
// a string that is simply too long for a 17px control. An instrument that measures the box cannot see content the
// box is not laying out.
//
// What this covers, and what it does not, so the pair of gates is legible: this one covers the long text a page
// ENUMERATES - every option of every select, whether or not it is chosen today. The filled-state probe covers the
// long text a reader TYPES, which no enumeration can know in advance. Together they cover both sources of a string
// too wide for its box at 320. What neither covers is a page that accepts a larger figure than nine digits, and
// that is a per-page table of maxima that does not exist yet.
//
// One known gap, named rather than hidden: household-split.html's #personPick is empty until the page has a whole
// valid form - a month, a bill and a person - so there is nothing to measure on load and it is reported as SKIPPED
// at both widths. Filling names, numbers and dates and pressing the compute button did not populate it (tried on
// 17 December), so the honest state is a skip with its reason rather than a pass. Everything else in the fleet is
// measured: 68 selects over 62 pages.
//
// The measurement: the text of each option, measured with the select's own computed font on a canvas, against the
// box's content width minus the room the native dropdown indicator takes. Any option is reachable by the reader, so
// any option that does not fit is a failure, not just the one selected by default.
//
// THE INDICATOR RESERVE IS MEASURED, NOT ASSUMED. measureIndicator() paints two selects with identical CSS and the
// same over-long option - one with the native appearance, one with appearance:none - and reads the painted text
// extent of each off a screenshot. The difference is what the indicator costs, in pixels, on this engine with this
// font size. A layout assumption in a gate is exactly the defect class this gate exists to find, so do not replace
// this with a literal: the calibration fails loudly if the engine's answer is implausible rather than falling back.
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

// 320 is the binding width: it is where the narrowest phone and the largest text setting land, and 8 of the first
// 12 failures this gate found were there and only there. Reported first for that reason.
const WIDTHS = [320, 390];
const BINDING = 320;

const only = process.argv.slice(2);
const pages = only.length ? only : readdirSync(root).filter((f) => f.endsWith('.html')).sort();

let checks = 0;
const failures = [];
const skipped = [];
function ok(condition, label) { checks += 1; if (!condition) failures.push(label); }

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });

// The painted runs of dark columns inside a control, border rows excluded, with a 3px gap tolerance so the gaps
// between glyphs do not split a word into runs.
async function paintedRuns(page, handle) {
  const b64 = await handle.screenshot({ encoding: 'base64' });
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    const dark = (px, py) => { const i = (py * c.width + px) * 4; return d[i] < 128 && d[i + 3] > 0; };
    const cols = [];
    for (let px = 1; px < c.width - 1; px++) { let n = 0; for (let py = 2; py < c.height - 2; py++) if (dark(px, py)) n++; cols.push([px, n]); }
    const runs = []; let start = -1, gap = 0;
    for (const [px, n] of cols) {
      if (n > 0) { if (start < 0) start = px; gap = 0; }
      else if (start >= 0) { gap += 1; if (gap > 3) { runs.push([start, px - gap]); start = -1; gap = 0; } }
    }
    if (start >= 0) runs.push([start, cols[cols.length - 1][0] - gap]);
    return runs;
  }, b64);
}

async function measureIndicator(browser) {
  const page = await browser.newPage();
  await page.setViewport({ width: 700, height: 400, deviceScaleFactor: 1 });
  const long = 'M'.repeat(120);
  await page.setContent(`<style>body{margin:0;background:#fff}
select{width:320px;box-sizing:border-box;font:17px/1 Arial,Helvetica,sans-serif;padding:10px 12px;border:1px solid #000;color:#000;background:#fff;display:block;margin:10px}
#none{-webkit-appearance:none;appearance:none}</style>
<select id="def"><option>${long}</option></select>
<select id="none"><option>${long}</option></select>`);
  const defRuns = await paintedRuns(page, await page.$('#def'));
  const noneRuns = await paintedRuns(page, await page.$('#none'));
  await page.close();
  // The text is the first run; anything after it is the indicator's own paint.
  const defText = defRuns[0];
  const noneText = noneRuns[0];
  if (!defText || !noneText) return { error: 'no painted text found in the calibration control' };
  const defUsable = defText[1] - defText[0];
  const noneUsable = noneText[1] - noneText[0];
  const reserve = noneUsable - defUsable;
  // The control is 320px wide with 12px padding and a 1px border; usable text without any indicator is about
  // 294px. Anything outside this band means the calibration itself broke, and a broken calibration must not pass.
  if (!(reserve >= 8 && reserve <= 40)) return { error: `implausible reserve ${reserve}px (def text ${defUsable}px, none text ${noneUsable}px)` };
  return { reserve, defText, noneText };
}

const cal = await measureIndicator(browser);
if (cal.error) {
  await browser.close();
  console.log(`select-fit: REFUSING - the indicator reserve could not be measured: ${cal.error}`);
  process.exit(1);
}
const INDICATOR = cal.reserve;

let measured = 0;
for (const file of pages) {
  for (const width of WIDTHS) {
    const page = await browser.newPage();
    await page.setViewport({ width, height: 900 });
    await page.goto('file://' + join(root, file), { waitUntil: 'load' });
    const result = await page.evaluate((indicator) => {
      const out = [];
      const ctx = document.createElement('canvas').getContext('2d');
      for (const el of document.querySelectorAll('select')) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || el.clientWidth === 0) { out.push({ id: el.id || '(no id)', hidden: true }); continue; }
        ctx.font = [cs.fontStyle, cs.fontWeight, cs.fontSize, cs.fontFamily].join(' ');
        const avail = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - indicator;
        const opts = [].map.call(el.options, (o) => ({ text: o.textContent.trim(), w: Math.round(ctx.measureText(o.textContent.trim()).width) }));
        opts.sort((a, b) => b.w - a.w);
        out.push({ id: el.id || '(no id)', avail: Math.round(avail), widest: opts[0], count: opts.length });
      }
      return out;
    }, INDICATOR);
    await page.close();
    for (const s of result) {
      if (s.hidden) { skipped.push(`${file} @${width} #${s.id}: not rendered`); continue; }
      if (!s.count) { skipped.push(`${file} @${width} #${s.id}: no options`); continue; }
      measured += 1;
      ok(s.widest.w <= s.avail,
        `${file} @${width} #${s.id}: "${s.widest.text}" is ${s.widest.w}px in ${s.avail}px of text room (${s.widest.w - s.avail}px over)`);
    }
  }
}

await browser.close();

const widths = WIDTHS.join('/');
if (failures.length) {
  // Binding width first, so a reader cannot see the wider one pass and stop reading.
  failures.sort((a, b) => (a.includes(`@${BINDING} `) ? -1 : 0) - (b.includes(`@${BINDING} `) ? -1 : 0));
  console.log(`select-fit: ${failures.length} of ${checks} selects clip their own text, at ${widths}px (binding width ${BINDING}px, indicator reserve measured at ${INDICATOR}px)`);
  for (const f of failures) console.log('FAIL ' + f);
  process.exit(1);
}
console.log(`select-fit: ${measured} selects over ${pages.length} pages at ${widths}px (binding width ${BINDING}px), every option fits its box; indicator reserve measured at ${INDICATOR}px (${checks} checks)`);
for (const s of skipped) console.log('SKIPPED ' + s);
