// The front door: every card's and every plain-list entry's RENDERED text, not its source.
//
// Run:  node tests/index-cards.mjs
// Needs puppeteer-core and a Chrome binary.
//
// Why rendered text: two cards once carried a double-escaped ampersand and displayed the literal
// characters "&amp;" to every reader. The source looked plausible, so a source-level assertion would
// have passed on it exactly as it passes on the fixed version. This reads textContent.
//
// The labels below are pinned on purpose. Changing a name on the front door now means changing this
// file in the same commit, which is the point: the table is the record of what the front door is
// supposed to say, reviewed against the page rather than copied out of it.
//
// Two lists, because the front door has two jobs. The nine cards are the product: pages that take a
// document you were sent and check it. The plain list is everything else: utilities that are useful
// and are not the reason someone comes back.
import { readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE = 'file://' + join(root, 'index.html');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';

// The nine, in the order they appear, with the document each one takes.
const CARDS = [
  ['credit-card-interest-check.html', 'Check the interest on your card statement', 'Credit card statement'],
  ['deposit-maturity-check.html', 'Check a fixed deposit\'s maturity figure', 'Fixed deposit receipt'],
  ['payslip-deduction-check.html', 'Check your payslip\'s PF and ESI', 'The payslip your employer sent'],
  ['electricity-bill-check.html', 'Check an electricity bill\'s total', 'The bill your electricity company sent'],
  ['loan-payoff-quote-check.html', 'Check a loan payoff quote', 'Foreclosure quote'],
  ['recurring-deposit-maturity-check.html', 'Check an RD passbook\'s maturity figure', 'Recurring deposit passbook'],
  ['full-and-final-settlement.html', 'Check a full and final settlement', 'Full and final settlement letter'],
  ['move-out-settlement.html', 'Check a landlord\'s move-out statement', 'Move-out statement from a landlord'],
  ['csv-money-reconciliation.html', 'Find where two money exports disagree', 'Two money exports, as CSV'],
  ['hospital-bill-check.html', 'Check a hospital bill adds up', 'The itemised bill from a hospital'],
  ['gratuity-check.html', 'Check the gratuity on a settlement', 'Settlement letter with a gratuity figure'],
  ['notice-period-recovery.html', 'Check a notice-period recovery', 'Settlement letter deducting notice pay'],
  ['loan-schedule-check.html', "Check a loan schedule's interest", 'Repayment schedule from your bank'],
];

// The plain list, in the order it appears.
const PLAIN = [
  ['compound-interest.html', 'Compound Interest Calculator'],
  ['emi-calculator.html', 'EMI Calculator'],
  ['emi-prepayment.html', 'EMI prepayment calculator'],
  ['loan-effective-rate.html', 'Loan effective-rate calculator'],
  ['sip-calculator.html', 'SIP Calculator'],
  ['swp-planner.html', 'SWP withdrawal planner'],
  ['xirr-cagr.html', 'XIRR & CAGR calculator'],
  ['in-hand-salary-manual.html', 'In-hand salary calculator'],
  // hra-exemption.html was here. It was retired on 16 December 2026 and its card is off the front door, so
  // the list is one shorter rather than carrying a card for a tombstone. rent-receipt-hra-check.html is the
  // working HRA page and stays deliberately unlisted until the owner's go-live bar is met.
  ['rent-receipt-hra-check.html', 'Rent receipts and the HRA claim'],
  ['india-income-tax-ay2026-27.html', 'Income tax: FY 2026-27 and FY 2025-26'],
  ['gst-calculator.html', 'GST Calculator'],
  ['capital-gains-check.html', 'Capital gains on shares and equity funds'],
  ['advance-tax-planner.html', 'Advance tax instalments'],
  ['rebate-156-check.html', 'The rebate on tax, and the limit above it'],
  ['home-loan-caps-check.html', 'Home-loan interest and principal caps'],
  ['household-split.html', 'Household split statement'],
  ['rent-proration.html', 'Rent proration calculator'],
  ['json-formatter.html', 'JSON Formatter & Validator'],
  ['json-pointer.html', 'JSON Pointer resolver'],
  ['json-schema-validator.html', 'JSON Schema validator (2020-12 subset)'],
  ['base64-tool.html', 'Base64 Encode & Decode'],
  ['myers-diff.html', 'Myers text diff'],
  ['word-counter.html', 'Word Counter'],
  ['age-calculator.html', 'Age Calculator'],
  ['working-days-custom.html', 'Working days calculator'],
  ['cron-next-runs.html', 'Cron next-run preview'],
  ['bmi-calculator.html', 'BMI Calculator'],
  ['percentage-calculator.html', 'Percentage Calculator'],
  ['unit-converter.html', 'Unit Converter'],
  ['check-digit.html', 'Check digit calculator'],
  ['ssc-fit.html', 'SSC photo and signature size'],
  ['password-generator.html', 'Password Generator'],
];

// The money tools, in the order they appear, each with the one question it answers. Pinned for the same
// reason as the lists above: the front door is a record of what these pages are for, reviewed against the
// page, not copied out of it. A row with no answer line, or an answer that has drifted into a feature
// list, fails here.
const MONEY = [
  ['salary-slip-check.html', 'Salary slip check',
    'Does the net pay on this slip follow from its gross, its deductions and the PF and tax rules?'],
  ['loan-offer-comparison.html', 'Loan offer comparison',
    'Which of two loan offers is cheaper once the fee withheld at disbursal is counted?'],
  ['loan-refinance-break-even.html', 'Loan refinance break-even',
    'Does refinancing save more than the switch costs, and by which month?'],
  ['refinance-fee-financing.html', 'Refinance costs: cash or financed',
    'Pay the refinance costs in cash, add them to the new loan, or stay: which costs least by the month you choose?'],
  ['invoice-cash-now.html', 'Invoice cash now',
    'Factor an invoice, discount it for the customer, or wait: which leaves the most money, and what does the early money cost?'],
];

// Pages that exist in the repository but are not on the front door. Not a silent allow-list: the
// harness prints each one, and fails if one of them ever gains an entry without this list being
// updated, so the exception cannot rot. fleet.html is the fleet index, a page of the other sites,
// generated by its own generator, which links to this suite rather than being a tool in it.
// Pages in the repository that are deliberately not on the front door. salary-slip-check.html is
// complete and passing its pre-registered checks, but a new tool going live is a new go-live and the
// owner is away: it stays unlisted until he decides.
// fleet.html is a fleet index, not a tool. rent-receipt-hra-check.html joins loan-schedule-check.html as built,
// gated and deliberately not live: a new page going up is a new go-live and waits on the owner's bar. Naming it
// here is what makes that a decision on record rather than an omission nobody noticed.
// loan-schedule-check.html is built and gated but not live: a new
// tool on the front door is a new go-live and needs the owner's bar, so it stays off the hub until that is met.
// Naming it here keeps the rule strict for every page that IS listed rather than loosening the rule.
// hra-exemption.html was retired on 16 December 2026: it is a tombstone that points at
// rent-receipt-hra-check, its card is off the front door, and it stays in the repository because five pages
// and unknown external links point at the URL. Naming it here is the decision on record.
// ssc-fit.html is the canary built on 16 December: complete, gated by its own 24-case fit test, and deliberately
// not live - a new page on the front door is a new go-live and the owner has not answered. Naming it here is the
// decision on record.
// Every entry says WHY it is unlisted and WHAT would retire it. The reason alone is not enough: on 16 December
// this list carried four pages whose reason was "a new tool on the front door is a new go-live and needs the
// owner's bar" - true when written, false the hour the bar was met, and the good comment is what stopped anyone
// noticing they were still unlisted. A premise that is written down as a condition can be checked; a premise
// written as prose has to be reconstructed.
const KNOWN_UNLISTED = [
  { page: 'hra-exemption.html', why: 'retired on 16 December 2026; the URL is a tombstone pointing at rent-receipt-hra-check',
    retiresWhen: 'never - the URL stays alive because five pages and unknown external links point at it' },
  { page: 'fleet.html', why: 'a fleet index, a page about the other sites rather than a tool in this one',
    retiresWhen: 'never - it is not a tool' },
  { page: 'leave-encashment.html', why: 'built and gated, not deployed', retiresWhen: 'the owner authorises its go-live' },
  { page: 'settlement-lines.html', why: 'built and gated, not deployed', retiresWhen: 'the owner authorises its go-live' },
  { page: 'leave-without-pay.html', why: 'built and gated, not deployed', retiresWhen: 'the owner authorises its go-live' },
  { page: 'notice-payout.html', why: 'built and gated, not deployed', retiresWhen: 'the owner authorises its go-live' },
  { page: 'part-month-pay.html', why: 'built and gated, not deployed', retiresWhen: 'the owner authorises its go-live' },
  { page: 'leave-balance-check.html', why: 'built and gated, not deployed', retiresWhen: 'the owner authorises its go-live' },
  { page: 'deductions-vs-gross.html', why: 'built and gated, not deployed', retiresWhen: 'the owner authorises its go-live' },
  { page: 'earnings-vs-gross.html', why: 'built and gated, not deployed', retiresWhen: 'the owner authorises its go-live' },
  { page: 'epf-interest-check.html', why: 'built and gated on 16 December 2026, held for a critic score before it is offered',
    retiresWhen: 'the critic scores it and the owner authorises its go-live, which adds its card and regenerates fleet.html in the same deploy' },
];
const UNLISTED_PAGES = KNOWN_UNLISTED.map((entry) => entry.page);

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

await page.setViewport({ width: 393, height: 900 });
await page.goto(PAGE, { waitUntil: 'load' });

const read = await page.evaluate(() => {
  const sections = [...document.querySelectorAll('section.cat')].map((section) => ({
    id: section.id,
    heading: section.querySelector('h2') ? section.querySelector('h2').textContent.trim() : '',
    cards: [...section.querySelectorAll('a.card')].map((a) => {
      const rect = a.getBoundingClientRect();
      const style = getComputedStyle(a);
      const span = a.querySelector('span');
      return {
        href: a.getAttribute('href'),
        title: (a.querySelector('strong') || {}).textContent || '',
        text: a.textContent.replace(/\s+/g, ' ').trim(),
        description: span ? span.textContent.replace(/\s+/g, ' ').trim() : '',
        display: style.display,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
    }),
    plain: [...section.querySelectorAll('ul.plain li a')].map((a) => {
      const rect = a.getBoundingClientRect();
      return {
        href: a.getAttribute('href'),
        text: a.textContent.replace(/\s+/g, ' ').trim(),
        height: Math.round(rect.height),
        font: parseFloat(getComputedStyle(a).fontSize),
        answer: (a.parentElement.querySelector('.answers') || { textContent: '' }).textContent.trim(),
      };
    }),
  }));
  return { sections, intro: (document.querySelector('main > p') || {}).textContent || '' };
});

const checkSection = read.sections.find((s) => s.id === 'cat-check-the-document-you-were-sent');
const otherSection = read.sections.find((s) => s.id === 'cat-other-tools');
const moneySection = read.sections.find((s) => s.id === 'cat-the-money-tools');
check('the front door has the check section, the money tools and the other-tools section', Boolean(checkSection && otherSection && moneySection), read.sections.map((s) => s.id));
if (!checkSection || !otherSection || !moneySection) {
  await browser.close();
  console.log(`\n${fails} index checks failed`);
  process.exit(1);
}

// The section heading names the objects and the cards name the checks, so the two do not say the same
// sentence twice: the headline already tells the reader what the site is for.
check('the check section is headed by the documents it takes', checkSection.heading === 'The documents people are sent', checkSection.heading);
check('the other section is headed "Other tools"', otherSection.heading === 'Other tools', otherSection.heading);
// The intro has to name the check the reader is making and the promise that makes it safe to use, so it is
// checked for both rather than for one sentence: copy that says only "tools that work on your device" is
// describing the mechanism, and copy that says only "check the arithmetic" leaves out why that is safe.
check('the intro names the check, not just the mechanism', /takes the figures on the document and recomputes them/.test(read.intro), read.intro.slice(0, 100));
check('the intro still makes the local-only promise', /no upload|nothing leaves/i.test(read.intro), read.intro.slice(0, 100));

check(`exactly ${CARDS.length} cards`, checkSection.cards.length === CARDS.length, { got: checkSection.cards.length, want: CARDS.length });
check(`exactly ${PLAIN.length} plain-list entries`, otherSection.plain.length === PLAIN.length, { got: otherSection.plain.length, want: PLAIN.length });

for (const [index, [href, title, description]] of CARDS.entries()) {
  const card = checkSection.cards[index];
  if (!card) { check(`card ${index + 1} (${href})`, false, 'missing'); continue; }
  check(`card ${index + 1} is ${href}`, card.href === href, { got: card.href, want: href });
  check(`${href} renders its intended title`, card.title === title, { got: card.title, want: title });
  check(`${href} names the document it takes`, card.description === description, { got: card.description, want: description });
  check(`${href} is rendered with a size`, card.display !== 'none' && card.width > 0 && card.height > 0, { width: card.width, height: card.height });
}

for (const [index, [href, label]] of PLAIN.entries()) {
  const item = otherSection.plain[index];
  if (!item) { check(`plain entry ${index + 1} (${href})`, false, 'missing'); continue; }
  check(`plain entry ${index + 1} is ${href}`, item.href === href, { got: item.href, want: href });
  check(`${href} is listed as "${label}"`, item.text === label, { got: item.text, want: label });
  check(`${href} is rendered at a tappable size`, item.height >= 18 && item.font >= 14, { height: item.height, font: item.font });
}

check('the money tools are headed by what they are', moneySection.heading === 'The money tools', moneySection.heading);
check(`exactly ${MONEY.length} money tools`, moneySection.plain.length === MONEY.length, { got: moneySection.plain.length, want: MONEY.length });
for (const [index, [href, name, answer]] of MONEY.entries()) {
  const item = moneySection.plain[index];
  if (!item) { check(`money tool ${index + 1} (${href})`, false, 'missing'); continue; }
  check(`money tool ${index + 1} is ${href}`, item.href === href, { got: item.href, want: href });
  check(`${href} is named "${name}"`, item.text === name, { got: item.text, want: name });
  // The answer line is the row's other half: read it from the page, not from the table above.
  check(`${href} carries its one-line answer`, item.answer === answer, { got: item.answer, want: answer });
  check(`${href} is rendered at a tappable size`, item.height >= 18 && item.font >= 14, { height: item.height, font: item.font });
}

const entityPattern = /&(amp|lt|gt|quot|#\d+|#x[0-9a-f]+);/i;
const withEntities = [...checkSection.cards.map((c) => c.text), ...moneySection.plain.map((p) => p.text + ' ' + p.answer), ...otherSection.plain.map((p) => p.text)].filter((text) => entityPattern.test(text));
check('no entry renders a literal entity sequence', withEntities.length === 0, withEntities.slice(0, 5));

const allHrefs = [...checkSection.cards.map((c) => c.href), ...moneySection.plain.map((p) => p.href), ...otherSection.plain.map((p) => p.href)];
check('no page is listed twice', new Set(allHrefs).size === allHrefs.length, allHrefs.filter((h, i) => allHrefs.indexOf(h) !== i));
const missingTarget = allHrefs.filter((href) => !existsSync(join(root, href)));
check('every entry points at a page that exists', missingTarget.length === 0, missingTarget);

const rootPages = readdirSync(root).filter((name) => name.endsWith('.html') && name !== 'index.html').sort();
const listed = new Set(allHrefs);
const unlisted = rootPages.filter((name) => !listed.has(name));
const unexpected = unlisted.filter((name) => !UNLISTED_PAGES.includes(name));
check('no page is missing from the front door without being named here', unexpected.length === 0, unexpected);
const staleException = UNLISTED_PAGES.filter((name) => listed.has(name) || !rootPages.includes(name));
check('the unlisted list still describes the repository', staleException.length === 0, staleException);
// What a green run means here: the exceptions are well-formed and current, NOT that they are gone. Nine of the
// ten retire on "the owner authorises its go-live", and no check can evaluate that - so they will hold until a
// person acts. A reader who takes green for "no exceptions left" would be reading it backwards.
// Every entry states why it is unlisted and what would retire it. An entry with a reason and no condition
// is the shape that let four live pages sit unlisted with a good comment attached.
const unexplained = KNOWN_UNLISTED.filter((entry) => !entry.why || !entry.retiresWhen);
check('every unlisted entry says why and what would retire it', unexplained.length === 0, unexplained);
if (unlisted.length) console.log(`note: in the repository, not on the front door: ${unlisted.join(', ')} - needs the owner's decision`);

// The phone layout, where a card description was once clipped mid-phrase ("with upfro..."). These
// checks are the ones that can say it again.
await page.setViewport({ width: 412, height: 915 });
await page.goto(PAGE, { waitUntil: 'load' });
const phone = await page.evaluate(() => [...document.querySelectorAll('a.card span')].map((span) => {
  const cs = getComputedStyle(span);
  const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
  const text = span.textContent.trim().replace(/\s+/g, ' ');
  const lines = Math.max(1, Math.round(span.clientHeight / lh));
  return {
    href: span.closest('a').getAttribute('href'),
    font: parseFloat(cs.fontSize),
    chars: text.length,
    lines,
    charsPerLine: Math.round(text.length / lines),
    clipped: span.scrollHeight > span.clientHeight + 1,
  };
}));
check('no card description is set below 14px at 412', phone.every((c) => c.font >= 14), phone.filter((c) => c.font < 14).map((c) => [c.href, c.font]));
check('no card description is clipped at 412', phone.every((c) => !c.clipped), phone.filter((c) => c.clipped).map((c) => [c.href, c.chars, c.lines]));
check('no card description line exceeds 70 characters at 412', phone.every((c) => c.charsPerLine <= 70), phone.filter((c) => c.charsPerLine > 70).map((c) => [c.href, c.charsPerLine]));

for (const width of [320, 393, 900]) {
  await page.setViewport({ width, height: 900 });
  await page.goto(PAGE, { waitUntil: 'load' });
  const scroll = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
  check(`no sideways scroll at ${width}px`, scroll.doc <= scroll.inner + 1, scroll);
}

await browser.close();
console.log(fails === 0 ? `\nall index checks passed (${CARDS.length} cards, ${MONEY.length} money tools, ${PLAIN.length} in the plain list)` : `\n${fails} index checks failed`);
process.exit(fails === 0 ? 0 : 1);
