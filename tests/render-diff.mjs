// Render every page on two trees and compare the bytes.
//
// A formatter consolidation claims to change nothing a reader can see. A suite passing says the figures it asserts still
// hold; it does not say the pages render the same. This captures what each page actually shows - the visible text, every
// textarea, input and select - at load and after a generic fill, on a tree, into one JSON file, so two trees can be
// compared cell by cell.
//
// Run:  node tests/render-diff.mjs --out /tmp/render-a.json
//       node tests/render-diff.mjs --compare /tmp/render-a.json /tmp/render-b.json
//
// The fill is deliberately generic: every text input takes the same deterministic value and every control is fired the
// way a reader fires it. The pages disagree about what those values mean, and that is the point - a page that refuses
// them renders its refusal, which is as comparable as a page that accepts them.
import { createServer } from 'node:http';
import { readFileSync, existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { createHash } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

const args = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? fallback : args[i + 1];
};

// Two normalisations, both with a reason, because a comparison that flags a build artefact or a random output teaches
// the reader to ignore it:
//   - the footer date, which nav.mjs re-stamps on every build, so it differs between any two trees built on different days
//   - password-generator.html is left out of the population entirely: it generates a password on load, so its output is
//     random by design and no two captures can agree. It is named here rather than silently dropped.
const SKIP = new Map([['password-generator.html', 'generates a random password on load']]);
const CAPTURE = `(() => {
  const shown = (el) => { const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  // The suite navigation block is the same component on every page and it carries the tool count and the related-link
  // list, which belong to the repository's state rather than to what the page computes. It is removed from a clone of
  // the body, matching the footer.suite element the component writes, and it has its own suite (nav --check) that
  // proves the block itself.
  // Hiding them on the live body rather than cloning it: innerText on a detached clone falls back to textContent,
  // which includes the page's own script source, and the first version of this harness compared script text and
  // called it a rendering difference.
  const hidden = [...document.querySelectorAll('.suite, footer.suite, #suite-nav')];
  const saved = hidden.map((el) => el.style.display);
  hidden.forEach((el) => { el.style.display = 'none'; });
  const body = document.body.innerText;
  hidden.forEach((el, i) => { el.style.display = saved[i]; });
  const text = body.replace(/Updated \\d{1,2} [A-Za-z]+ \\d{4}/g, 'Updated <date>');
  const out = { text: text.replace(/\\s+/g, ' ').trim(), areas: {}, inputs: {}, selects: {} };
  document.querySelectorAll('textarea').forEach((t) => { out.areas[t.id || t.name || 'anon'] = t.value; });
  document.querySelectorAll('input').forEach((i, n) => {
    // A page that seeds an input from the clock used to be normalised to '<now>' here. That hid the value and with it
    // the coverage: the clock is pinned now, so the value is deterministic and any page that starts reading the clock
    // again shows up as a difference instead of being papered over.
    if (i.type === 'checkbox' || i.type === 'radio') out.inputs[(i.id || 'anon' + n) + ':checked'] = String(i.checked);
    else out.inputs[i.id || 'anon' + n] = i.value;
  });
  document.querySelectorAll('select').forEach((s) => { out.selects[s.id || 'anon'] = s.value; });
  out.errors = [...document.querySelectorAll('.err, [role=alert]')].filter(shown).map((e) => e.textContent.trim()).filter(Boolean);
  return out;
})()`;

const FILL = `(() => {
  const fire = (el) => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  document.querySelectorAll('input[type=text], input:not([type]), input[inputmode=decimal], input[inputmode=numeric], input[type=number]').forEach((el) => {
    el.value = '1234.56'; fire(el);
  });
  document.querySelectorAll('input[type=checkbox]').forEach((el) => { el.checked = true; fire(el); });
  document.querySelectorAll('select').forEach((el) => { if (el.options.length > 1) { el.selectedIndex = el.options.length - 1; fire(el); } });
  return true;
})()`;

// A harness that cannot reproduce its own capture is worse than none: every difference it reports could be its own
// noise. --selftest captures a few pages twice and requires the two captures to be identical, which is the property the
// comparison rests on.
const SELFTEST_PAGES = ['hospital-bill-check.html', 'household-split.html', 'salary-slip-check.html'];

if (args.includes('--compare')) {
  const [a, b] = args.slice(args.indexOf('--compare') + 1);
  const A = JSON.parse(readFileSync(a, 'utf8'));
  const B = JSON.parse(readFileSync(b, 'utf8'));
  const pages = new Set([...Object.keys(A), ...Object.keys(B)]);
  let differing = 0;
  let compared = 0;
  for (const page of [...pages].sort()) {
    if (!A[page] || !B[page]) { console.log(`MISSING ${page} on ${A[page] ? 'b' : 'a'}`); differing += 1; continue; }
    for (const state of ['load', 'filled']) {
      const x = JSON.stringify(A[page][state]);
      const y = JSON.stringify(B[page][state]);
      compared += 1;
      if (x !== y) {
        differing += 1;
        console.log(`DIFFERS ${page} [${state}]`);
        const xa = A[page][state];
        const ya = B[page][state];
        for (const key of new Set([...Object.keys(xa), ...Object.keys(ya)])) {
          const kx = JSON.stringify(xa[key]);
          const ky = JSON.stringify(ya[key]);
          if (kx !== ky) {
            if (typeof xa[key] === 'string' || typeof ya[key] === 'string') {
              // Point at the first place the two strings part company, rather than dumping both.
              const sx = String(xa[key] ?? '');
              const sy = String(ya[key] ?? '');
              let i = 0;
              while (i < sx.length && i < sy.length && sx[i] === sy[i]) i += 1;
              console.log(`  ${key}: at char ${i}`);
              console.log(`    a: ...${sx.slice(Math.max(0, i - 40), i + 60)}...`);
              console.log(`    b: ...${sy.slice(Math.max(0, i - 40), i + 60)}...`);
            } else {
              console.log(`  ${key}: a=${kx} b=${ky}`);
            }
          }
        }
      }
    }
  }
  console.log(`\nrender-diff: ${compared - differing} of ${compared} page-state(s) identical across ${pages.size} pages`);
  process.exit(differing === 0 ? 0 : 1);
}

const pages = readdirSync(ROOT).filter((f) => f.endsWith('.html')).sort();
// An exclusion has to print with its reason and be counted, or the next reader cannot tell a designed exclusion from
// a page that silently dropped out of the population.
const excluded = [];
for (const [name, why] of SKIP) if (pages.includes(name)) { excluded.push(name); console.log(`render-diff: leaving out ${name} - ${why}`); }
const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0].replace(/^\//, '');
  const file = join(ROOT, name);
  if (!name || !existsSync(file)) { response.writeHead(404); response.end('not here'); return; }
  response.writeHead(200, { 'content-type': name.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
  response.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
// THE CLOCK IS PINNED, AND TO TWO INSTANTS RATHER THAN ONE.
//
// cron-next-runs.html defaults its start field to the current minute and renders the next runs from it, so the
// population selftest failed whenever its two captures straddled a minute boundary - a gate that was green partly on
// when it was started. Pinning one instant would fix the flake and delete the coverage: the page's whole output is a
// function of the clock, so one instant tests one row of its behaviour. Two instants keep both properties, one where
// the next run falls inside the current hour and one where it crosses midnight, so the day rollover is exercised.
//
// The pin covers Date and performance.now, because a page or a library can reach the clock through either. If it
// misses a third route the double capture says so rather than passing: the two captures of the same instant must be
// identical, and the digest printed for each instant is the proof that they are.
const INSTANTS = [
  { iso: '2026-03-10T10:05:00', why: 'a Tuesday morning, next run inside the same hour' },
  { iso: '2026-03-10T23:58:30', why: 'a Tuesday night, next run across midnight' },
];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });

async function newPinnedPage(instant) {
  const p = await browser.newPage();
  await p.setViewport({ width: 390, height: 900, deviceScaleFactor: 1 });
  await p.evaluateOnNewDocument((iso) => {
    const FIXED = new Date(iso).getTime();
    const RealDate = Date;
    function PinnedDate(...a) {
      if (!new.target) return new RealDate(FIXED).toString();
      if (a.length === 0) return new RealDate(FIXED);
      return new RealDate(...a);
    }
    PinnedDate.prototype = RealDate.prototype;
    PinnedDate.now = () => FIXED;
    PinnedDate.parse = RealDate.parse;
    PinnedDate.UTC = RealDate.UTC;
    globalThis.Date = PinnedDate;
    // performance.now() and the timers measure elapsed time, not the date, but a page can still build a wall clock out
    // of them plus a load-time epoch. Freezing the epoch it would build is the part that matters; elapsed time is left
    // alone so nothing that waits on a timer stops working.
    try {
      const realNow = performance.now.bind(performance);
      const loadedAt = realNow();
      Object.defineProperty(performance, 'timeOrigin', { get: () => FIXED });
      performance.now = () => realNow() - loadedAt;
    } catch (e) { /* a frozen timeOrigin is a bonus, not a requirement */ }
  }, instant.iso);
  return p;
}

// A page that remembers what was typed saves it to localStorage, and a second visit then opens FILLED. That is what
// made the selftest report two pages as non-deterministic: the second capture's "load" state was the first capture's
// filled state restored, not a rendering difference. The capture has to mean "a first visit", so storage is cleared
// and the page reloaded before anything is read.
async function freshLoad(page, url) {
  await page.goto(url, { waitUntil: 'load' });
  const cleared = await page.evaluate(() => {
    let n = 0;
    try { n += localStorage.length; localStorage.clear(); } catch (e) { /* storage may be unavailable */ }
    try { n += sessionStorage.length; sessionStorage.clear(); } catch (e) { /* same */ }
    return n;
  });
  if (cleared) await page.reload({ waitUntil: 'load' });
}

async function captureOnce(population, instant) {
  const page = await newPinnedPage(instant);
  const out = {};
  for (const name of population) {
    const errs = [];
    const onErr = (e) => errs.push(String(e).split('\n')[0].slice(0, 100));
    page.on('pageerror', onErr);
    await freshLoad(page, `${origin}/${name}`);
    await new Promise((r) => setTimeout(r, 120));
    const load = await page.evaluate(CAPTURE);
    await page.evaluate(FILL);
    await new Promise((r) => setTimeout(r, 160));
    const filled = await page.evaluate(CAPTURE);
    out[name] = { load: { ...load, pageErrors: errs.slice() }, filled: { ...filled, pageErrors: errs.slice() } };
    page.off('pageerror', onErr);
  }
  await page.close();
  return out;
}

// What the comparison rests on, printed rather than asserted: the digest of everything captured, with page errors left
// out because a console warning is not a rendered difference.
function digest(captured) {
  const clean = {};
  for (const name of Object.keys(captured).sort()) {
    clean[name] = {};
    for (const state of ['load', 'filled']) {
      const { pageErrors, ...rest } = captured[name][state];
      clean[name][state] = rest;
    }
  }
  return createHash('sha256').update(JSON.stringify(clean)).digest('hex');
}

if (args.includes('--selftest')) {
  const population = args.includes('--all') ? pages.filter((f) => !SKIP.has(f)) : SELFTEST_PAGES;
  let diffs = 0;
  let states = 0;
  for (const instant of INSTANTS) {
    const first = await captureOnce(population, instant);
    const second = await captureOnce(population, instant);
    let instantDiffs = 0;
    for (const name of population) {
      for (const state of ['load', 'filled']) {
        states += 1;
        const x = JSON.stringify({ ...first[name][state], pageErrors: undefined });
        const y = JSON.stringify({ ...second[name][state], pageErrors: undefined });
        if (x === y) continue;
        instantDiffs += 1;
        console.log(`FAIL selftest at ${instant.iso}: ${name} [${state}] did not reproduce`);
        // The verdict is not the finding: name what moved, so a defaulted date reads as text differing and a late
        // font or a layout shift reads as a box moving. Without this the next step is a hunt through load order.
        for (const key of new Set([...Object.keys(first[name][state]), ...Object.keys(second[name][state])])) {
          if (key === 'pageErrors') continue;
          const a = first[name][state][key];
          const b = second[name][state][key];
          const ja = JSON.stringify(a);
          const jb = JSON.stringify(b);
          if (ja === jb) continue;
          if (typeof a === 'string' && typeof b === 'string') {
            let i = 0;
            while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
            console.log(`  ${key}: first differs at char ${i} of ${a.length} vs ${b.length}`);
            console.log(`    capture 1: ...${a.slice(Math.max(0, i - 50), i + 70)}...`);
            console.log(`    capture 2: ...${b.slice(Math.max(0, i - 50), i + 70)}...`);
          } else {
            console.log(`  ${key}: capture 1 = ${ja}`);
            console.log(`  ${key}: capture 2 = ${jb}`);
          }
        }
      }
    }
    diffs += instantDiffs;
    console.log(`render-diff: instant ${instant.iso} (${instant.why}) captured ${population.length} pages twice, digest ${digest(first)}${instantDiffs ? `, ${instantDiffs} page-state(s) did NOT reproduce` : ''}`);
  }
  console.log(diffs
    ? `\nrender-diff: ${diffs} page-state(s) did not reproduce across ${INSTANTS.length} pinned instants, so the harness is not deterministic`
    : `\nrender-diff: ${population.length} of ${pages.length} pages captured twice at each of ${INSTANTS.length} pinned instants, ${states} page-states identical${excluded.length ? `; excluded by design: ${excluded.join(', ')}` : ''} - the comparison rests on a harness that repeats itself`);
  process.exit(diffs ? 1 : 0);
}

const out = await captureOnce(pages.filter((f) => !SKIP.has(f)), INSTANTS[0]);
await browser.close();
server.close();
const target = flag('out', '/tmp/render.json');
writeFileSync(target, JSON.stringify(out, null, 1));
console.log(`render-diff: captured ${pages.length} pages at the pinned instant ${INSTANTS[0].iso}, load and filled, into ${target}`);
