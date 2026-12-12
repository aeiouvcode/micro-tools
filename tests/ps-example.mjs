// The worked example on the payslip page: every figure in it is computed, and every rate in it is cited.
//
// Run:  node tests/ps-example.mjs
//
// The example exists because the page's one advantage over the competitor is that it names its rates. An
// example with figures typed into the page would undercut exactly that, and it would drift the first time a
// rate moved. So the block is rendered at build time from the engine on rates.json, and this suite recomputes
// it and compares: any figure in the block that the engine does not produce is a failure, which catches both a
// hand-edited number and a rate that moved without the example being rebuilt.
//
// Three properties:
//   1. every amount in the block is one the engine produces on the registry's rates;
//   2. each rate the block uses appears with its source title from rates.json;
//   3. the premise is stated, so a reader can see what the figures are for.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { epsSplit, formatMoney } from '../payslip.mjs';
import { rate } from './rates.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const page = readFileSync(`${root}/payslip-deduction-check.html`, 'utf8');

let failures = 0;
let conditions = 0;
const check = (label, ok, detail) => {
    conditions += 1;
    if (ok) { console.log(`ok   ${label}`); return; }
    failures += 1;
    console.log(`FAIL ${label}: ${JSON.stringify(detail)}`);
};

const start = page.indexOf('<h2 id="worked"');
const end = page.indexOf('<h2', start + 10);
const block = start >= 0 && end > start ? page.slice(start, end) : '';
const text = block.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

check('the page carries the worked example', block.length > 500 && /Worked example/.test(text), { start, end, length: block.length });

// The premise, read from the page rather than assumed: the first amount the block states is the wages it takes.
const paise = (rupees) => BigInt(Math.round(Number(rupees) * 100));
const hundredths = (pct) => BigInt(Math.round(Number(pct) * 100));
const premise = /PF wages of ₹([\d,]+\.\d{2}) a month/.exec(text);
check('the block states the wages its figures are worked on', premise != null, text.slice(0, 160));

const split = premise ? epsSplit({
    wages: paise(premise[1].replace(/,/g, '')),
    ceiling: paise(rate('pf.ceiling').value),
    employeeRate: hundredths(rate('pf.employee.rate').value),
    employerRate: hundredths(rate('pf.employee.rate').value),
    epsRate: hundredths(rate('pf.eps.rate').value),
    epsCap: paise(rate('pf.eps.cap').value),
    rounding: 'nearest',
}) : null;

if (split) {
    const expected = [
        split.wages, split.pfWages, split.yourShare, split.employerShare, split.eps, split.epsExact,
        split.employerEpf, split.toEpfAccount, split.uncappedYourShare, split.yourShare + split.employerShare,
    ].map((value) => formatMoney(value));
    const missing = expected.filter((amount) => !text.includes(amount));
    check(`every figure the engine produces on the registry's rates is in the block (${expected.length} figures)`,
        missing.length === 0, { missing, text: text.slice(0, 200) });

    // The other direction: no amount in the block that the engine does not produce. This is what catches a
    // hand-typed number, which is the failure a check on expected figures alone cannot see.
    const inBlock = [...new Set(text.match(/₹[\d,]+\.\d{2}/g) || [])];
    const extra = inBlock.filter((amount) => !expected.includes(amount));
    check(`the block carries no amount the engine does not produce (${inBlock.length} amounts found)`,
        extra.length === 0, { extra, inBlock });

    check('the block states what reaches the EPF account, which is the question the example exists for',
        text.includes(`What reaches the provident fund account is ${formatMoney(split.toEpfAccount)}`)
        && text.includes(`${formatMoney(split.yourShare + split.employerShare)}`),
        text.slice(0, 400));

    check('the block names the payslip that applies the rate to the wages paid rather than to the ceiling',
        text.includes(formatMoney(split.uncappedYourShare)) && /instead of to the ₹25,000\.00 ceiling/.test(text),
        text.slice(-300));
}

// ---------------------------------------------------------------- every rate cited beside the figure
const cited = ['pf.ceiling', 'pf.employee.rate', 'pf.eps.rate', 'pf.eps.cap'].map((id) => ({ id, entry: rate(id) }));
const uncited = cited.filter(({ entry }) => !text.includes(entry.source_title.split(',')[0]));
check(`each of the ${cited.length} rates the example uses is cited by its source title`,
    uncited.length === 0, uncited.map(({ id }) => id));
check('each citation is a link a reader can follow to the source',
    cited.every(({ entry }) => block.includes(`href="${entry.source}"`)),
    cited.filter(({ entry }) => !block.includes(`href="${entry.source}"`)).map(({ id }) => id));
check('the example states the rounding rule its figures are on, rather than leaving it implicit',
    /rounded to the nearest rupee/.test(text), text.slice(0, 200));
check('the block is a table with one row per line of the arithmetic',
    (block.match(/<tr><td>/g) || []).length === 6, (block.match(/<tr><td>/g) || []).length);

// ---------------------------------------------------------------- the floor
check(`the suite ran its conditions (${conditions})`, conditions >= 10, conditions);

console.log(failures === 0 ? `\nps-example: ${conditions} conditions, all passing` : `\nps-example: ${failures} of ${conditions} conditions failed`);
process.exit(failures === 0 ? 0 : 1);
