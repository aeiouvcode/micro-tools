// The three pre-registration items the page gate did not cover: weight, the copy path, and contrast.
//
// Run:  node tests/hb-gates.mjs
// Needs puppeteer-core and a Chrome binary.
//
// Each check names the prediction it closes, so a reader can tell which claims are measured and which are
// still owed rather than inferring coverage from a green line.
//
// WHAT THIS FILE DOES NOT PROVE, stated here rather than left to be read as "will be proven next run":
// the clipboard write. Headless Chrome denies it even with clipboard-write granted (measured on a bare
// writeText call in a page with no other code: "NotAllowedError: Write permission denied"), so no run of this
// file can settle it. Closing that needs a real browser, a real tap and a real paste - a real-touch run, on
// his bar list, not in this suite. The page was changed so that the clipboard is no longer load-bearing: the
// path that always works is the reader tapping the box, which selects the whole statement, and that path IS
// measured here with a real click.
import { readFileSync } from 'node:fs';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { createServer } from 'node:http';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { assertPopulation } from './guards.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const PAGE = 'hospital-bill-check.html';
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

// An empty match set passes every assertion made about its members, and it reads exactly like a clean page.
// So every check that iterates asserts its population first: a selector, a filter or a fill that found
// nothing fails loudly here instead of passing quietly below. (This is the guard for the day's second miss:
// a contrast selector that existed only in one state matched nothing, the loop ran zero times, and the run
// was green.)
// The guard itself lives in tests/guards.mjs, with its own self-test and a mutant that proves the self-test
// fails without it. It is wrapped here so an empty population is one more failed check and the rest of the
// file still runs, rather than aborting at the first empty set.
const population = (name, found, atLeast = 1) => {
  try {
    assertPopulation(found, name, atLeast);
    check(`${name} (found ${found.length}, need at least ${atLeast})`, true, {});
    return true;
  } catch (error) {
    check(`${name} (${error.message})`, false, { found: Array.isArray(found) ? found.length : found, atLeast });
    return false;
  }
};

// P8: one file, one request, no other origin, and the weight budget the pre-registration set.
const bytes = readFileSync(join(ROOT, PAGE));
const source = readFileSync(join(ROOT, PAGE), 'utf8');
const raw = bytes.length;
const gzip = gzipSync(bytes, { level: 9 }).length;
const brotli = brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
console.log(`weight: raw ${raw} B, gzip -9 ${gzip} B, brotli -q11 ${brotli} B`);
check('P8: the page is under 60 KB raw', raw < 60 * 1024, { raw });
check('P8: the page is under 25 KB brotli -q11', brotli < 25 * 1024, { brotli });

// The off-origin check is an assertion that a set is EMPTY, which is the shape that passes silently when the
// regex stops matching. So the population comes first: the page must name at least one absolute URL (its
// canonical link) for "none of them are off-origin" to mean anything.
const absolute = [...source.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)].map((match) => match[1]);
if (population('P8: the page names absolute URLs to inspect', absolute, 1)) {
  const external = absolute.filter((url) => !url.startsWith('https://aeiouvcode.github.io/micro-tools/'));
  check('P8: the page asks for nothing off its own origin', external.length === 0, external);
}
// A <link rel="canonical"> names the page's address; it is not a request. A favicon is, and it is same-origin.
const requests = [...source.matchAll(/<(script|link|img)\b([^>]*)>/g)]
  .map(([, tag, attrs]) => ({ tag, attrs }))
  .filter(({ attrs }) => !/rel="canonical"/.test(attrs))
  .map(({ attrs }) => /(?:src|href)="([^"]+)"/.exec(attrs))
  .filter(Boolean)
  .map((match) => match[1]);
if (population('P8: the page carries requests to inspect', requests, 1)) {
  check('P8: the page carries no second request', requests.every((path) => path === 'favicon.ico'), requests);
}

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0].replace(/^\//, '');
  const file = join(ROOT, name || PAGE);
  try {
    response.writeHead(200, { 'content-type': name.endsWith('.html') || !name ? 'text/html; charset=utf-8' : 'application/octet-stream' });
    response.end(readFileSync(file));
  } catch (error) {
    response.writeHead(404); response.end('not here');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
// Clipboard permission has to be granted before the document loads, or the page's own feature detection
// sees a clipboard it cannot use and falls back. It is granted so the run exercises the convenience path
// honestly; the run still cannot prove the write, which is why nothing below asserts it.
await page.browserContext().overridePermissions(origin, ['clipboard-read', 'clipboard-write']);
await page.setViewport({ width: 390, height: 900, deviceScaleFactor: 2, isMobile: true });
await page.goto(`${origin}/${PAGE}`, { waitUntil: 'load' });

// Fill the worked example, then use the page's own copy button. If the fill finds no rows it throws, because
// a fill that quietly did nothing would turn every statement assertion below into a statement-about-nothing.
const bill = [['Room, private, 3 days', '3', '4500.00', true], ['ICU, 2 days', '2', '9750.50', true], ['Dressing', '4', '250.00', false]];
const filled = await page.evaluate((bill) => {
  const set = (id, value) => {
    const el = document.getElementById(id);
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  document.getElementById('addLine').click();
  document.getElementById('addLine').click();
  const rows = [...document.getElementById('lines').children];
  if (rows.length !== bill.length) throw new Error(`the fill found ${rows.length} charge rows, expected ${bill.length}`);
  rows.forEach((row, index) => {
    const inputs = row.querySelectorAll('input[type=text]');
    inputs[0].value = bill[index][0];
    inputs[1].value = bill[index][1];
    inputs[2].value = bill[index][2];
    row.querySelector('input[type=checkbox]').checked = bill[index][3];
    row.querySelectorAll('input').forEach((input) => input.dispatchEvent(new Event('input', { bubbles: true })));
  });
  set('taxPct', '5');
  document.getElementById('taxBase').value = 'taxable';
  document.getElementById('taxBase').dispatchEvent(new Event('change', { bubbles: true }));
  set('discount', '500');
  set('paid', '20000');
  set('printed', '15151.05');
  return { statement: document.getElementById('statement').value };
}, bill);
population('P9: the worked example produced charge rows', bill, 3);

// P9: the copied statement carries the tool URL, every line label, the net and the verdict.
const statement = filled.statement;
check('P9: the statement carries the tool URL', statement.includes('https://aeiouvcode.github.io/micro-tools/hospital-bill-check.html'), statement.slice(-120));
for (const label of ['Room, private, 3 days', 'ICU, 2 days', 'Dressing']) {
  check(`P9: the statement carries the line "${label}"`, statement.includes(label), statement.slice(0, 200));
}
check('P9: the statement carries the amount due', statement.includes('15,151.05'), statement);
check('P9: the statement carries the verdict', statement.includes('Verdict: MATCH'), statement.slice(-300));
check('P9: the statement carries the boundary sentence', statement.includes('does not decide whether a charge or a tax rate is correct'), statement.slice(-400));

// P9, the path that always works: the page tells the reader to tap and copy, and a real tap on the box
// selects the whole statement. This is measured with a real click in this environment, so unlike the
// clipboard it is claimed as proven.
const help = await page.evaluate(() => {
  const el = document.getElementById('copyHelp');
  return el ? { text: el.textContent.trim(), visible: el.getBoundingClientRect().height > 0 } : null;
});
if (population('P9: the page carries a standing instruction for the always-works path', help ? [help] : [], 1)) {
  check('P9: that instruction is visible without using the button', help.visible === true, help);
  check('P9: that instruction says to select and copy the text', /select/i.test(help.text) && /copy/i.test(help.text), help.text);
}
await page.click('#statement');
const selected = await page.evaluate(() => {
  const el = document.getElementById('statement');
  return { start: el.selectionStart, end: el.selectionEnd, length: el.value.length, focused: document.activeElement === el };
});
check('P9: a tap on the box selects the whole statement', selected.start === 0 && selected.end === selected.length && selected.length > 0, selected);

await page.click('#copy');
await new Promise((resolve) => setTimeout(resolve, 250));
const copyOutcome = await page.evaluate(() => ({
  message: document.getElementById('copyMsg').textContent.trim(),
  selection: document.getElementById('statement').value,
  selectedAfter: document.getElementById('statement').selectionEnd - document.getElementById('statement').selectionStart,
}));
// The clipboard itself is NOT asserted here and P9 is not claimed as proven for it: headless Chrome denies
// the write whatever permissions are granted. What is asserted is the behaviour a reader would meet - the
// button either copies or selects the text and says to copy it - plus the statement's content, which is the
// part that carries the figures.
check('P9: the copy button either copies or selects the text and says so', /Copied/i.test(copyOutcome.message) || /copy it now/i.test(copyOutcome.message), copyOutcome.message);
check('P9: when it cannot copy it leaves the whole statement selected', /Copied/i.test(copyOutcome.message) || copyOutcome.selectedAfter === copyOutcome.selection.length, copyOutcome);
check('P9: the textarea the reader would select holds the whole statement', copyOutcome.selection === statement, { length: copyOutcome.selection.length });
console.log('note: the clipboard write is unproven here and cannot be proven headless (Chrome denies it); closing it needs a real browser with a real tap and paste, on the real-touch list, not in this suite. P9 is claimed for the statement content, the standing instruction and the tap-to-select path.');

// P9b: a refused async clipboard must still end in a copy, not in an instruction to copy by hand. Headless Chrome
// denies the real write, which is why P9 could not assert it - so this stubs writeText to reject and execCommand to
// record what was selected, and asserts the fallback reaches execCommand with the whole statement. Before this the
// page passed P9 while copying nothing on any browser that refuses the async API: it selected the text and stopped,
// where the salary page lifts readonly, selects and runs execCommand before it asks anyone to copy by hand.
{
  await page.evaluate(() => {
    window.__fallback = { text: null, calls: 0 };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: function () { return Promise.reject(new Error('refused')); } },
    });
    document.execCommand = function () {
      var el = document.getElementById('statement');
      window.__fallback.calls += 1;
      window.__fallback.text = el.value.substring(el.selectionStart, el.selectionEnd);
      return true;
    };
  });
  await page.click('#copy');
  await new Promise((resolve) => setTimeout(resolve, 200));
  const fb = await page.evaluate(() => ({
    calls: window.__fallback.calls,
    copied: window.__fallback.text,
    whole: document.getElementById('statement').value,
    message: document.getElementById('copyMsg').textContent.trim(),
  }));
  check('P9b: a refused async clipboard still copies through execCommand', fb.calls > 0 && fb.copied === fb.whole && fb.whole.length > 0, { calls: fb.calls, copied: (fb.copied || '').length, whole: fb.whole.length });
  check('P9b: and it tells the reader it copied rather than asking them to', /Copied/i.test(fb.message), fb.message);
}

// P12: the controls carry the suite's control style, measured on the rendered page rather than read from the source.
// A stray brace in the stylesheet silently dropped the whole button rule once, and the page rendered raw browser
// buttons while every other check stayed green - the shape of the controls is a thing a person sees, so it is measured.
{
  const controls = await page.evaluate(() => ['#addLine', '#clearSaved', '#copy'].map((sel) => {
    const el = document.querySelector(sel);
    if (!el) return { sel, missing: true };
    const cs = getComputedStyle(el);
    return {
      sel,
      radius: cs.borderTopLeftRadius,
      border: parseFloat(cs.borderTopWidth),
      color: cs.color,
      weight: cs.fontWeight,
      height: Math.round(el.getBoundingClientRect().height),
      bg: cs.backgroundColor,
    };
  }));
  // The live page drew its secondary control at 8px and its primaries at 10px; both are drawn, neither is a browser
  // default, and the shape difference is part of the hierarchy rather than an accident.
  for (const c of controls) {
    const radiusOk = c.sel === '#clearSaved' ? c.radius === '8px' : c.radius === '10px';
    check(`P12: ${c.sel} is drawn as a control, not a browser default`, !c.missing && radiusOk && Number(c.weight) >= 600 && c.height >= 44, c);
  }
  // A hierarchy, not one shape repeated three times. The primary controls carry the accent fill and no border; the
  // secondary carries a transparent ground and a hairline in the accent. Before this every button on the page resolved
  // to the same filled rectangle, so the class that was supposed to make one of them secondary did nothing at all.
  const primary = controls.filter((c) => c.sel !== '#clearSaved');
  const secondary = controls.find((c) => c.sel === '#clearSaved');
  check('P12: the primary controls carry the accent fill and no border', primary.every((c) => c.border === 0 && c.bg !== 'rgba(0, 0, 0, 0)'), primary);
  check('P12: the secondary control is transparent with a hairline border', secondary && secondary.border > 0 && secondary.bg === 'rgba(0, 0, 0, 0)', secondary);
  check('P12: the secondary control is visibly lighter than the primary', secondary && secondary.bg !== primary[0].bg, { secondary: secondary && secondary.bg, primary: primary[0].bg });
}

// P11: contrast on every pair the page actually uses, at the smallest size it uses them.
const PAIRS = [
  ['body text on the page', 'body', null],
  ['subtitle', '.sub', null],
  ['input label', 'label', null],
  ['field text', 'input#printed', null],
  ['headline', '.headline', null],
  ['meta line', '.meta', null],
  ['charge description', '#breakdown li .lbl', null],
  ['amount', '#breakdown li .num', null],
  ['the amount due', '#breakdown li.total', null],
  ['sumcheck line', '.sumcheck', null],
  ['verdict pill: match', '#verdictWord', 'v-match'],
  ['verdict pill: differs', '#verdictWord', 'v-differs'],
  ['verdict pill: no total stated', '#verdictWord', 'v-absent'],
  ['about text', '.about p', null],
  ['note', '.note', null],
  ['the always-works copy instruction', '#copyHelp', null],
];
const measure = await page.evaluate((pairs) => {
  const parse = (color) => {
    const match = /rgba?\(([^)]+)\)/.exec(color);
    if (!match) return null;
    const parts = match[1].split(',').map((part) => parseFloat(part.trim()));
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  };
  const backgroundOf = (element) => {
    let node = element;
    while (node) {
      const style = getComputedStyle(node);
      const color = parse(style.backgroundColor);
      if (color && color.a > 0.9) return color;
      node = node.parentElement;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  };
  const luminance = ({ r, g, b }) => {
    const channel = (value) => {
      const v = value / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  return pairs.map(([name, selector, className]) => {
    const element = document.querySelector(selector);
    if (!element) return { name, missing: true };
    let applied = null;
    if (className) {
      element.className = 'verdict ' + className;
      element.textContent = 'MATCH';
      // The class has to be there before the measurement means anything: a state that failed to apply would
      // measure the previous state and call it this one.
      applied = element.classList.contains(className);
    }
    const style = getComputedStyle(element);
    const ink = parse(style.color);
    const ground = backgroundOf(element);
    const light = Math.max(luminance(ink), luminance(ground));
    const dark = Math.min(luminance(ink), luminance(ground));
    return { name, ratio: Number(((light + 0.05) / (dark + 0.05)).toFixed(2)), size: parseFloat(style.fontSize), ink: style.color, ground: `rgb(${ground.r}, ${ground.g}, ${ground.b})`, applied };
  });
}, PAIRS);
population('P11: every pair in the list was measured', measure, PAIRS.length);
for (const row of measure) {
  if (row.missing) { check(`P11: ${row.name} exists`, false, 'selector not found'); continue; }
  if (row.applied === false) { check(`P11: ${row.name} is measured in its own state`, false, row); continue; }
  check(`P11: ${row.name} is at least 4.5:1 (${row.ratio}:1 at ${row.size}px)`, row.ratio >= 4.5, row);
}

await browser.close();
server.close();
console.log(fails === 0 ? '\nhb-gates: weight, copy path and contrast all measured and passing' : `\nhb-gates: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
