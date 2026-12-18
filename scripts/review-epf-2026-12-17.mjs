// A phone and desktop design review of the passbook page that leaves evidence in the repository.
// Run: node scripts/review-epf-2026-12-17.mjs [--shots /downloads/shots]
//
// The instrument is the one used on 16 December for the four set pages (tests/review-2026-12-16.mjs): the same
// character-measure that only counts text which wraps, the same overflow arithmetic, the same verdict/statement
// tops. Two readings are added for this page, both named in the predictions: rendered text below 16px, and tap
// targets below 44px.
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const shotDir = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '/downloads/shots';
mkdirSync(shotDir, { recursive: true });

const PAGE = 'epf-interest-check.html';
const WIDTHS = [{ w: 390, h: 844, tag: 'phone' }, { w: 1280, h: 800, tag: 'desktop' }];

const MEASURE = () => {
  const cs = (el) => getComputedStyle(el);
  const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect();
    return { top: Math.round(r.top + window.scrollY), h: Math.round(r.height), w: Math.round(r.width),
      shown: cs(el).display !== 'none' && r.height > 0 }; };
  const measure = (el) => {
    if (!el) return null;
    const t = el.textContent.trim();
    if (t.length < 40) return null;
    const r = document.createRange(); r.selectNodeContents(el);
    const rects = [...r.getClientRects()].filter((x) => x.width > 1);
    if (rects.length < 2) return null;
    return { chars: t.length, lines: rects.length, per: +(t.length / rects.length).toFixed(1),
      maxLineW: Math.round(Math.max(...rects.map((x) => x.width))) };
  };
  const paras = [...document.querySelectorAll('p, .framing, .lede, .note, li, .which, .big')]
    .filter((el) => el.offsetParent !== null && el.textContent.trim().length >= 40)
    .map((el) => ({ sel: el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).split(/\s+/)[0] : ''), ...measure(el) }))
    .filter(Boolean);
  const per = paras.map((p) => p.per).sort((a, b) => a - b);

  // Rendered text below the 16px floor: an element whose own text is visible and whose computed size is under 16.
  const small = [...document.querySelectorAll('p, li, span, label, button, a, div')]
    .filter((el) => el.offsetParent !== null && el.children.length === 0 && el.textContent.trim().length > 3)
    .map((el) => ({ sel: el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).split(/\s+/)[0] : ''),
      px: parseFloat(cs(el).fontSize) }))
    .filter((x) => x.px < 16);

  // Tap targets: what a thumb has to hit, on the controls a reader actually presses.
  const targets = [...document.querySelectorAll('button, a, input, select, textarea')]
    .filter((el) => el.offsetParent !== null)
    .map((el) => { const r = el.getBoundingClientRect();
      return { el: el.tagName.toLowerCase() + (el.id ? '#' + el.id : ''), w: Math.round(r.width), h: Math.round(r.height) }; })
    .filter((x) => x.h > 0 && (x.h < 44 || x.w < 44));

  const body = cs(document.body);
  const main = document.querySelector('main');
  return {
    viewW: document.documentElement.clientWidth,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    mainW: main ? Math.round(main.getBoundingClientRect().width) : null,
    bodyFont: body.fontSize,
    medianPer: per.length ? per[Math.floor(per.length / 2)] : null,
    maxPer: per.length ? per[per.length - 1] : null,
    widest: paras.slice().sort((a, b) => b.maxLineW - a.maxLineW)[0] || null,
    worst: paras.slice().sort((a, b) => b.per - a.per).slice(0, 3),
    smallCount: small.length,
    smallSample: small.slice(0, 6),
    smallPx: [...new Set(small.map((s) => s.px))].sort((a, b) => a - b),
    targetsUnder44: targets.length,
    targetSample: targets.slice(0, 6),
    verdict: rect(document.getElementById('verdict')),
    statement: rect(document.getElementById('statement')),
    creditedShown: (document.getElementById('verdictAmount') || {}).textContent || null,
    docH: document.documentElement.scrollHeight,
  };
};

const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox', '--font-render-hinting=none'] });
const out = {};
for (const { w, h, tag } of WIDTHS) {
  const p = await browser.newPage();
  await p.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: tag === 'phone', hasTouch: tag === 'phone' });
  await p.goto('file://' + join(root, PAGE), { waitUntil: 'load' });
  // The page's own worked example, then the figure it computes typed into the field being checked.
  const computed = await p.evaluate(() => {
    for (const [id, v] of [['opening', '200000'], ['rate', '8.25']]) {
      const el = document.getElementById(id); if (!el) continue;
      el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    document.dispatchEvent(new Event('input', { bubbles: true }));
    return (document.getElementById('verdictAmount') || {}).textContent || '';
  });
  await new Promise((r) => setTimeout(r, 300));
  await p.evaluate((figure) => {
    const digits = String(figure).replace(/[^0-9.]/g, '');
    const el = document.getElementById('credited');
    if (el && digits) { el.value = digits; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
    document.dispatchEvent(new Event('input', { bubbles: true }));
  }, computed);
  await new Promise((r) => setTimeout(r, 400));
  out[tag] = await p.evaluate(MEASURE);
  await p.screenshot({ path: join(shotDir, `epf-${w}.png`) });
  await p.screenshot({ path: join(shotDir, `epf-${w}-full.png`), fullPage: true });
  await p.close();
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
