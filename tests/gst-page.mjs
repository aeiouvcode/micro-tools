// The GST page's rates against the law, not against its own copy.
//
// Run:  node tests/gst-page.mjs
// Needs puppeteer-core and a Chrome binary.
//
// The page offered 0.25/3/5/12/18/28 until this gate existed: the 2017 schedules, presented as
// "all real slabs". The 56th GST Council replaced the 12% and 28% general slabs with a 5% merit and
// an 18% standard rate from 22 September 2025, and tobacco moved from 28% to 40% on the retail sale
// price from 1 February 2026. The expected slab list below is written out here from those decisions,
// so it cannot drift with the page.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = join(here, '..', 'gst-calculator.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const html = readFileSync(PAGE);

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0];
  if (name === '/gst-calculator.html') {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(html);
    return;
  }
  response.writeHead(404, { 'content-type': 'text/plain' });
  response.end('not here');
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 393, height: 900 });

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return true; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
  return false;
};

await page.goto(`${origin}/gst-calculator.html`, { waitUntil: 'load' });

// ---- the slabs on offer are the ones in force ---------------------------------------------------
const slabs = await page.evaluate(() => Array.from(document.querySelectorAll('#slabs button')).map((b) => b.textContent.trim()));
const WANTED = ['0.25%', '3%', '5%', '18%', '40%'];
check('the slabs offered are exactly the rates in force: 0.25, 3, 5, 18, 40', JSON.stringify(slabs) === JSON.stringify(WANTED), { got: slabs, want: WANTED });
check('the abolished 12% and 28% slabs are not offered', !slabs.includes('12%') && !slabs.includes('28%'), slabs);

// ---- the page says when those rates took effect -------------------------------------------------
const copy = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
check('the copy dates the two-rate structure to 22 September 2025', /22 September 2025/.test(copy), copy.slice(0, 200));
check('the copy dates the tobacco move to 40% to 1 February 2026', /1 February 2026/.test(copy), copy.slice(0, 200));
check('the copy names the demerit goods rather than only the rate', /pan masala/i.test(copy) && /motorcycle/i.test(copy), copy.slice(0, 200));

// ---- and the arithmetic on the rate a reader is most likely to use ------------------------------
const tax = async (rateLabel, amount) => page.evaluate((label, amt) => {
  const button = Array.from(document.querySelectorAll('#slabs button')).find((b) => b.textContent.trim() === label);
  if (!button) return { error: 'no slab button ' + label };
  button.click();
  const field = document.getElementById('amt');
  field.value = amt;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  return {
    base: document.getElementById('base').textContent.trim(),
    tax: document.getElementById('tax').textContent.trim(),
    total: document.getElementById('total').textContent.trim(),
  };
}, rateLabel, amount);

const eighteen = await tax('18%', '10000');
check('18% on 10,000 is 1,800 tax and 11,800 total, by hand', /1,800\.00/.test(eighteen.tax) && /11,800\.00/.test(eighteen.total), eighteen);
const forty = await tax('40%', '10000');
check('40% on 10,000 is 4,000 tax and 14,000 total, by hand', /4,000\.00/.test(forty.tax) && /14,000\.00/.test(forty.total), forty);
const precious = await tax('3%', '100000');
check('3% on 1,00,000 is 3,000 tax, by hand', /3,000\.00/.test(precious.tax), precious);

await browser.close();
server.close();
console.log(fails === 0 ? '\nall GST page checks passed' : `\n${fails} GST page checks failed`);
process.exit(fails === 0 ? 0 : 1);
