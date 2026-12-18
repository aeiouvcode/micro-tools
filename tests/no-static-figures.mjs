// Any figure in rendered copy that the page did not compute from the current inputs is a defect.
//
// Run:  node tests/no-static-figures.mjs
//       node tests/no-static-figures.mjs --report    print the static tokens with their context
//
// Why this exists: on 16 December the loan page told a reader with a 90-lakh 30-year loan that the rounding
// was "41,822 is really 41,822.008" - the ICICI worked example's EMI, hardcoded into a paragraph that renders
// under every loan anyone types. It was right on exactly one input and wrong on the rest. Earlier the same
// night the critic drove the gratuity page and hit a bullet written before the pro-rata work landed. Reading
// the diff does not catch this class; rendering the page with an input that is unlike the example does.
//
// The instrument compares two renders of the same page with deliberately different inputs. A number that
// survives both is not a function of the inputs: it is either a constant of the rule (the 26 divisor, the 15
// days, a date, a section number) or an example that leaked into copy. Every surviving token must be listed
// below with the reason it is allowed to be static. A new one fails the run, and the person who added it has
// to say in this file why it does not change with the reader's figures.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const REPORT = process.argv.includes('--report');

const server = createServer((request, response) => {
  const name = String(request.url || '/').split('?')[0].replace(/^\//, '');
  const file = join(ROOT, name);
  if (!name || !existsSync(file)) { response.writeHead(404, { 'content-type': 'text/plain' }); response.end('not here'); return; }
  response.writeHead(200, { 'content-type': name.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
  response.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

// Two profiles per page, chosen to be unlike each other and unlike the page's own example: different term,
// different rate, different salary, different dates, and for gratuity a different employment class.
const PAGES = [
  {
    page: 'loan-schedule-check.html',
    // The region the render function writes. The notes below it quote a published worked example on purpose,
    // so they are provenance rather than computed copy and are out of scope: they must not change with inputs.
    live: ['#verdict', '#figlabel', '#figure', '#headline', '#meta', '#rowsStated', '#rowsComputed', '#difference', 'textarea'],
    branches: [
      // Two loans that both fail to close. The first version of this suite compared one does-not-close loan with
      // one that matched, so the sentence only the does-not-close branch prints never appeared in both renders and
      // a hardcoded example inside it passed. Branches are compared within themselves for that reason.
      { name: 'does not close', expect: /DOES NOT CLOSE/,
        a: { principal: '9000000', rate: '9.5', months: '360', emi: '75675', year: '2', stated: '1800000' },
        b: { principal: '3000000', rate: '8.2', months: '180', emi: '27000', year: '1', stated: '400000' } },
      // The two differ in term as well as figures, so the rounding allowance - a rupee on each row of the
      // year being compared - is 12.01 on one and 6.01 on the other. A shared allowance would have survived
      // both renders and this suite would have called a computed figure a constant.
      { name: 'differs', expect: /DIFFERS/,
        a: { principal: '2500000', rate: '8.6', months: '240', emi: '21854.07', year: '1', stated: '250000' },
        b: { principal: '600000', rate: '11', months: '6', emi: '103500', year: '1', stated: '5000' } },
      { name: 'no figure yet', expect: /NO FIGURE/,
        a: { principal: '2500000', rate: '8.6', months: '240', emi: '21854.07', year: '1', stated: '' },
        b: { principal: '1200000', rate: '9.1', months: '120', emi: '15266.12', year: '1', stated: '' } }
    ]
  },
  {
    page: 'gratuity-check.html',
    live: ['#verdict', '#verdictLead', '#verdictAmount', '#verdictWhich', '#proRataLine', '#basisLine', '#letterLine', '#years', 'textarea'],
    branches: [
      { name: 'ordinary class', expect: /./,
        a: { salary: '26000', joined: '2015-01-01', left: '2020-01-01', divisor: '26', perYear: '15', class: 'ordinary' },
        b: { salary: '41000', joined: '2012-06-15', left: '2026-03-31', divisor: '26', perYear: '15', class: 'ordinary' } },
      { name: 'pro rata class', expect: /pro rata|pro-rata/i,
        a: { salary: '26000', joined: '2015-01-01', left: '2020-01-01', divisor: '26', perYear: '15', class: 'fixedTerm' },
        b: { salary: '41000', joined: '2012-06-15', left: '2026-03-31', divisor: '26', perYear: '15', class: 'fixedTerm' } }
    ]
  },
  {
    // hra-exemption was retired on 16 December 2026 and is a pointer now, with no engine to check. The
    // working HRA page takes its place here.
    page: 'rent-receipt-hra-check.html',
    live: ['#verdict', '#verdictLead', '#verdictAmount', '#verdictWhich', '#limbs', '#capLine', '#receiptsLine', '#statement'],
    branches: [
      { name: 'the cap for the eight cities', expect: /./,
        a: { basic: '50000', hra: '20000', rent: '18000', months: '12', floor: '10', capChoice: 'metro', receipts: '216000' },
        b: { basic: '137000', hra: '60000', rent: '74000', months: '7', floor: '10', capChoice: 'metro', receipts: '518000' } },
      { name: 'the cap everywhere else', expect: /./,
        a: { basic: '50000', hra: '20000', rent: '18000', months: '12', floor: '10', capChoice: 'other', receipts: '216000' },
        b: { basic: '137000', hra: '60000', rent: '74000', months: '7', floor: '10', capChoice: 'other', receipts: '518000' } }
    ]
  },
  {
    page: 'notice-period-recovery.html',
    live: ['#verdict', '#verdictLead', '#verdictAmount', '#verdictWhich', '#letterLine', '#reverseLine', '#spreadLine', '#capLine', '#monthsNote', '#findingNote', 'textarea'],
    branches: [
      { name: 'notice stated in days', expect: /./,
        a: { salary: '48000', notice: '60', noticeUnit: 'days', served: '30', divisor: '30', letter: '96000' },
        b: { salary: '137500', notice: '90', noticeUnit: 'days', served: '45', divisor: '26', letter: '206250' } },
      { name: 'notice stated in months', expect: /./,
        a: { salary: '48000', notice: '2', noticeUnit: 'months', served: '30', divisor: '30', letter: '96000' },
        b: { salary: '137500', notice: '3', noticeUnit: 'months', served: '45', divisor: '26', letter: '206250' } }
    ]
  }
];

// A token that does not change when the inputs change, and why it is allowed to.
const ALLOWED = {
  'loan-schedule-check.html': {
    '1': 'the one rupee a schedule may round by, and the first year of a schedule',
    '2': 'the second row of the bank\'s own table in the notes',
    '12': 'months in a year',
    '16': 'the date this page was checked, December 2026',
    '26': 'the ICICI example\'s divisor, quoted in the note about the bank\'s own balance',
    '2026': 'the checked date',
    '240': 'the loan\'s term in the page\'s own default example, printed in the notes',
    '₹0.00': 'a loan whose EMI closes the term leaves a zero balance, which is what the branch is for',
    '9.5': 'the rate in the page\'s own default example, printed in the notes'
  },
  'gratuity-check.html': {
    '6': 'the six-month rule',
    '15': 'the fifteen days the Code pays per year',
    '26': 'the divisor the Code states',
    '30': 'the thirty days a month the divisor is applied to',
    '16': 'the date this page was checked, December 2026',
    '2026': 'the checked date',
    '2020': 'the year of the Code on Social Security, 2020, named in the verdict',
    '53': 'section 53 of the Code, cited in the seal',
    '2': 'sub-section 53(2), cited in the seal'
  },
  'rent-receipt-hra-check.html': {
    '279': 'the number of the rule the cap comes from, named in the cap line',
    '2026': 'the year of the Income-tax Rules the cap comes from',
    '2025': 'the year of the Act the cap comes from',
    '50': 'the 50 per cent cap, stated by the rule rather than computed',
    '40': 'the 40 per cent cap, stated by the rule rather than computed',
    '10': 'the 10 per cent floor, stated by the rule rather than computed',
    '10': 'the 10% of salary the rule subtracts',
    '40': 'the 40% of salary for a city that is not one of the four',
    '50': 'the 50% of salary for the four metro cities',
    '4': 'the number of metro cities in the rule',
    '2': 'section 10(13A), cited in the about text',
    '13': 'section 10(13A)',
    '2A': 'rule 2A of the Income-tax Rules',
    '16': 'the date this page was checked, December 2026',
    '2026': 'the checked date'
  },
  'notice-period-recovery.html': {
    '1': 'one month, the smallest notice the page accepts',
    '12': 'months in a year',
    '26': 'the divisor for monthly-rated wages',
    '30': 'days in the month the divisor is applied to, and the 30-day divisor',
    '15': 'the fifteen days in the second proviso',
    '16': 'the date this page was checked, December 2026',
    '2026': 'the checked date',
    '53': 'section 53 of the Code, cited in the seal'
  }
};

function tokens(text) {
  const out = new Map();
  const cleaned = text.replace(/\u00a0/g, ' ');
  for (const match of cleaned.matchAll(/₹?\d[\d,]*(?:\.\d+)?/g)) {
    const token = match[0].replace(/,+$/, '');
    if (!out.has(token)) {
      const from = Math.max(0, match.index - 60);
      out.set(token, cleaned.slice(from, match.index + token.length + 60).replace(/\s+/g, ' ').trim());
    }
  }
  return out;
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let failures = 0;
const say = (ok, message, detail) => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${message}${!ok && detail ? `\n        ${detail}` : ''}`);
};

for (const spec of PAGES) {
  const page = await browser.newPage();
  await page.setViewport({ width: 412, height: 900 });
  const render = async (profile) => {
    await page.goto(`${origin}/${spec.page}`, { waitUntil: 'load' });
    await page.evaluate((values) => {
      for (const [id, value] of Object.entries(values)) {
        const el = document.getElementById(id);
        if (!el) continue;
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, profile);
    await new Promise((resolve) => setTimeout(resolve, 120));
    // The letter is a textarea the reader copies out, and it is built from the same inputs, so it is read too.
    return page.evaluate((selectors) => {
      const parts = [];
      for (const selector of selectors) {
        for (const el of document.querySelectorAll(selector)) {
          parts.push(el.tagName === 'TEXTAREA' ? el.value : el.innerText || el.textContent || '');
        }
      }
      return parts.join('\n');
    }, spec.live);
  };
  const allowed = ALLOWED[spec.page] || {};
  for (const branch of spec.branches) {
    const textA = await render(branch.a);
    const textB = await render(branch.b);
    const flatA = textA.replace(/\s+/g, ' ').trim();
    const flatB = textB.replace(/\s+/g, ' ').trim();
    const A = tokens(textA);
    const B = tokens(textB);
    const survivors = [...A.entries()].filter(([token]) => B.has(token));
    const unexplained = survivors.filter(([token]) => !(token in allowed));

    if (REPORT) {
      console.log(`\n== ${spec.page} / ${branch.name}: ${survivors.length} tokens survive both renders`);
      for (const [token, context] of survivors) {
        console.log(`  ${token.padEnd(16)} ${(allowed[token] || 'NOT ALLOWED').slice(0, 58)}`);
        if (!(token in allowed)) console.log(`      context: ${context.slice(0, 150)}`);
      }
    }

    // Both profiles have to reach the branch being compared, or the comparison is between two other sentences.
    say(branch.expect.test(flatA) && branch.expect.test(flatB),
      `${spec.page} / ${branch.name}: both profiles reach this branch`,
      `A: ${flatA.slice(0, 110)}` + `\n        B: ${flatB.slice(0, 110)}`);

    // What the page says must move when the figures move. Read on the whole live region rather than on the
    // first money-shaped match, because a page whose figures are plain numbers would otherwise pass while
    // saying exactly the same thing on both profiles.
    say(flatA !== flatB, `${spec.page} / ${branch.name}: the rendered result changes when the figures change`);

    say(unexplained.length === 0,
      `${spec.page} / ${branch.name}: every figure that survives both renders is a stated constant`,
      unexplained.map(([token, context]) => `"${token}" survives both renders and has no reason here: ...${context.slice(0, 130)}...`).join('\n        '));
  }

  await page.close();
}

await browser.close();
server.close();
console.log(failures === 0 ? '\nno-static-figures: every page computes every figure it prints' : `\nno-static-figures: ${failures} failing check(s)`);
process.exit(failures === 0 ? 0 : 1);
