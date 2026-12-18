// A phone and desktop design review that leaves evidence in the repository.
// Run: node tests/review-2026-12-16.mjs [--shots DIR] [--root DIR] [--cases FILE]
// --cases replaces the four pages below with a page -> fill map, which is how a PLANT points this instrument at a
// synthetic document: an instrument that can only ever look at pages it already knows cannot be shown to fire.
import puppeteer from 'puppeteer-core';
import { mkdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = process.argv.includes('--root') ? process.argv[process.argv.indexOf('--root') + 1] : join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const shotDir = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '/downloads/shots';
mkdirSync(shotDir, { recursive: true });

const CASES = process.argv.includes('--cases') ? JSON.parse(readFileSync(process.argv[process.argv.indexOf('--cases') + 1], 'utf8')) : null;
const PAGES = CASES || {
  'gratuity-check.html': { salary: '45000', letter: '187500', joined: '2019-04-01', left: '2026-10-15', perYear: '15', divisor: '26' },
  'notice-period-recovery.html': { salary: '60000', letter: '45000', notice: '30', served: '45', divisor: '30' },
  'rent-receipt-hra-check.html': { basic: '60000', hra: '24000', rent: '18000', months: '12', floor: '50', receipts: '216000' },
  'loan-schedule-check.html': { principal: '2500000', rate: '9.5', months: '240', emi: '23287', year: '2', stated: '218000' },
};
const WIDTHS = [{ w: 390, h: 844, tag: 'phone' }, { w: 1280, h: 800, tag: 'desktop' }];

const MEASURE = () => {
  const cs = (el) => getComputedStyle(el);
  const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect();
    return { top: Math.round(r.top + window.scrollY), h: Math.round(r.height), w: Math.round(r.width), shown: cs(el).display !== 'none' && r.height > 0 }; };
  // characters per rendered line, from the line boxes a Range produces
  // Characters per line is only a measure of the line when the text actually wraps. A single-line
  // element reports its whole length as one line's worth, which is a total dressed as a measure: the
  // first version of this instrument did that and reported 106 on a page whose column had not moved.
  const measure = (el) => {
    if (!el) return null;
    const t = el.textContent.trim();
    if (t.length < 40) return null;
    const r = document.createRange(); r.selectNodeContents(el);
    const rects = [...r.getClientRects()].filter((x) => x.width > 1);
    const lines = rects.length;
    if (lines < 2) return null;
    const maxLineW = Math.round(Math.max(...rects.map((x) => x.width)));
    return { chars: t.length, lines, per: +(t.length / lines).toFixed(1), maxLineW };
  };
  const paras = [...document.querySelectorAll('p, .framing, .lede, .note, li')]
    .filter((el) => el.offsetParent !== null && el.textContent.trim().length >= 40)
    .map((el) => ({ sel: el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).split(/\s+/)[0] : ''), ...measure(el) }))
    .filter(Boolean);
  const per = paras.map((p) => p.per).sort((a, b) => a - b);
  const body = cs(document.body);
  const main = document.querySelector('main');
  return {
    docW: document.documentElement.scrollWidth, viewW: document.documentElement.clientWidth,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    mainW: main ? Math.round(main.getBoundingClientRect().width) : null,
    bodyFont: body.fontSize, bodyFamily: body.fontFamily.slice(0, 30),
    maxPer: per.length ? per[per.length - 1] : null,
    medianPer: per.length ? per[Math.floor(per.length / 2)] : null,
    worst: paras.sort((a, b) => b.per - a.per).slice(0, 3), widest: paras.sort((a, b) => b.maxLineW - a.maxLineW)[0] || null,
    verdict: rect(document.getElementById('verdict')),
    statement: rect(document.getElementById('statement')),
    docH: document.documentElement.scrollHeight,
  };
};

const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox', '--font-render-hinting=none'] });
const out = {};
for (const [page, fill] of Object.entries(PAGES)) {
  out[page] = {};
  for (const { w, h, tag } of WIDTHS) {
    const p = await browser.newPage();
    await p.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: tag === 'phone', hasTouch: tag === 'phone' });
    await p.goto('file://' + join(root, page), { waitUntil: 'load' });
    await p.evaluate((fill) => {
      for (const [id, v] of Object.entries(fill)) {
        const el = document.getElementById(id); if (!el) continue;
        el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      document.dispatchEvent(new Event('input', { bubbles: true }));
    }, fill);
    await new Promise((r) => setTimeout(r, 400));
    const m = await p.evaluate(MEASURE);
    out[page][tag] = m;
    await p.screenshot({ path: join(shotDir, `${page.replace('.html', '')}-${w}.png`) });
    await p.screenshot({ path: join(shotDir, `${page.replace('.html', '')}-${w}-full.png`), fullPage: true });
    await p.close();
  }
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
