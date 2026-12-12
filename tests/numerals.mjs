// The numeral-matcher table: every shape a figure takes on these pages, one row each, with a second case
// that must NOT match, plus a sign-flip mutant for every sentence that prints a direction.
//
// Run:  node tests/numerals.mjs
//
// Six times in one evening a check failed because its matcher's population was wider than the thing it meant:
// trailing punctuation eaten by \d[\d,.]*, a bare "12" hitting a footer date and a border-radius, bare
// "above"/"below" flagging a sentence that names its figure, a date followed by a comma, paise compared
// against formatted rupees, and a direction word that was inverted on a live page. Four ad-hoc narrowings is
// a pattern that keeps being wrong; this table is the thing that stops it.
//
// Every input below is a string a page actually prints, built here from the engines rather than written from
// memory, and every row has a negative case: a matcher that matches everything is the failure being guarded.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkBill as checkHospital, hbMessage, statementText as hospitalStatement } from '../hospital.mjs';
import { checkBill as checkElectricity, ebillMessage } from '../ebill.mjs';
import { checkRecurringDeposit, rdMessage } from '../rd.mjs';
import { formatMoney } from '../settlement.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const page = (name) => readFileSync(join(root, name), 'utf8');

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

// The one extractor the lane uses for "every number in this text", and the reason for its shape: digits,
// then comma groups only when a digit follows, then an optional decimal part. It cannot take a trailing
// comma, a trailing full stop, or a minus sign that belongs to the prose.
const NUMERAL = /\d+(?:,\d+)*(?:\.\d+)?/g;
const numerals = (text) => String(text).match(NUMERAL) || [];
const MONEY = /[₹$]\d+(?:,\d+)*(?:\.\d+)?/g;
const money = (text) => String(text).match(MONEY) || [];
// The phrases that point at the page. Deliberately not "above"/"below": a sentence that names its own figure
// and says it is below that figure points at nothing.
const PAGE_RELATIVE = /\bentered above\b|\bthe rate I gave\b|\bthis page\b|\bas typed above\b|\bthe recheck\b|\byou entered\b|\bthe calculator\b|\bthe fields above\b/gi;

const rows = [];
const row = (name, fn) => rows.push({ name, fn });

// 1. Trailing punctuation: a figure followed by a comma is one figure, not a figure and a comma.
{
  const printed = formatMoney(614960n, '₹');
  const lines = formatMoney(196800n, '₹');
  const sentence = `The bill prints ${printed}, and working the units through the slab rates I have, the lines come to ${lines}.`;
  row('a figure followed by a comma is captured without the comma', () => {
    const found = money(sentence);
    check('  positive: both figures are found', found.join('|') === `${printed}|${lines}`, found);
    check('  negative: no token ends in a comma', !found.some((t) => t.endsWith(',')), found);
  });
}

// 2. A bare number against a date in the footer: a retired percentage is matched as a percentage.
{
  const gst = page('gst-calculator.html');
  const text = gst.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  row('a retired 12 per cent is found as a percentage, not as the 12 in a date', () => {
    const asPercent = text.match(/12\s*(?:%|per cent)/g) || [];
    const bare = text.match(/\b12\b/g) || [];
    check('  positive: the 12 per cent slab is found', asPercent.length >= 1, asPercent);
    check('  negative: the bare-12 count is larger, which is why the bare form was wrong', bare.length > asPercent.length, { bare: bare.length, asPercent: asPercent.length });
  });
}

// 3. A direction word in a sentence that names its figure is not a page reference.
{
  const real = 'That is ₹642.00 below the figure the bill prints, which is more than a rupee.';
  const fake = 'The rate was entered above and applied below.';
  row('a sentence naming its own figure is not read as a page reference', () => {
    check('  positive: the real sentence passes', (real.match(PAGE_RELATIVE) || []).length === 0, real);
    check('  negative: a sentence pointing at the page fails', (fake.match(PAGE_RELATIVE) || []).length > 0, fake);
  });
}

// 4. A date followed by a comma is three numbers, not one number ending in a comma.
{
  const real = 'Subject: the interest charged on my statement dated 2026-03-05,\n\nHello,';
  row('a date followed by a comma is captured as its parts', () => {
    const found = numerals(real);
    check('  positive: the date is three tokens', found.slice(0, 3).join('|') === '2026|03|05', found);
    check('  negative: no token ends in a comma', !found.some((t) => t.endsWith(',')), found);
  });
}

// 5. Paise against formatted rupees: the check must compare the string the page prints.
{
  const paise = 20762510n;
  const printed = formatMoney(paise, '₹');
  const statement = `The lines add to: ${printed}`;
  row('a paise integer is not the string the page prints', () => {
    check('  positive: the formatted figure is found', statement.includes(printed), printed);
    check('  negative: the paise integer is not found, which made the old check fail universally', !statement.includes(String(paise)), String(paise));
  });
}

// ---- the sign-flip mutant: every sentence that prints a direction must move when the sign moves ----
// A numeral matcher asserts which digits are present. Nothing asserts the relation between two numbers, and
// that relation is what a direction word is. So for each page that prints one, the difference is flipped and
// the sentence must change. If it does not, the word is hardcoded and the page states the opposite of the
// truth on exactly the bills where the sign goes the other way - the defect the hospital page shipped with.
const hospitalBill = (printed) => checkHospital({
  currency: '₹',
  lines: [{ description: 'Consultation', rate: '1200', quantity: '2' }],
  discount: '0', taxPct: '0', taxBase: 'all', paid: '0', printed,
  meta: { hospital: 'City Hospital', billRef: 'B-1' },
});
const electricityBill = (printed) => checkElectricity({
  month: '2026-03', units: '320', multiplier: '1',
  slabs: [{ upTo: '100', rate: '4.50' }, { upTo: '300', rate: '6.25' }, { upTo: '', rate: '7.40' }],
  fixed: '120', prorataDays: '', dutyPct: '5', dutyBase: 'energyFixed', printed, others: '',
});
{
  const under = hospitalBill('2000');
  const over = hospitalBill('3000');
  row('the hospital statement and letter both move when the sign of the difference flips', () => {
    check('  positive: the two statements differ', under.verdictText !== over.verdictText, { under: under.verdictText.slice(0, 80) });
    check('  positive: the two letters differ', hbMessage(under) !== hbMessage(over), null);
    check('  positive: the direction words are opposites', /above/.test(under.verdictText) && /below/.test(over.verdictText), { under: under.verdictText.slice(0, 90), over: over.verdictText.slice(0, 90) });
    check('  negative: the statement sentence is not identical across the flip', hospitalStatement(under) !== hospitalStatement(over), null);
  });
}
{
  const under = electricityBill('1500');
  const over = electricityBill('2600');
  row('the electricity letter moves when the sign of the difference flips', () => {
    check('  positive: the two letters differ', ebillMessage(under) !== ebillMessage(over), null);
    check('  positive: the direction words are opposites', /above/.test(ebillMessage(under)) && /below/.test(ebillMessage(over)), { under: (ebillMessage(under).match(/That is[^.]*/) || [])[0], over: (ebillMessage(over).match(/That is[^.]*/) || [])[0] });
  });
}
{
  const rd = (credited) => checkRecurringDeposit({ amountPaise: 500000n, rateMicro: 750n, instalments: 24, tdsPct: 10, creditedPaise: credited });
  const low = rd(12000000n);
  const high = rd(14000000n);
  row('the recurring deposit letter moves when the credited figure crosses the computed one', () => {
    check('  positive: the two letters differ', rdMessage(low) !== rdMessage(high), null);
    // The credited figure is below the computed one in the low case and above it in the high case, and the
    // sentence has to say so. Matched on the words beside the convention, not on a truncated capture: the
    // first version of this line cut at the decimal point in the amount and read nothing.
    check('  positive: one says below and the other above', /below the stated convention/.test(rdMessage(low)) && /above the stated convention/.test(rdMessage(high)), { low: /(above|below) the stated convention/.exec(rdMessage(low))?.[0], high: /(above|below) the stated convention/.exec(rdMessage(high))?.[0] });
  });
}

// ---- run the table ----
console.log(`     ${rows.length} rows`);
for (const entry of rows) entry.fn();
{
  // The table has to be able to fail: the old, over-broad matcher must break on a trailing comma.
  const old = (text) => String(text).match(/\d[\d,.]*/g) || [];
  const brokeSomething = old('dated 2026-03-05, and').some((t) => t.endsWith(',')) || old('₹6,149.60,').some((t) => t.endsWith(','));
  check('the table can fail: the old matcher breaks on a trailing comma', brokeSomething, null);
}

console.log(fails === 0 ? '\nnumerals: every shape a figure takes on these pages, with a negative case beside it' : `\nnumerals: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
