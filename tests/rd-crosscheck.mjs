// The recurring deposit engine against an independent oracle, the convention rule in both
// directions, the refusal guard both ways, the statement, and the shared-text identity.
//
// Run:  node tests/rd-crosscheck.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkRecurringDeposit, rdTotals, instalmentValue, conventionFor, rdStatementText, TOOL_URL,
} from '../rd.mjs';
import { assertDateIdentity } from './date-identity.mjs';

const here = dirname(fileURLToPath(import.meta.url));
let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};
const report = (label, value) => console.log(`     ${label}: ${value}`);

const oracle = JSON.parse(String(execFileSync('python3', [join(here, 'rd-oracle.py')], { maxBuffer: 512 * 1024 * 1024 })));
console.log(`oracle: seed ${oracle.seed}, ${oracle.count} cases`);

let worst = 0n;
let misses = 0;
for (const c of oracle.cases) {
  const totals = rdTotals(BigInt(c.amountPaise), BigInt(c.rateMicro), c.instalments);
  const result = checkRecurringDeposit({
    amountPaise: BigInt(c.amountPaise), rateMicro: BigInt(c.rateMicro), instalments: c.instalments,
    tdsPct: c.tdsPct, creditedPaise: BigInt(c.creditedPaise),
  });
  const diffs = [
    totals.depositedPaise - BigInt(c.expected.depositedPaise),
    totals.statedPaise - BigInt(c.expected.statedPaise),
    totals.simplePaise - BigInt(c.expected.simplePaise),
    totals.statedInterestPaise - BigInt(c.expected.interestPaise),
    result.tdsPaise - BigInt(c.expected.tdsPaise),
    result.maturityPaise - BigInt(c.expected.maturityPaise),
    result.basis.simplePaise - BigInt(c.expected.simpleMaturityPaise),
  ].map((d) => (d < 0n ? -d : d));
  const worstHere = diffs.reduce((a, b) => (a > b ? a : b), 0n);
  if (worstHere > worst) worst = worstHere;
  if (worstHere > 100n) misses += 1;
}
report('P1 largest difference from the oracle', `${worst} paise`);
check('P1 every total matches the oracle (none above one rupee)', misses === 0, { misses });

const gaps = oracle.cases.map((c) => {
  const totals = rdTotals(BigInt(c.amountPaise), BigInt(c.rateMicro), c.instalments);
  const gap = totals.simplePaise - totals.statedPaise;
  return gap < 0n ? -gap : gap;
}).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
const above = gaps.filter((g) => g > 100n).length;
const share = (100 * above) / gaps.length;
report('P2 share of cases where the conventions differ by more than ₹1', `${share.toFixed(2)}%`);
report('P2 median gap', `${gaps[Math.floor(gaps.length / 2)]} paise`);
report('P2 largest gap', `${gaps[gaps.length - 1]} paise`);
check('P2 the two conventions differ by more than ₹1 in at least 80% of cases', share >= 80, { share });

let identity = 0;
for (const c of oracle.cases) {
  const result = checkRecurringDeposit({
    amountPaise: BigInt(c.amountPaise), rateMicro: BigInt(c.rateMicro), instalments: c.instalments,
    tdsPct: c.tdsPct, creditedPaise: BigInt(c.creditedPaise),
  });
  if (result.sumCheck.componentSumPaise === BigInt(c.expected.maturityPaise)) identity += 1;
}
check('P3 instalments + interest − tax equals the recomputed maturity in every case', identity === oracle.cases.length, { identity, of: oracle.cases.length });

const base = oracle.cases[0];
const at = (delta) => checkRecurringDeposit({
  amountPaise: BigInt(base.amountPaise), rateMicro: BigInt(base.rateMicro), instalments: base.instalments,
  tdsPct: base.tdsPct, creditedPaise: BigInt(base.expected.maturityPaise) + delta,
}).total.verdict;
check('P3 the identity guard fires at ₹1.01 and not at ₹1.00', at(101n) === 'differs' && at(100n) === 'match', { at101: at(101n), at100: at(100n) });

let flagged = 0;
let flaggedOk = 0;
let unflaggedRefused = 0;
let unflaggedBlank = 0;
oracle.cases.forEach((c, index) => {
  const isFlagged = index % 7 === 0;
  const result = checkRecurringDeposit({
    amountPaise: BigInt(c.amountPaise), rateMicro: BigInt(c.rateMicro), instalments: c.instalments,
    tdsPct: c.tdsPct, creditedPaise: BigInt(c.creditedPaise),
    refuse: isFlagged ? ['A constructed refusal reason.'] : [],
  });
  if (isFlagged) {
    flagged += 1;
    if (result.refused && result.lines.every((line) => line.verdict === 'cannot-check' && line.recomputedPaise === null)) flaggedOk += 1;
  } else {
    if (result.refused) unflaggedRefused += 1;
    if (result.lines.some((line) => line.recomputedPaise === null)) unflaggedBlank += 1;
  }
});
report('P4b flagged cases refused', `${flaggedOk} of ${flagged}`);
check('P4b every flagged case refuses with no figure, and no unflagged case does', flaggedOk === flagged && unflaggedRefused === 0 && unflaggedBlank === 0, { flaggedOk, flagged, unflaggedRefused, unflaggedBlank });

const simpleTotals = rdTotals(500000n, 700n, 24);
const simpleTax = BigInt(Math.round(Number(simpleTotals.simpleInterestPaise) / 10));
const simpleCredit = checkRecurringDeposit({
  amountPaise: 500000n, rateMicro: 700n, instalments: 24, tdsPct: 10,
  creditedPaise: simpleTotals.simplePaise - simpleTax,
});
check('a credit matching the simple convention is reported as that convention, not as neither', simpleCredit.convention === 'simple', { convention: simpleCredit.convention });
const simpleText = rdStatementText(simpleCredit, {});
check('its statement says the credit is a different convention, not a different answer', /simple-interest convention, not with the one this page computes with/.test(simpleText), simpleText.split('\n').slice(-3).join(' | '));
check('the statement carries the sentence about what a difference means', /A difference means your bank used a different one/.test(simpleText), {});
const shortWords = ['owed', 'underpaid', 'cheated', 'lost', 'shortfall', 'recover'];
check('the statement uses none of the shortfall words', shortWords.filter((w) => new RegExp(`\\b${w}\\b`, 'i').test(simpleText)).length === 0, {});

const TERMS = ['entitled', 'illegal', 'you must', 'recover', 'section', '§', 'RBI', 'ombudsman', 'unlawful', 'guarantee', 'sue', 'complaint', 'owed', 'underpaid', 'cheated', 'lost', 'shortfall'];
const scan = (text) => TERMS.filter((term) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text));
const money = (paise) => {
  const value = paise < 0n ? -paise : paise;
  const whole = (value / 100n).toString();
  const paisePart = String(value % 100n).padStart(2, '0');
  const last = whole.length > 3 ? whole.slice(-3) : whole;
  const rest = whole.length > 3 ? whole.slice(0, -3) : '';
  const groups = rest === '' ? [] : rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',').split(',');
  return '₹' + (groups.length ? groups.join(',') + ',' : '') + last + '.' + paisePart;
};
const sample = oracle.cases.filter((c, index) => index % 25 === 0).slice(0, 200);
let statementOk = 0;
for (const c of sample) {
  const result = checkRecurringDeposit({
    amountPaise: BigInt(c.amountPaise), rateMicro: BigInt(c.rateMicro), instalments: c.instalments,
    tdsPct: c.tdsPct, creditedPaise: BigInt(c.creditedPaise),
  });
  const text = rdStatementText(result, { terms: 'the terms', dates: '', tdsLabel: c.tdsPct + '% of the interest' });
  const ok = ['Instalments paid in', 'Interest to maturity', 'Tax deducted at source', 'Maturity value'].every((label) => text.includes(label))
    && text.includes(TOOL_URL)
    && text.includes(money(BigInt(c.creditedPaise)))
    && text.includes(money(BigInt(c.expected.maturityPaise)))
    && /MATCH|DIFFERS|CANNOT CHECK/.test(text)
    && scan(text).length === 0
    && text.includes('A difference means your bank used a different one');
  if (ok) statementOk += 1;
}
report('P10 statements complete', `${statementOk} of ${sample.length}`);
check('P10 every sampled statement is complete and free of the 17 forbidden terms', statementOk === sample.length && sample.length === 200, { statementOk, of: sample.length });

const TZ_SCRIPT = `
import { checkRecurringDeposit, rdStatementText } from '${join(here, '..', 'rd.mjs')}';
const r = checkRecurringDeposit({ amountPaise: 500000n, rateMicro: 700n, instalments: 24, tdsPct: 10, creditedPaise: 12819157n });
process.stdout.write(rdStatementText(r, { terms: 'terms', dates: '', tdsLabel: '10% of the interest' }));
`;
const outputs = ['UTC', 'Asia/Calcutta', 'America/Los_Angeles'].map((tz) => execFileSync(process.execPath, ['--input-type=module', '-e', TZ_SCRIPT], { env: { ...process.env, TZ: tz } }).toString());
check('P11 identical output under TZ=UTC, Asia/Calcutta and America/Los_Angeles', outputs[0] === outputs[1] && outputs[1] === outputs[2] && outputs[0].length > 0, { lengths: outputs.map((o) => o.length) });

const payoffSource = readFileSync(join(here, '..', 'payoff.mjs'), 'utf8');
const depositPage = readFileSync(join(here, '..', 'deposit-maturity-check.html'), 'utf8');
let passed = false;
try { assertDateIdentity(payoffSource, { 'deposit-maturity-check.html': depositPage }); passed = true; } catch (error) { passed = false; }
check('the date helpers in the deposit page are the text in payoff.mjs', passed, {});
const depositSource = readFileSync(join(here, '..', 'deposit.mjs'), 'utf8');
const sharedTax = /export function tdsPaise[\s\S]*?\n}/.exec(depositSource);
check('the tax function the RD page imports is the one the deposit page carries', sharedTax !== null && depositPage.includes(sharedTax[0].replace(/^export /, '')), {});
check('a ₹1.01 gap from both conventions is neither of them', conventionFor(101n, 0n, 0n) === 'neither' && instalmentValue(500000n, 700n, 1) > 0n, {});

console.log(fails === 0 ? 'rd-crosscheck: all checks passed' : `rd-crosscheck: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
