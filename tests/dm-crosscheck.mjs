// The deposit engine against an independent oracle, the refusal guard in both directions, and the
// two controls that must be able to fire.
//
// Run:  node tests/dm-crosscheck.mjs
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { checkDeposit, valuePerQuarter, valueAtMaturityOnly, tdsPaise, verdictFor, statementText, TOOL_URL } from '../deposit.mjs';
import { assertDateIdentity } from './date-identity.mjs';

const here = dirname(fileURLToPath(import.meta.url));
let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};
const report = (label, value) => console.log(`     ${label}: ${value}`);

const oracle = JSON.parse(String(execFileSync('python3', [join(here, 'dm-oracle.py')], { maxBuffer: 256 * 1024 * 1024 })));
console.log(`oracle: seed ${oracle.seed}, ${oracle.count} cases`);

let misses = 0;
let worst = 0n;
let withinFifty = 0;
let worstSensitivity = 0n;
for (const c of oracle.cases) {
  const principal = BigInt(c.principalPaise);
  const rate = BigInt(c.rateMicro);
  const expected = c.expected;

  const perQuarter = valuePerQuarter(principal, rate, c.quarters);
  const atMaturity = valueAtMaturityOnly(principal, rate, c.quarters);
  const interest = perQuarter - principal;
  const tax = tdsPaise(interest, c.tdsPct);

  const diffs = [
    perQuarter - BigInt(expected.perQuarterPaise),
    atMaturity - BigInt(expected.atMaturityPaise),
    interest - BigInt(expected.interestPaise),
    tax - BigInt(expected.tdsPaise),
    perQuarter - tax - BigInt(expected.maturityPaise),
  ].map((d) => (d < 0n ? -d : d));
  const worstHere = diffs.reduce((a, b) => (a > b ? a : b), 0n);
  if (worstHere > worst) worst = worstHere;
  // EXACT, NOT WITHIN A RUPEE. The two implementations were compared with a 100-paisa tolerance, and the largest
  // difference they have ever shown over 5,000 cases is 0 - so the tolerance was buying nothing and hiding the one
  // class the oracle exists to catch: a rounding error of a paisa or two, which is exactly what cc-oracle.py found
  // when it was wired. A tolerance is a decision to be blind to small differences; it needs a reason, and there is none.
  if (worstHere !== 0n) misses += 1;

  const sensitivity = atMaturity - perQuarter;
  const magnitude = sensitivity < 0n ? -sensitivity : sensitivity;
  if (magnitude <= 5000n) withinFifty += 1;
  if (magnitude > worstSensitivity) worstSensitivity = magnitude;
}
report('P1 largest difference from the oracle', `${worst} paise`);
check('P1 value, interest, tax and maturity match the oracle exactly in every case', misses === 0, { misses });

const share = (100 * withinFifty) / oracle.cases.length;
report('P2 largest change from rounding only at maturity', `${worstSensitivity} paise`);
report('P2 share within Rs50', `${share.toFixed(2)}%`);
check('P2 rounding only at maturity moves the value by Rs50 or less in at least 95% of cases', share >= 95, { share });

// P3: the identity guard holds on every case, and fires on a Rs1.01 perturbation of the credit.
let identity = 0;
for (const c of oracle.cases) {
  const result = checkDeposit({
    principalPaise: BigInt(c.principalPaise), rateMicro: BigInt(c.rateMicro), quarters: c.quarters,
    tdsPct: c.tdsPct, creditedPaise: BigInt(c.creditedPaise),
  });
  const expectedSum = BigInt(c.expected.perQuarterPaise) - BigInt(c.expected.tdsPaise);
  if (result.sumCheck.componentSumPaise === expectedSum) identity += 1;
}
check('P3 principal + interest - tax equals the recomputed maturity in every case', identity === oracle.cases.length, { identity, of: oracle.cases.length });

const base = oracle.cases[0];
const fireOn = (creditedDelta) => checkDeposit({
  principalPaise: BigInt(base.principalPaise), rateMicro: BigInt(base.rateMicro), quarters: base.quarters,
  tdsPct: base.tdsPct, creditedPaise: BigInt(base.expected.maturityPaise) + creditedDelta,
}).total.verdict;
check('P3 the guard fires at Rs1.01 and does not fire at Rs1.00', fireOn(101n) === 'differs' && fireOn(100n) === 'match', { at101: fireOn(101n), at100: fireOn(100n) });

// P4b: the refusal guard fires on a flag and must NOT fire without one.
const refused = checkDeposit({
  principalPaise: BigInt(base.principalPaise), rateMicro: BigInt(base.rateMicro), quarters: base.quarters,
  tdsPct: base.tdsPct, creditedPaise: BigInt(base.creditedPaise), refuse: ['The deposit was closed before maturity.'],
});
check('P4b a flagged deposit refuses with no number on any line',
  refused.refused === true && refused.lines.every((line) => line.recomputedPaise === null && line.verdict === 'cannot-check'), refused.lines);
const notRefused = checkDeposit({
  principalPaise: BigInt(base.principalPaise), rateMicro: BigInt(base.rateMicro), quarters: base.quarters,
  tdsPct: base.tdsPct, creditedPaise: BigInt(base.creditedPaise), refuse: [],
});
check('P4b an unflagged deposit computes every line', notRefused.refused === false && notRefused.lines.every((line) => line.recomputedPaise !== null), notRefused.lines);

check('the tolerance boundary is one rupee', verdictFor(100n) === 'match' && verdictFor(101n) === 'differs', {});


// ---- P4b: the refusal path across the whole set, in both directions -------------------------
let flaggedRefused = 0;
let flaggedTotal = 0;
let unflaggedRefused = 0;
let unflaggedTotal = 0;
let unflaggedBlank = 0;
oracle.cases.forEach((c, index) => {
  const flagged = index % 7 === 0;
  const refuse = flagged ? ['A constructed refusal reason.'] : [];
  const result = checkDeposit({
    principalPaise: BigInt(c.principalPaise), rateMicro: BigInt(c.rateMicro), quarters: c.quarters,
    tdsPct: c.tdsPct, creditedPaise: BigInt(c.creditedPaise), refuse,
  });
  if (flagged) {
    flaggedTotal += 1;
    if (result.refused && result.lines.every((line) => line.verdict === 'cannot-check' && line.recomputedPaise === null)) flaggedRefused += 1;
  } else {
    unflaggedTotal += 1;
    if (result.refused) unflaggedRefused += 1;
    if (result.lines.some((line) => line.recomputedPaise === null)) unflaggedBlank += 1;
  }
});
report('P4b flagged cases refused', `${flaggedRefused} of ${flaggedTotal}`);
report('P4b unflagged cases refused', `${unflaggedRefused} of ${unflaggedTotal}`);
check('P4b every flagged case refuses with no figure', flaggedRefused === flaggedTotal && flaggedTotal > 0, { flaggedRefused, flaggedTotal });
check('P4b no unflagged case refuses, and none leaves a line blank', unflaggedRefused === 0 && unflaggedBlank === 0, { unflaggedRefused, unflaggedBlank });

// ---- P10: the statement, on 200 sampled deposits -------------------------------------------
const TERMS = ['entitled', 'illegal', 'you must', 'recover', 'section', '§', 'RBI', 'ombudsman', 'unlawful', 'guarantee', 'sue', 'complaint'];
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
let statementOk = 0;
const sample = oracle.cases.filter((c, index) => index % 25 === 0).slice(0, 200);
for (const c of sample) {
  const result = checkDeposit({
    principalPaise: BigInt(c.principalPaise), rateMicro: BigInt(c.rateMicro), quarters: c.quarters,
    tdsPct: c.tdsPct, creditedPaise: BigInt(c.creditedPaise),
  });
  const text = statementText(result, { terms: 'the terms', dates: '', tdsLabel: c.tdsPct + '% of the interest' });
  const hasLabels = ['Principal', 'Interest to maturity', 'Tax deducted at source', 'Maturity value'].every((label) => text.includes(label));
  const hasUrl = text.includes(TOOL_URL);
  const hasCredited = text.includes(money(BigInt(c.creditedPaise)));
  const hasRecomputed = text.includes(money(BigInt(c.expected.maturityPaise)));
  const hasVerdict = /MATCH|DIFFERS|UNVERIFIED/.test(text);
  const clean = scan(text).length === 0;
  if (hasLabels && hasUrl && hasCredited && hasRecomputed && hasVerdict && clean) statementOk += 1;
}
report('P10 statements complete and free of advice terms', `${statementOk} of ${sample.length}`);
check('P10 every sampled statement carries the URL, the labels, both figures, a verdict, and no advice term', statementOk === sample.length && sample.length === 200, { statementOk, of: sample.length });

// ---- P11: the same input under three timezones --------------------------------------------
const TZ_SCRIPT = `
import { checkDeposit, statementText } from '${join(here, '..', 'deposit.mjs')}';
const r = checkDeposit({ principalPaise: 50000000n, rateMicro: 710n, quarters: 8, tdsPct: 10, creditedPaise: 56850800n, quotedInterestPaise: 7612000n, quotedTdsPaise: 761200n });
process.stdout.write(statementText(r, { terms: 'terms', dates: '', tdsLabel: '10% of the interest' }));
`;
const outputs = ['UTC', 'Asia/Calcutta', 'America/Los_Angeles'].map((tz) => execFileSync(process.execPath, ['--input-type=module', '-e', TZ_SCRIPT], { env: { ...process.env, TZ: tz } }).toString());
check('P11 identical output under TZ=UTC, Asia/Calcutta and America/Los_Angeles', outputs[0] === outputs[1] && outputs[1] === outputs[2] && outputs[0].length > 0, { lengths: outputs.map((o) => o.length) });

// ---- the fork guard: a mutated date helper must be rejected -------------------------------
const payoffSource = readFileSync(join(here, '..', 'payoff.mjs'), 'utf8');
const page = readFileSync(join(here, '..', 'deposit-maturity-check.html'), 'utf8');
let passed = false;
try { assertDateIdentity(payoffSource, { 'deposit-maturity-check.html': page }); passed = true; } catch (error) { passed = false; }
check('the date helpers in this page are the text in payoff.mjs', passed, {});
const mutated = payoffSource.replace("return Number(m[3]) + ' ' + MONTH_NAMES", "return Number(m[3]) + ', ' + MONTH_NAMES");
let rejected = false;
try { assertDateIdentity(mutated, { 'deposit-maturity-check.html': page }); } catch (error) { rejected = true; }
check('the fork guard fires on a mutated copy of the date helper', rejected && mutated !== payoffSource, { changed: mutated !== payoffSource });

console.log(fails === 0 ? 'dm-crosscheck: all checks passed' : `dm-crosscheck: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
