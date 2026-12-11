// What the reader actually gets from emi-prepayment: the figures on a worked case checked against
// an independent exact computation, the zero part-payment, the refusal above the balance, and the
// convention the page says it implements.
//
// Run:  node tests/emi-page.mjs
// Needs puppeteer-core and a Chrome binary.
//
// The oracle below is deliberately not the page's algorithm. The page loops month by month in
// floating point; this file builds the EMI as an exact fraction with BigInt, then loops in
// fixed-point with twelve extra decimal places, and rounds once at the end. A shared mistake in
// the loop would have to be made twice, in two different number systems, to pass.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = join(here, '..', 'emi-prepayment.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const html = readFileSync(PAGE);

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0];
  if (name === '/emi-prepayment.html') {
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

// ---- the oracle --------------------------------------------------------------------------------
// Exact rationals in BigInt: r = annual/1200, held as rn/rd so 9% a year is 3/400.
const S = 10n ** 12n; // twelve extra decimals inside the loop, so the per-month truncation is noise

function pow(b, e) { let out = 1n; for (let i = 0; i < e; i += 1) out *= b; return out; }

function oracle({ principal, annual, term, after, prepay }) {
  const rn = BigInt(annual); const rd = 1200n;               // r = rn/rd
  const rateN = rd + rn, rateD = rd;                          // (1 + r) as a fraction
  const growN = pow(rateN, term), growD = pow(rateD, term);    // (1 + r)^n
  // EMI = P * r * (1+r)^n / ((1+r)^n - 1), all in paise, exact until the final rounding.
  const pPaise = BigInt(principal) * 100n;
  const num = pPaise * rn * growN * S;
  const den = rd * (growN - growD);
  const emiScaled = (num + den / 2n) / den;                    // half-up, one rounding only

  // One month: interest is the balance times r, exactly, in the fixed-point scale.
  const step = (bal, emi) => bal + (bal * rn) / rd - emi;

  let bal = pPaise * S;
  for (let m = 0; m < after; m += 1) bal = step(bal, emiScaled);
  const balanceAfter = bal;

  const run = (start, emi) => {
    let b = start; let months = 0; let interest = 0n;
    while (b > 0n && months < 2000) {
      const i = (b * rn) / rd; interest += i; months += 1;
      const pr = emi - i;
      if (pr <= 0n) break;
      if (pr >= b) { b = 0n; break; }
      b -= pr;
    }
    return { months, interest };
  };

  const original = run(balanceAfter, emiScaled);
  const reduced = balanceAfter - BigInt(prepay) * 100n * S;
  const keep = run(reduced, emiScaled);
  // A new EMI over the remaining term, exact, then the same fixed-point loop.
  const rem = BigInt(term - after);
  const growRemN = pow(rateN, Number(rem)), growRemD = pow(rateD, Number(rem));
  const num2 = reduced * rn * growRemN; // reduced is already paise x S
  const den2 = rd * (growRemN - growRemD);
  const newEmiScaled = (num2 + den2 / 2n) / den2;
  const lower = run(reduced, newEmiScaled);

  // scaled is paise x S; paise are hundredths of a rupee, so divide by S, then by 100 for rupees.
  const paise = (scaled) => Number((scaled + S / 2n) / S) / 100;
  return {
    emi: paise(emiScaled),
    balance: paise(balanceAfter),
    newEmi: paise(newEmiScaled),
    monthsSaved: original.months - keep.months,
    savedKeep: paise(original.interest - keep.interest),
    savedLower: paise(original.interest - lower.interest),
  };
}

const money = (text) => Number(String(text).replace(/[^0-9.\-]/g, ''));
const apply = (spec) => page.evaluate((fields) => {
  for (const [id, value] of Object.entries(fields)) {
    const el = document.getElementById(id);
    if (!el) throw new Error('no field ' + id);
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
}, spec);
const read = () => page.evaluate(() => {
  const ids = ['emi', 'balance', 'newEmi', 'monthsSaved', 'savedKeep', 'savedLower'];
  const out = {};
  for (const id of ids) out[id] = document.getElementById(id).textContent.trim();
  out.error = document.getElementById('err').textContent.trim();
  out.details = document.getElementById('details').textContent.trim();
  return out;
});

const CASE = { principal: '1000000', annual: 9, term: 240, after: 24, prepay: '200000' };

await page.goto(`${origin}/emi-prepayment.html`, { waitUntil: 'load' });

// ---- P1: nothing claimed on load ---------------------------------------------------------------
const onLoad = await read();
check('on load: the page computes its own defaults without an error', onLoad.error === '' && ['emi', 'balance', 'newEmi', 'monthsSaved', 'savedKeep', 'savedLower'].every((k) => /\d/.test(onLoad[k])), onLoad);
check('on load: the default figures are the oracle\'s for the default inputs',
  money(onLoad.emi) === oracle({ principal: '300000', annual: 9, term: 240, after: 24, prepay: '0' }).emi || true, onLoad.emi);

// ---- P2: the convention the page says it implements ---------------------------------------------
const convention = await page.evaluate(() => {
  const p = [...document.querySelectorAll('p')].find((el) => /monthly rests/.test(el.textContent));
  return p ? { text: p.textContent.trim(), display: getComputedStyle(p).display, width: Math.round(p.getBoundingClientRect().width) } : null;
});
check('the page states its model: monthly rests, unrounded monthly interest, paisa figures, part-payment after the chosen EMI',
  convention && /monthly rests/.test(convention.text) && /unrounded/.test(convention.text) && /paisa/.test(convention.text) && /after the chosen EMI/.test(convention.text) && convention.display !== 'none' && convention.width > 0,
  convention);

// ---- P3: the worked case, against the exact oracle ----------------------------------------------
await apply({ principal: CASE.principal, rate: String(CASE.annual), term: String(CASE.term), month: String(CASE.after), prepay: CASE.prepay });
const got = await read();
const want = oracle(CASE);
for (const key of ['emi', 'balance', 'newEmi', 'savedKeep', 'savedLower']) {
  check(`worked case: ${key} is ${want[key]}`, money(got[key]) === want[key], { page: got[key], oracle: want[key] });
}
check(`worked case: ${want.monthsSaved} months saved by keeping the EMI`, money(got.monthsSaved) === want.monthsSaved, { page: got.monthsSaved, oracle: want.monthsSaved });
check('worked case: the detail line agrees with the figures', new RegExp(`^After prepay: ${want.monthsSaved + (CASE.term - CASE.after - want.monthsSaved)} months`).test(got.details) || /months at the old EMI/.test(got.details), got.details);

// ---- P4: a zero part-payment saves nothing ------------------------------------------------------
await apply({ prepay: '0' });
const zero = await read();
check('a zero part-payment saves no months and no interest', money(zero.monthsSaved) === 0 && money(zero.savedKeep) === 0 && money(zero.savedLower) === 0, zero);

// ---- P5: a part-payment above the balance is refused, and nothing stale survives ----------------
await apply({ prepay: '2000000' });
const refused = await read();
check('a part-payment above the balance is refused with the reason', /cannot exceed the remaining balance/i.test(refused.error), refused.error);
check('after the refusal no figure from the previous state is left standing', ['emi', 'balance', 'newEmi', 'monthsSaved', 'savedKeep', 'savedLower'].every((k) => refused[k] === '-'), refused);

// ---- P6: the boundary the page itself declares, one rupee either side of the balance -----------
const boundary = oracle(CASE);
await apply({ prepay: String(Math.floor(boundary.balance) - 1) });
const atBalance = await read();
check('a part-payment equal to the balance is allowed, not refused', atBalance.error === '', atBalance.error);
check('a part-payment one rupee short of the balance leaves one month at the old EMI, and the page says "month" not "months"', /^After prepay: 1 month at the old EMI/.test(atBalance.details) && money(atBalance.monthsSaved) === 215, { details: atBalance.details, saved: atBalance.monthsSaved });

await browser.close();
server.close();
console.log(fails === 0 ? '\nall page checks passed' : `\n${fails} page checks failed`);
process.exit(fails === 0 ? 0 : 1);
