// The settlement aggregator: one form, three engines, and the property that makes it safe.
//
// Run:  node tests/agg-page.mjs
// Needs puppeteer-core and a Chrome binary.
//
// The property: for the same inputs, the aggregator's three figures must equal the figures the three pages produce.
// If the aggregator ever computes a line itself, or normalises an input one of the pages does not, these assertions
// fail - which is the whole reason the page is allowed to exist.
import { existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const SHOTS = process.env.SHOT_DIR || '/downloads';

let checks = 0;
const failures = [];
// The denominator of the equality claim: how many figures across how many engines were actually compared. "Every
// figure matches" over three calls is not the same claim as over forty, and the reader cannot tell which they are
// looking at unless the count is printed.
const examined = { figures: 0, engines: new Set(), sets: 0, directions: new Set() };
function ok(condition, label) { checks += 1; if (!condition) failures.push(label); }
function equal(actual, expected, label) { ok(String(actual) === String(expected), `${label}: expected ${expected}, got ${actual}`); }

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });

async function openPage(file, width = 393) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: 900 });
  await page.goto('file://' + join(root, file), { waitUntil: 'load' });
  return page;
}

async function fill(page, values) {
  for (const [id, value] of Object.entries(values)) {
    await page.$eval(`#${id}`, (el, v) => {
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
  }
}

try {
  // Three input sets, because one set could agree by coincidence.
  const SETS = [
    { salary: '60000', divisor: '30', joined: '2021-01-01', left: '2025-12-01', grPerYear: '15', npNotice: '60', npServed: '30', leBalance: '20', leEncashed: '20', leCap: '' },
    { salary: '48750.50', divisor: '26', joined: '2018-03-15', left: '2025-09-14', grPerYear: '15', npNotice: '30', npServed: '12', leBalance: '12.5', leEncashed: '12.5', leCap: '10' },
    { salary: '125000', divisor: '31', joined: '2015-06-01', left: '2026-01-15', grPerYear: '30', npNotice: '90', npServed: '90', leBalance: '0', leEncashed: '0', leCap: '' },
  ];

  for (const [index, set] of SETS.entries()) {
    const agg = await openPage('settlement-lines.html');
    await fill(agg, set);
    const got = {
      gratuity: await agg.$eval('#grAmount', (el) => el.textContent.trim()),
      leave: await agg.$eval('#leAmount', (el) => el.textContent.trim()),
      notice: await agg.$eval('#npAmount', (el) => el.textContent.trim()),
    };
    // The notice card is exclusive by construction: one direction shown, the other not rendered at all.
    ok(await agg.$eval('#npoOut', (el) => el.hidden), `set ${index + 1}: in the recovery direction the notice-pay line is not shown`);
    ok(!(await agg.$eval('#npOut', (el) => el.hidden)), `set ${index + 1}: in the recovery direction the recovery line is shown`);

    // Each figure, from the page that owns it, on the same inputs.
    const grPage = await openPage('gratuity-check.html');
    await fill(grPage, { salary: set.salary, joined: set.joined, left: set.left, perYear: set.grPerYear, divisor: set.divisor, letter: '' });
    const grOwn = await grPage.$eval('#verdictAmount', (el) => el.textContent.trim());
    equal(got.gratuity, grOwn, `set ${index + 1}: gratuity equals the gratuity page`);
    examined.figures += 2; examined.engines.add('gratuity');

    const npPage = await openPage('notice-period-recovery.html');
    await fill(npPage, { salary: set.salary, notice: set.npNotice, served: set.npServed, divisor: set.divisor, letter: '' });
    const npOwn = await npPage.$eval('#verdictAmount', (el) => el.textContent.trim());
    equal(got.notice, npOwn, `set ${index + 1}: notice equals the notice page`);
    examined.figures += 2; examined.engines.add('notice recovery'); examined.directions.add('recovery');

    // The other direction, in the same card, on the same days. Set through the same input/change path fill() uses:
    // a real mouse click cannot be used here, because this tab is in the background and puppeteer's stability check
    // waits on animation frames that a background tab never runs, so the click hangs rather than failing.
    await agg.$eval('#npDirOwed', (el) => { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); });
    const gotOwed = await agg.$eval('#npoAmount', (el) => el.textContent.trim());
    // The sentence under the figure flips its vocabulary with the direction too. The field says the employer GAVE
    // the notice; a sentence under it saying the days "were not served" would put the employee's word back inside
    // the direction where the employee is the one owed.
    const owedWhy = await agg.$eval('#npoWhy', (el) => el.textContent);
    const owedZero = gotOwed.replace(/[₹,\s]/g, '') === '0.00';
    if (!owedZero) {
      ok(/were not given/.test(owedWhy), `set ${index + 1}: the owed sentence says the notice was not given (${owedWhy})`);
      ok(!/served/i.test(owedWhy), `set ${index + 1}: and it does not use the employee's word for it (${owedWhy})`);
    } else {
      // Nothing is owed because the days were served, so that branch is right to say served.
      ok(/were served/.test(owedWhy), `set ${index + 1}: with nothing owed the sentence says the days were served (${owedWhy})`);
    }
    // The sweep, not a list: every piece of text in the card whose meaning flips with the direction, checked as a
    // whole. The choice block is excluded because it names both directions by design.
    const sweep = async () => agg.evaluate(() => {
      const card = document.getElementById('noticeCard').cloneNode(true);
      const fs = card.querySelector('fieldset'); if (fs) fs.remove();
      // A clone is not laid out, so the hidden attribute stops hiding anything: drop those nodes explicitly, or the
      // sweep reads the line the reader cannot see.
      card.querySelectorAll('[hidden]').forEach((el) => el.remove());
      const holder = document.createElement('div'); holder.appendChild(card);
      return holder.innerText;
    });
    const owedWords = await sweep();
    ok(!/recover/i.test(owedWords), `set ${index + 1}: no recovery wording anywhere in the owed card (${(owedWords.match(/[^.]*recover[^.]*\./i) || [''])[0].trim()})`);
    await agg.$eval('#npDirRecovers', (el) => { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); });
    const recoveryWords = await sweep();
    ok(!/owed|given|credit/i.test(recoveryWords), `set ${index + 1}: no owed wording anywhere in the recovery card (${(recoveryWords.match(/[^.]*(owed|given|credit)[^.]*\./i) || [''])[0].trim()})`);
    await agg.$eval('#npDirOwed', (el) => { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); });
    const recoverWhy = await agg.$eval('#npWhy', (el) => el.textContent);
    ok(!/given/i.test(recoverWhy), `set ${index + 1}: the recovery sentence does not use the employer's word (${recoverWhy})`);
    ok(await agg.$eval('#npOut', (el) => el.hidden), `set ${index + 1}: in the owed direction the recovery line is not shown`);
    ok(!(await agg.$eval('#npoOut', (el) => el.hidden)), `set ${index + 1}: in the owed direction the notice-pay line is shown`);

    const npoPage = await openPage('notice-payout.html');
    await fill(npoPage, { salary: set.salary, notice: set.npNotice, served: set.npServed, divisor: set.divisor, letter: '' });
    const npoOwn = await npoPage.$eval('#verdictAmount', (el) => el.textContent.trim());
    equal(gotOwed, npoOwn, `set ${index + 1}: notice pay equals the notice-pay page`);
    examined.figures += 2; examined.engines.add('notice pay'); examined.directions.add('owed');

    const lePage = await openPage('leave-encashment.html');
    await fill(lePage, { balance: set.leBalance, encashed: set.leEncashed, salary: set.salary, divisor: set.divisor, cap: set.leCap, letter: '' });
    const leOwn = await lePage.$eval('#verdictAmount', (el) => el.textContent.trim());
    equal(got.leave, leOwn, `set ${index + 1}: leave equals the leave page`);
    examined.figures += 2; examined.engines.add('leave encashment');
    examined.sets += 1;

    // The divisor each line used is printed on the line, not only in the shared form. Only the lines on screen count.
    const why = await agg.evaluate(() => ['grWhy', 'npWhy', 'npoWhy', 'leWhy']
      .map((id) => document.getElementById(id))
      .filter((el) => !el.closest('[hidden]'))
      .map((el) => el.textContent));
    ok(why.length === 3, `set ${index + 1}: three lines are on screen, not four (${why.length})`);
    ok(why.every((text) => text.includes('Divisor: ' + set.divisor + ' days in the month')), `set ${index + 1}: every line on screen prints the divisor it used (${JSON.stringify(why)})`);

    await agg.close(); await grPage.close(); await npPage.close(); await npoPage.close(); await lePage.close();
  }

  // The defect this page had: on the worked example the recovery and the notice pay both came to 60,000.00, printed
  // side by side with opposite meanings. The amount must now appear once, and the shared field must be entered once.
  const dup = await openPage('settlement-lines.html');
  const recoverText = await dup.evaluate(() => document.body.innerText);
  const collisions = (recoverText.match(/60,000\.00/g) || []).length;
  ok(collisions === 1, `the worked example's notice amount appears once on the page, not twice (${collisions})`);
  ok((recoverText.match(/Notice actually served/g) || []).length === 1, 'the days served are entered once, not once per direction');
  ok(await dup.evaluate(() => document.getElementById('npoServed') === null), 'the second copy of the days-served field is gone');
  await dup.$eval('#npDirOwed', (el) => { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); });
  const owedText = await dup.evaluate(() => document.body.innerText);
  const owedCollisions = (owedText.match(/60,000\.00/g) || []).length;
  ok(owedCollisions === 1, `in the owed direction the amount also appears once (${owedCollisions})`);
  ok(owedText.includes('Notice pay the letter credits'), 'the letter field is relabelled for the direction on screen');
  ok(!owedText.includes('Notice recovery the letter states'), "and the other direction's label is gone");
  // Every field whose meaning flips with the direction must flip its label with it. The letter field flipped and the
  // served field did not, which left a reader in the owed direction typing into a label written for the other one.
  equal(await dup.$eval('#npServedLabel', (el) => el.textContent.trim()), 'Notice the employer gave (days, half days fine)', 'the served field is relabelled for the owed direction');
  ok(!owedText.includes('Notice actually served'), "and the recovery direction's served label is gone");
  await dup.$eval('#npDirRecovers', (el) => { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); });
  equal(await dup.$eval('#npServedLabel', (el) => el.textContent.trim()), 'Notice actually served (days, half days fine)', 'and back to the recovery wording in the recovery direction');
  // The sweep excludes the choice block, because that block names both directions by design. An exclusion without
  // its own assertion is a region that can grow silently: a third option or a hint line added later would sit inside
  // it and the sweep would never look. So the excluded region is pinned to a known shape.
  const choice = await dup.evaluate(() => {
    const fs = document.querySelector('#noticeCard fieldset');
    const labels = [...fs.querySelectorAll('label')].map((el) => el.textContent.trim());
    const legend = fs.querySelector('legend');
    const strays = [...fs.children]
      .filter((el) => !['LEGEND', 'LABEL', 'INPUT'].includes(el.tagName))
      .map((el) => el.textContent.trim());
    let residual = fs.innerText;
    labels.forEach((t) => { residual = residual.split(t).join(' '); });
    if (legend) residual = residual.split(legend.textContent.trim()).join(' ');
    return { options: [...fs.querySelectorAll('input[name=npDir]')].map((el) => el.value), labels, legend: legend ? legend.textContent.trim() : '', strays, residual };
  });
  equal(choice.options.join(','), 'recovers,owed', 'the choice block carries exactly two directions, in a fixed order');
  equal(choice.labels.length, 2, 'and exactly two labels');
  ok(choice.legend.length > 0, 'with a legend that asks the question');
  ok(choice.strays.length === 0, `and nothing else in it (${JSON.stringify(choice.strays)})`);
  ok(!/recover|owed|given|credit/i.test(choice.residual), `no direction wording sits outside the two labels (${choice.residual.trim().slice(0, 120)})`);
  await dup.close();

  // The page's own shape.
  const page = await openPage('settlement-lines.html');
  const text = await page.evaluate(() => document.body.innerText);
  ok(text.includes('does not add them together'), 'the page says it does not total the lines');
  ok(text.includes('There is no total on this page'), 'and says it where the figures are, not only in a document');
  ok(text.includes('a number you could mistake for your settlement'), 'the reason is stated in the page\'s own voice');
  ok(text.includes('computes nothing of its own'), 'the page says it computes nothing of its own');
  ok(text.includes('until it closes or you clear them'), 'the storage note carries both halves of the promise');
  ok(!text.includes('undefined') && !text.includes('NaN'), 'no undefined or NaN reached the page');

  // Clearing puts the worked example back.
  await fill(page, { salary: '99000' });
  await page.click('#clearSaved');
  equal(await page.$eval('#salary', (el) => el.value), '60000', 'clear puts the worked example back');

  for (const width of [320, 393, 900]) {
    await page.setViewport({ width, height: 900 });
    await page.reload({ waitUntil: 'load' });
    const metrics = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    ok(metrics.sw <= metrics.cw, `no sideways scroll at ${width}px (${metrics.sw} > ${metrics.cw})`);
    if (width !== 900) {
      if (!existsSync(SHOTS)) mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: join(SHOTS, `settlement-lines-${width}.png`), fullPage: true });
    }
  }
} finally {
  await browser.close();
}

console.log(`agg-page: compared ${examined.figures} figures across ${examined.engines.size} engines (${[...examined.engines].join(', ')}) in ${examined.directions.size} directions (${[...examined.directions].join(', ')}) over ${examined.sets} input sets`);
ok(examined.figures >= 24, `the equality claim has a denominator (${examined.figures} figures)`);
ok(examined.engines.size === 4, `all four engines were compared (${examined.engines.size})`);
ok(examined.directions.size === 2, `both notice directions were compared (${examined.directions.size})`);
ok(examined.sets === 3, `all three input sets were compared (${examined.sets})`);

if (failures.length) {
  console.error(`agg-page: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`agg-page: ${checks} checks passed`);
