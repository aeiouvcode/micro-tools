// The rent receipt and HRA claim page, driven as a reader drives it.
//
// Run:  node tests/rh-page.mjs
// Needs puppeteer-core and a Chrome binary.
//
// Assertions are on RENDERED text, not source: the suite has shipped a page that displayed a literal \u20B9 to every
// reader while its source looked right, and a source-level check passed on it. The widths are checked because a money
// page that hides its figure under 430px passed every value assertion it had.
import { existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'file://' + join(root, 'rent-receipt-hra-check.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const SHOTS = process.env.SHOT_DIR || '/downloads';

let checks = 0;
const failures = [];
function ok(condition, label) {
  checks += 1;
  if (!condition) failures.push(label);
}
function equal(actual, expected, label) {
  ok(String(actual) === String(expected), `${label}: expected ${expected}, got ${actual}`);
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 393, height: 900 });
  await page.goto(PAGE, { waitUntil: 'load' });

  // The page must carry the refusal in the reader's own view of it, not only in a comment.
  const text = await page.evaluate(() => document.body.innerText);
  ok(text.includes('It computes the claim the rules allow. It does not make a receipt exist.'), 'the refusal a tenant needs is on the page');
  ok(!text.includes('\\u20B9'), 'no literal escape sequence is displayed');
  ok(!text.includes('undefined'), 'no undefined reached the page');
  ok(!text.includes('NaN'), 'no NaN reached the page');

  // Before any figures, the verdict is an instruction rather than a zero that reads like an answer.
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '-', 'empty state shows no figure');

  async function fill(values) {
    for (const [id, value] of Object.entries(values)) {
      await page.$eval(`#${id}`, (el, v) => {
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, value);
    }
  }

  // The pre-registered case: 50,000 / 20,000 / 18,000, metro, 10%, receipts 1,80,000.
  await fill({ basic: '50000', hra: '20000', rent: '18000', months: '12', floor: '10', capChoice: 'metro', receipts: '180000' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹1,56,000.00', 'exemption on the pre-registered case');
  equal(await page.$$eval('.line', (els) => els.length), 3, 'three limb rows');
  equal(await page.$$eval('.line.limits', (els) => els.length), 1, 'exactly one limb marked as limiting');
  equal(await page.$eval('.line.limits .head span', (el) => el.textContent.trim()), 'the rent you paid, less the floor on basic', 'the limiting limb is the rent one');
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('Limited by the rent you paid'), 'the verdict names the limb in words');
  ok((await page.$eval('#receiptsLine', (el) => el.textContent)).includes('₹36,000.00'), 'the receipt shortfall is stated as an amount');

  const statement = await page.$eval('#statement', (el) => el.value);
  ok(statement.includes('Exemption claimed: ₹1,56,000.00'), 'statement carries the exemption');
  ok(statement.includes('floor 10% of basic'), 'statement prints the floor it used');
  ok(statement.includes('cap 50% of basic (one of the eight cities in rule 279)'), 'statement prints the cap it used and which one');
  ok(statement.includes('Cap used: 50 per cent, the rate for the eight cities in rule 279'), 'the statement names the list the cap came from');
  ok(statement.includes('Shortfall not evidenced by a receipt: ₹36,000.00'), 'statement carries the shortfall');

  // The cap is chosen, never inferred: switching to the non-metro cap moves the cap limb and says so.
  await fill({ capChoice: 'other' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹1,56,000.00', 'non-metro cap leaves the answer where it was');
  // The cap the figure used, and what the other cap gives. A reader who picks the wrong city list gets a figure that is
  // too high, and the rent limb can mask it, so the page shows the other answer rather than leaving it to be discovered.
  await fill({ basic: '50000', hra: '40000', rent: '60000', months: '12', floor: '10', capChoice: 'other' });
  const capLine = await page.$eval('#capLine', (el) => el.textContent);
  ok(capLine.includes('the 40 per cent cap'), 'the cap line names which cap the figure used');
  ok(capLine.includes('\u20b93,00,000.00'), 'the cap line shows what the other cap would give');
  ok(capLine.includes('\u20b960,000.00'), 'the cap line states the difference in rupees');
  ok(capLine.includes('Check your city against the list above'), 'the cap line sends the reader to the city list');
  // The page does not know the reader's city, so no label may say "your city": that would reassert the assumption the
  // cap line just told the reader to check.
  const bodyText = await page.evaluate(() => document.body.innerText);
  // A PHRASE check, not proof that no label assumes a city: it catches "for your city" and would not catch "for your
  // town", "for where you live", or a label that names a city outright. Recorded as what it is so it does not become a
  // claim of coverage it cannot support.
  ok(!/for your city/i.test(bodyText), 'the phrase "for your city" is absent (a phrase check, not proof that no label assumes a city)');
  ok(/the 40 per cent cap on basic you selected/.test(bodyText), 'the cap label names the percentage and says it was selected');
  // Restore the state the assertions below expect: the non-metro cap, on the original figures.
  await fill({ basic: '50000', hra: '20000', rent: '18000', months: '12', floor: '10', capChoice: 'other' });

  const otherStatement = await page.$eval('#statement', (el) => el.value);
  ok(otherStatement.includes('cap 40% of basic (any other place)'), 'statement follows the chosen cap');

  // A rent equal to the floor gives zero, and the page says zero rather than nothing.
  await fill({ rent: '5000', receipts: '' });
  equal(await page.$eval('#verdictAmount', (el) => el.textContent.trim()), '₹0.00', 'zero is stated as zero');
  ok((await page.$eval('#receiptsLine', (el) => el.textContent)).includes('not evidenced'), 'no receipts says so');

  // A tie names both limbs.
  await fill({ rent: '18000', hra: '13000', receipts: '216000' });
  ok((await page.$eval('#verdictWhich', (el) => el.textContent)).includes('Two limbs tie'), 'a tie is named as a tie');

  // The statement must be VISIBLE whole, not merely present. A clipped box passed every value assertion here once:
  // the text was all in the textarea's value, and four lines of fifteen were on screen. A gate that reads the value
  // cannot see that, so this one reads the rendered box against its own content.
  {
    const fit = await page.evaluate(() => {
      const el = document.getElementById('statement');
      return { scroll: el.scrollHeight, client: el.clientHeight, lines: el.value.split('\n').length };
    });
    ok(fit.scroll <= fit.client + 8, `the whole statement is visible, not clipped (content ${fit.scroll}px in a ${fit.client}px box over ${fit.lines} lines)`);
  }

  // Widths: the page must not scroll sideways at any of the three, and the figure must stay visible.
  for (const width of [320, 393, 900]) {
    await page.setViewport({ width, height: 900 });
    await page.reload({ waitUntil: 'load' });
    await fill({ basic: '50000', hra: '20000', rent: '18000', months: '12', floor: '10', capChoice: 'metro', receipts: '180000' });
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    ok(metrics.scrollWidth <= metrics.clientWidth, `no sideways scroll at ${width}px (${metrics.scrollWidth} > ${metrics.clientWidth})`);
    const visible = await page.evaluate(() => {
      const el = document.getElementById('verdictAmount');
      const box = el.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    });
    ok(visible, `the exemption figure is visible at ${width}px`);
    if (width !== 900) {
      if (!existsSync(SHOTS)) mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: join(SHOTS, `rent-hra-${width}.png`), fullPage: true });
    }
  }
} finally {
  await browser.close();
}

if (failures.length) {
  console.error(`rh-page: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`rh-page: ${checks} checks passed`);
