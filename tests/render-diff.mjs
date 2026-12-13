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
    // A page that seeds an input with the current time differs between any two captures taken a minute apart.
    if (i.id === 'start' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(i.value)) { out.inputs['start'] = '<now>'; return; }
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
for (const [name, why] of SKIP) if (pages.includes(name)) console.log(`render-diff: leaving out ${name} - ${why}`);
const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0].replace(/^\//, '');
  const file = join(ROOT, name);
  if (!name || !existsSync(file)) { response.writeHead(404); response.end('not here'); return; }
  response.writeHead(200, { 'content-type': name.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
  response.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 900, deviceScaleFactor: 1 });

const out = {};
const population = args.includes('--selftest') ? SELFTEST_PAGES : pages.filter((f) => !SKIP.has(f));
for (const name of population) {
  const errs = [];
  const onErr = (e) => errs.push(String(e).split('\n')[0].slice(0, 100));
  page.on('pageerror', onErr);
  await page.goto(`${origin}/${name}`, { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 120));
  const load = await page.evaluate(CAPTURE);
  await page.evaluate(FILL);
  await new Promise((r) => setTimeout(r, 160));
  const filled = await page.evaluate(CAPTURE);
  out[name] = { load: { ...load, pageErrors: errs.slice() }, filled: { ...filled, pageErrors: errs.slice() } };
  page.off('pageerror', onErr);
}
if (args.includes('--selftest')) {
  const first = JSON.parse(JSON.stringify(out));
  const second = {};
  for (const name of population) {
    await page.goto(`${origin}/${name}`, { waitUntil: 'load' });
    await new Promise((r) => setTimeout(r, 120));
    const load = await page.evaluate(CAPTURE);
    await page.evaluate(FILL);
    await new Promise((r) => setTimeout(r, 160));
    const filled = await page.evaluate(CAPTURE);
    second[name] = { load, filled };
  }
  let diffs = 0;
  for (const name of population) {
    for (const state of ['load', 'filled']) {
      const x = JSON.stringify({ ...first[name][state], pageErrors: undefined });
      const y = JSON.stringify({ ...second[name][state], pageErrors: undefined });
      if (x !== y) { diffs += 1; console.log(`FAIL selftest: ${name} [${state}] did not reproduce`); }
    }
  }
  console.log(diffs ? `\nrender-diff: ${diffs} page-state(s) did not reproduce, so the harness is not deterministic`
    : `\nrender-diff: ${population.length} pages captured twice, every page-state identical - the comparison rests on a harness that repeats itself`);
  process.exit(diffs ? 1 : 0);
}

await browser.close();
server.close();
const target = flag('out', '/tmp/render.json');
writeFileSync(target, JSON.stringify(out, null, 1));
console.log(`render-diff: captured ${pages.length} pages, load and filled, into ${target}`);
