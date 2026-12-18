// The result rows at 390, measured on the drawn text rather than on the boxes.
//
// Run:  node tests/rows-390.mjs
//
// A grid cell whose text is longer than its column draws over the cell beside it, and every box stays inside the
// row while it happens: the collision on the salary page - "Computed Rs 14,11,800.00" running through "MATCH, BEFORE
// SURCHARGE" - had zero box overlap and a page that never scrolled sideways. So the instrument here is the text's
// own right edge (cell left plus scrollWidth) against the next cell's left edge, and an element whose scrollWidth
// exceeds its clientWidth, which is the same defect stated once per element.
//
// The verdict strings are a frozen table with the reason each one is there, and the table is checked against the
// page's source: a verdict the render can produce that is not in the table fails the run, because a string nobody
// measured is the string that overflows.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

// Every verdict the salary row can carry. Longest first, because the longest is the one that breaks.
const SLIP_VERDICTS = [
  ['DIFFERS, BEFORE SURCHARGE', 'the qualified bad answer, 24 characters, the longest string the row can hold'],
  ['MATCH, BEFORE SURCHARGE', 'the qualified good answer, and the one that collided with the figure'],
  ['DIFFERS \u20b960,800.00', 'a differing answer with the gap, which is the widest that is not qualified'],
  ['NOT ON SLIP', 'the absent answer, when the slip prints nothing to compare'],
  ['MATCH', 'the shortest answer, one word that sets the floor for the column'],
];
// The verdict word in the card head on the hospital page.
const HB_VERDICTS = [['NO TOTAL STATED', 'the longest word the badge can carry'], ['DIFFERS', 'the middle one'], ['MATCH', 'the shortest']];

// The literals the render can produce must be exactly the ones measured above. Read from the verdict expression
// rather than from a list kept beside it, so adding a verdict without measuring it fails here.
const slipSource = readFileSync(join(root, 'salary-slip-check.html'), 'utf8');
const verdictBlock = slipSource.slice(slipSource.indexOf("var verdict = l.verdict === 'match'"), slipSource.indexOf('document.getElementById(\'lines\').innerHTML'));
const produced = new Set([...verdictBlock.matchAll(/'([A-Z][A-Z ,]*[A-Z])'/g)].map((m) => m[1]));
const measured = new Set(SLIP_VERDICTS.map(([v]) => v).filter((v) => !/DIFFERS \u20b9/.test(v)));
const unmeasured = [...produced].filter((v) => !measured.has(v));
check('R1 every verdict the salary row can produce is measured here', unmeasured.length === 0, { produced: [...produced], unmeasured });
check('R2 the verdict table has a reason for every entry', SLIP_VERDICTS.every(([, why]) => why && why.length > 20), SLIP_VERDICTS.map(([v, w]) => [v, !!w]));

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer((q, s) => {
  const p = join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!existsSync(p)) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' });
  s.end(readFileSync(p));
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

const setInputs = async (vals) => {
  for (const [id, v] of Object.entries(vals)) {
    await page.$eval('#' + id, (el, value) => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, v);
  }
  await new Promise((r) => setTimeout(r, 80));
};

// Text-level collision inside a row, and any element drawing past its own box anywhere on the page.
// Two cells only collide if they are drawn on top of each other, which needs both axes: a verdict that has taken a
// line of its own can sit to the left of the computed figure above it and nothing is drawn over anything.
const COLLIDE = `(() => {
  const collisions = [];
  for (const tr of document.querySelectorAll('#lines tr')) {
    const td3 = tr.children[2], td4 = tr.children[3];
    const r3 = td3.getBoundingClientRect(), r4 = td4.getBoundingClientRect();
    const textRight = r3.left + td3.scrollWidth;
    const vertical = r3.bottom > r4.top + 0.5 && r4.bottom > r3.top + 0.5;
    const over = Math.round(textRight - r4.left);
    if (vertical && over > 0) collisions.push({ row: tr.children[0].textContent.trim().slice(0, 24), verdict: td4.textContent.trim(), over });
  }
  return collisions;
})()`;
const scan = () => page.evaluate((collideSrc) => {
  const collisions = eval(collideSrc);
  const overflowing = [];
  for (const el of document.querySelectorAll('main *')) {
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
      const cs = getComputedStyle(el);
      if (cs.overflowX === 'visible' || cs.overflowX === '') {
        overflowing.push((el.id || el.className || el.tagName).toString().slice(0, 30) + ':' + el.scrollWidth + '>' + el.clientWidth);
      }
    }
  }
  const de = document.documentElement;
  return { collisions, overflowing, doc: [de.scrollWidth, de.clientWidth] };
}, COLLIDE);

// ---- the salary page, in the states that produce each verdict, with each verdict forced into every row ----
await page.goto(base + 'salary-slip-check.html', { waitUntil: 'networkidle0' });
const STATES = [
  ['default, which differs on the tax', { annualGross: '1800000', tdsAnnual: '90000' }],
  ['above the surcharge threshold', { annualGross: '6000000', tdsAnnual: '1411800' }],
  ['a slip that agrees throughout', { annualGross: '1800000', tdsAnnual: '150800' }],
];
let worst = { over: -Infinity };
for (const [stateName, vals] of STATES) {
  await setInputs(vals);
  const live = await scan();
  check(`R3 ${stateName}: no cell draws over its neighbour`, live.collisions.length === 0, live.collisions);
  check(`R4 ${stateName}: no element draws past its box`, live.overflowing.length === 0, live.overflowing);
  check(`R5 ${stateName}: the page does not scroll sideways`, live.doc[0] === live.doc[1], live.doc);
  for (const [verdict] of SLIP_VERDICTS) {
    const forced = await page.evaluate((v, collideSrc) => {
      const restore = [];
      for (const tr of document.querySelectorAll('#lines tr')) { const td = tr.children[3]; restore.push([td, td.textContent]); td.textContent = v; }
      const collisions = eval(collideSrc);
      const figWrapped = [];
      for (const tr of document.querySelectorAll('#lines tr')) {
        const fig = tr.children[2].querySelector('.fig');
        if (fig && fig.getClientRects().length > 1) figWrapped.push(tr.children[0].textContent.trim().slice(0, 24));
      }
      for (const [td, text] of restore) td.textContent = text;
      return { collisions, figWrapped };
    }, verdict, COLLIDE);
    for (const c of forced.collisions) if (c.over > worst.over) worst = { over: c.over, stateName, verdict, row: c.row };
    check(`R6 ${stateName} / ${verdict}: the verdict does not draw over the figure`, forced.collisions.length === 0, { verdict, collisions: forced.collisions });
    check(`R7 ${stateName} / ${verdict}: the money figure stays on one line`, forced.figWrapped.length === 0, { verdict, wrapped: forced.figWrapped });
  }
}

// ---- the hospital page's badge, which is a different element and carries a different longest word ----
await page.goto(base + 'hospital-bill-check.html', { waitUntil: 'networkidle0' });
const hbLive = await scan();
check('R8 hospital: no element draws past its box in the opening state', hbLive.overflowing.length === 0, hbLive.overflowing);
check('R9 hospital: the page does not scroll sideways', hbLive.doc[0] === hbLive.doc[1], hbLive.doc);
for (const [verdict] of HB_VERDICTS) {
  const r = await page.evaluate((v) => {
    const word = document.getElementById('verdictWord');
    const keep = word.textContent;
    word.textContent = v;
    const card = word.closest('.card') || word.parentElement;
    const wr = word.getBoundingClientRect(), cr = card.getBoundingClientRect();
    const cs = getComputedStyle(card);
    const padRight = parseFloat(cs.paddingRight) || 0;
    const out = { over: Math.round(wr.right - (cr.right - padRight)), wrapped: word.getClientRects().length > 1, box: Math.round(wr.width) };
    word.textContent = keep;
    return out;
  }, verdict);
  check(`R10 hospital badge / ${verdict}: the word stays inside the card`, r.over <= 0, { verdict, ...r });
  check(`R11 hospital badge / ${verdict}: the word is not broken across lines`, !r.wrapped, { verdict, ...r });
}

console.log(`\nrows-390: ${fails} failure(s); worst collision seen: ${worst.over === -Infinity ? 'none' : JSON.stringify(worst)}`);
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
