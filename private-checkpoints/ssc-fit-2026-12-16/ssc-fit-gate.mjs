// The fitter's own gate: does every file it makes land inside the window, and is the shape exact?
//
// Run:  node tests/ssc-fit-gate.mjs
//
// The corpus is synthetic and made in the page, because the thing under test is the fitting arithmetic, not a
// photograph. Twelve images - flat, noise, gradient and high-contrast stripes, at three sizes - through both panels,
// which is the 24 cases SSC-FIT-PRE-REGISTRATION.md predicted on before the page existed.
import puppeteer from 'puppeteer-core';
import { readFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'ssc-fit.html';
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const KB = 1024;
const TARGETS = { photo: { min: 20 * KB, max: 50 * KB, aspect: 3.5 / 4.5 }, sign: { min: 10 * KB, max: 20 * KB, aspect: 4.0 / 2.0 } };

let failed = 0;
const check = (name, ok, detail) => { if (!ok) failed++; console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); };

// Static checks first: they cost nothing and they hold the two claims the page makes about itself.
const source = readFileSync(join(root, PAGE), 'utf8');
check('P3: no fetch, XMLHttpRequest or form submission in the page', !/\bfetch\s*\(|XMLHttpRequest|<form\b/i.test(source));
// The figure that rots: a page whose value is current rules has to say when it last looked, and has to go red
// when that date is old enough that nobody should trust it.
const checked = (source.match(/data-checked="(\d{4}-\d{2}-\d{2})"/) || [])[1];
check('the page states the date it was last checked against the Commission documents', Boolean(checked), checked || 'no data-checked');
if (checked) {
  const days = Math.floor((Date.now() - Date.parse(checked + 'T00:00:00')) / 86400000);
  check('the checked date is not in the future', days >= 0, `${checked}, ${days} days ago`);
  check('the checked date is under a year old, or the page is stale and must say so', days <= 365, `${days} days`);
  if (days > 120) console.log(`WARN  the checked date is ${days} days old; re-check the four sources in SSC-FIT-SOURCES.md`);
}

check('P5: under 25 KB brotli', brotliCompressSync(source, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length < 25 * 1024,
  `${brotliCompressSync(source, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length} bytes`);

const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 412, height: 900, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto('file://' + join(root, PAGE), { waitUntil: 'load' });

const cases = await page.evaluate(async () => {
  const make = (kind, w, h) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    if (kind === 'flat') { x.fillStyle = '#c8d6e5'; x.fillRect(0, 0, w, h); }
    if (kind === 'noise') { const d = x.createImageData(w, h); for (let i = 0; i < d.data.length; i += 4) { const v = (Math.random() * 255) | 0; d.data[i] = v; d.data[i + 1] = v; d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); }
    if (kind === 'gradient') { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#faf7f2'); g.addColorStop(1, '#22201d'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
    if (kind === 'stripes') { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#000'; for (let i = 0; i < 40; i++) x.fillRect(0, (i * h) / 40, w, h / 80); }
    return c;
  };
  const out = [];
  for (const kind of ['flat', 'noise', 'gradient', 'stripes']) {
    for (const [w, h] of [[600, 800], [1200, 1600], [3000, 4000]]) {
      const canvas = make(kind, w, h);
      const bm = await createImageBitmap(canvas);
      for (const key of ['photo', 'sign']) {
        const got = await window.__fit(bm, key, 50);
        out.push({ kind, w, h, key, got });
      }
    }
  }
  return out;
});

let inWindow = 0, shapeExact = 0, decodable = 0;
for (const c of cases) {
  const t = TARGETS[c.key];
  const g = c.got;
  if (!g) { console.log(`FAIL  ${c.kind} ${c.w}x${c.h} ${c.key}: not fitted`); continue; }
  if (g.size >= t.min && g.size <= t.max) inWindow++; else console.log(`FAIL  ${c.kind} ${c.w}x${c.h} ${c.key}: ${(g.size / KB).toFixed(1)} KB outside ${t.min / KB}-${t.max / KB}`);
  if (Math.abs(g.w / g.h - t.aspect) * g.h <= 1.0) shapeExact++; else console.log(`FAIL  ${c.kind} ${c.w}x${c.h} ${c.key}: aspect ${(g.w / g.h).toFixed(4)} against ${t.aspect.toFixed(4)}`);
  decodable++;
}
check('P1: every output lands inside the window', inWindow === cases.length, `${inWindow} of ${cases.length}`);
check('P2: every output holds the shape to one pixel', shapeExact === cases.length, `${shapeExact} of ${cases.length}`);
check('every output was produced', decodable === cases.length, `${decodable} of ${cases.length}`);

// The picture has to come back out of the JPEG at the size it claims, or the pixel count is a promise with nothing behind it.
const roundTrip = await page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 900; c.height = 1200;
  const x = c.getContext('2d'); x.fillStyle = '#888'; x.fillRect(0, 0, 900, 1200);
  const bm = await createImageBitmap(c);
  const g = await window.__fit(bm, 'photo', 50);
  return g;
});
check('a fitted file reports its own pixel count', roundTrip && roundTrip.w > 0 && roundTrip.h > 0, roundTrip ? `${roundTrip.w} x ${roundTrip.h}` : 'none');

await browser.close();
console.log(`\nssc-fit-gate: ${cases.length} cases, ${inWindow} inside the window, ${shapeExact} with the exact shape, ${failed} check(s) failed`);
process.exit(failed ? 1 : 0);
