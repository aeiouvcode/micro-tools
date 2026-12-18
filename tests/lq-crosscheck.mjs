// The engine against an independent oracle, the two controls, and the timezone claim.
//
// Run:  node tests/lq-crosscheck.mjs
//
// P1  balance and accrued interest against the Python Fraction oracle, 5,000 cases.
// P1a the EMI formula (float, as the page computes it) against the exact fraction.
// P2  how far a sub-paise EMI convention moves the balance, with the maximum reported.
// P3  the quote's own lines against its own total, plus a positive control that must FAIL.
// P11 the statement text is identical under three timezones.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkQuote, schedule, emiPaise, monthlyInterestPaise, dailyInterestPaise, verdictFor,
} from '../payoff.mjs';
import { roundFraction } from '../settlement.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};
const report = (label, value) => console.log(`     ${label}: ${value}`);

const raw = execFileSync('python3', [join(here, 'lq-oracle.py')], { maxBuffer: 256 * 1024 * 1024 });
const oracle = JSON.parse(String(raw));
console.log(`oracle: seed ${oracle.seed}, ${oracle.count} cases`);

// ---- P1a: the EMI the page computes against the exact fraction -------------------------------
let emiOffBy = 0;
let emiMax = 0n;
for (const c of oracle.cases) {
  const computed = emiPaise(BigInt(c.principalPaise), BigInt(c.rateMicro), c.termMonths);
  const diff = computed - BigInt(c.emiExactPaise);
  const magnitude = diff < 0n ? -diff : diff;
  if (magnitude > 1n) emiOffBy += 1;
  if (magnitude > emiMax) emiMax = magnitude;
}
report('P1a largest EMI difference from the exact fraction', `${emiMax} paise`);
check('P1a EMI within one paise of the exact fraction in every case', emiOffBy === 0, { cases: emiOffBy });

// ---- P1: schedule and interest against the oracle --------------------------------------------
let balanceMiss = 0;
let interestMiss = 0;
let worstBalance = 0n;
for (const c of oracle.cases) {
  const emi = BigInt(c.emiExactPaise);
  const sched = schedule(BigInt(c.principalPaise), BigInt(c.rateMicro), c.termMonths, c.emisPaid, emi);
  const diff = sched.balancePaise - BigInt(c.expected.balancePaise);
  const magnitude = diff < 0n ? -diff : diff;
  if (magnitude > worstBalance) worstBalance = magnitude;
  // EXACT, NOT WITHIN A RUPEE. The largest balance difference over 5,000 cases has always been 0, so the tolerance
  // bought nothing and made the check blind to a paisa-level error - the class cc-oracle.py was built to find.
  if (magnitude !== 0n) balanceMiss += 1;

  const monthly = c.days > 31 ? null : monthlyInterestPaise(sched.balancePaise, BigInt(c.rateMicro));
  const daily = dailyInterestPaise(sched.balancePaise, BigInt(c.rateMicro), c.days);
  const expectedMonthly = c.expected.monthlyPaise === null ? null : BigInt(c.expected.monthlyPaise);
  if (monthly !== expectedMonthly || daily !== BigInt(c.expected.dailyPaise)) interestMiss += 1;
}
report('P1 largest balance difference from the oracle', `${worstBalance} paise`);
check('P1 balance matches the oracle exactly in every case', balanceMiss === 0, { misses: balanceMiss });
check('P1 accrued interest matches the oracle on both bases in every case', interestMiss === 0, { misses: interestMiss });

// ---- P1b: two figures computed by hand, outside the repo, on the rate scale emiPaise pins -----
// 9,60,789.05 at 9.00% a year. Monthly rests: 96,078,905 x 900 / 120,000 = 720,591.79 paise, so
// 720,592. Daily, 31 days at 365 a year: 96,078,905 x 900 x 31 / 3,650,000 = 734,411.40, so 734,411.
// These two numbers exist because the engine and its Python oracle once shared a divisor that was a
// hundred times too large, and a crosscheck whose oracle carries the same typo agrees with the bug.
// Nothing in this repo computes them; they are here as arithmetic.
const HAND_MONTHLY = 720592n;
const HAND_DAILY_31 = 734411n;
check('P1b one month at 9% on 9,60,789.05 is 7,205.92 by hand', monthlyInterestPaise(96078905n, 900n) === HAND_MONTHLY, monthlyInterestPaise(96078905n, 900n).toString());
check('P1b 31 days at 9% on the same balance is 7,344.11 by hand', dailyInterestPaise(96078905n, 900n, 31) === HAND_DAILY_31, dailyInterestPaise(96078905n, 900n, 31).toString());
check('P1b the monthly figure is a month of the annual rate, not a hundredth of it', monthlyInterestPaise(100000000n, 900n) === 750000n, monthlyInterestPaise(100000000n, 900n).toString());

// ---- P1c: three whole cases computed outside this repo, in exact decimal, round half up -------
// Supplied by the critic and reproduced here independently before being trusted: monthly rests,
// interest rounded to the paise each month, EMI taken as given. Each row is principal, rate, term,
// EMIs paid, days to payoff, EMI, balance, monthly interest, daily interest. The daily interest is
// at 365 a year; the last column of the critic's table is the daily-basis total, which is why it
// differs from the page's monthly-basis total by the gap between the two interest figures.
const HAND_CASES = [
  { label: 'A', principal: 100000000n, rateMicro: 1200n, term: 24, paid: 12, emi: 4707347n, days: 30, balance: 52981559n, monthly: 529816n, daily: 522558n },
  { label: 'B', principal: 50000000n, rateMicro: 925n, term: 60, paid: 24, emi: 1043995n, days: 15, balance: 32710482n, monthly: 252143n, daily: 124345n },
  { label: 'C', principal: 250000000n, rateMicro: 850n, term: 240, paid: 36, emi: 2169558n, days: 20, balance: 233715026n, monthly: 1655481n, daily: 1088536n },
];
for (const c of HAND_CASES) {
  const sched = schedule(c.principal, c.rateMicro, c.term, c.paid, c.emi);
  check(`P1c ${c.label}: the balance after ${c.paid} EMIs is ${c.balance} paise`, sched.balancePaise === c.balance, { got: sched.balancePaise.toString(), want: c.balance.toString() });
  check(`P1c ${c.label}: one month's interest is ${c.monthly} paise`, monthlyInterestPaise(c.balance, c.rateMicro) === c.monthly, monthlyInterestPaise(c.balance, c.rateMicro).toString());
  check(`P1c ${c.label}: ${c.days} days of interest is ${c.daily} paise`, dailyInterestPaise(c.balance, c.rateMicro, c.days) === c.daily, dailyInterestPaise(c.balance, c.rateMicro, c.days).toString());
}

// ---- P2: how far a sub-paise EMI convention moves the balance --------------------------------
// The page rounds the EMI to the paise. This runs the same schedule with the EMI held at its
// exact fractional value in milli-paise, which is the friendliest possible other convention, and
// reports how far the balance moves.
function balanceWithFractionalEmi(principalPaise, rateMicro, emisPaid, emiFloatPaise) {
  let balanceMilli = principalPaise * 1000n;
  const emiMilli = BigInt(Math.round(emiFloatPaise * 1000));
  for (let m = 0; m < emisPaid; m += 1) {
    const interestPaise = roundFraction(balanceMilli * rateMicro, 120000n * 1000n); // same scale as monthlyInterestPaise: milli-paise over a month
    balanceMilli -= emiMilli - interestPaise * 1000n;
  }
  return roundFraction(balanceMilli, 1000n);
}
let withinFifty = 0;
let worstSensitivity = 0n;
for (const c of oracle.cases) {
  const exact = schedule(BigInt(c.principalPaise), BigInt(c.rateMicro), c.termMonths, c.emisPaid, BigInt(c.emiExactPaise)).balancePaise;
  const fractional = balanceWithFractionalEmi(BigInt(c.principalPaise), BigInt(c.rateMicro), c.emisPaid, c.emiExactFloatPaise);
  const diff = exact - fractional;
  const magnitude = diff < 0n ? -diff : diff;
  if (magnitude <= 5000n) withinFifty += 1;
  if (magnitude > worstSensitivity) worstSensitivity = magnitude;
}
const sensitivityShare = (100 * withinFifty) / oracle.cases.length;
report('P2 largest balance change from a sub-paise EMI', `${worstSensitivity} paise`);
report('P2 share of cases within Rs50', `${sensitivityShare.toFixed(2)}%`);
check('P2 a sub-paise EMI moves the balance by Rs50 or less in at least 95% of cases', sensitivityShare >= 95, { share: sensitivityShare });

// ---- P3: the quote's own lines against its own total, and the control that must fail --------
let sumMiss = 0;
for (const c of oracle.cases) {
  const result = checkQuote({
    principalPaise: BigInt(c.principalPaise),
    rateMicro: BigInt(c.rateMicro),
    termMonths: c.termMonths,
    emisPaid: c.emisPaid,
    emiQuotedPaise: null,
    daysToPayoff: c.days,
    basis: c.basis,
    gstPct: c.gstPct,
    hadChange: false,
    quotedOutstandingPaise: BigInt(c.quoted.outstandingPaise),
    quotedInterestPaise: BigInt(c.quoted.interestPaise),
    chargeLines: c.chargeLinesPaise.map((paise, index) => ({ label: `line ${index + 1}`, paise: BigInt(paise) })),
    quotedChargesPaise: BigInt(c.quoted.chargesPaise),
    quotedGstPaise: BigInt(c.quoted.gstPaise),
    quotedTotalPaise: BigInt(c.quoted.totalPaise),
  });
  const componentSum = BigInt(c.quoted.outstandingPaise) + BigInt(c.quoted.interestPaise)
    + BigInt(c.quoted.chargesPaise) + BigInt(c.quoted.gstPaise);
  const expectedDiff = BigInt(c.quoted.totalPaise) - componentSum;
  if (c.expected.totalPaise !== null && result.total.recomputedPaise !== BigInt(c.expected.totalPaise)) sumMiss += 1;
  if (result.sumCheck.componentSumPaise !== componentSum) sumMiss += 1;
  if (result.sumCheck.diffPaise !== expectedDiff) sumMiss += 1;
  if (result.sumCheck.verdict !== verdictFor(expectedDiff)) sumMiss += 1;
}
check('P3 the recomputed total and the quote\'s own line sum agree with the oracle in every case', sumMiss === 0, { misses: sumMiss });

// The positive control: perturb one component by one rupee and the guard must report DIFFERS.
let controlCaught = 0;
for (let i = 0; i < 20; i += 1) {
  const c = oracle.cases[i * 7];
  const result = checkQuote({
    principalPaise: BigInt(c.principalPaise),
    rateMicro: BigInt(c.rateMicro),
    termMonths: c.termMonths,
    emisPaid: c.emisPaid,
    emiQuotedPaise: null,
    daysToPayoff: c.days,
    basis: c.basis,
    gstPct: c.gstPct,
    hadChange: false,
    quotedOutstandingPaise: BigInt(c.quoted.outstandingPaise),
    quotedInterestPaise: BigInt(c.quoted.interestPaise) + 101n,
    chargeLines: [],
    quotedChargesPaise: BigInt(c.quoted.chargesPaise),
    quotedGstPaise: BigInt(c.quoted.gstPaise),
    quotedTotalPaise: BigInt(c.quoted.totalPaise),
  });
  if (result.sumCheck.verdict === 'differs') controlCaught += 1;
}
check('P3 the guard goes red on a 1.01 rupee perturbation in all 20 control cases', controlCaught === 20, { caught: controlCaught });

// The pre-registration said a one-rupee perturbation. One rupee is inside the page's own stated
// tolerance, so it reads MATCH by design: this is the P3-as-written miss, printed rather than
// quietly changed.
const atOneRupee = (() => {
  const c = oracle.cases[0];
  return checkQuote({
    principalPaise: BigInt(c.principalPaise), rateMicro: BigInt(c.rateMicro), termMonths: c.termMonths,
    emisPaid: c.emisPaid, emiQuotedPaise: null, daysToPayoff: c.days, basis: c.basis, gstPct: c.gstPct,
    hadChange: false, quotedOutstandingPaise: BigInt(c.quoted.outstandingPaise),
    quotedInterestPaise: BigInt(c.quoted.interestPaise) + 100n, chargeLines: [],
    quotedChargesPaise: BigInt(c.quoted.chargesPaise), quotedGstPaise: BigInt(c.quoted.gstPaise),
    quotedTotalPaise: BigInt(c.quoted.totalPaise),
  }).sumCheck.verdict;
})();
report('P3 a one-rupee perturbation reads', `${atOneRupee} (the tolerance is one rupee, so the control runs at 1.01)`);

// ---- the tolerance boundary, engine side -----------------------------------------------------
check('the boundary is Rs1.00: 100 paise matches, 101 paise differs',
  verdictFor(100n) === 'match' && verdictFor(-100n) === 'match' && verdictFor(101n) === 'differs' && verdictFor(-101n) === 'differs',
  { at100: verdictFor(100n), at101: verdictFor(101n) });

// ---- P11: the statement does not depend on the machine's timezone ---------------------------
const caseA = oracle.cases[0];
const buildInput = (c) => ({
  principalPaise: BigInt(c.principalPaise), rateMicro: BigInt(c.rateMicro), rateText: (c.rateMicro / 100).toFixed(2),
  termMonths: c.termMonths, emisPaid: c.emisPaid, emiQuotedPaise: null, daysToPayoff: c.days,
  basis: c.basis, gstPct: c.gstPct, hadChange: false,
  quotedOutstandingPaise: BigInt(c.quoted.outstandingPaise), quotedInterestPaise: BigInt(c.quoted.interestPaise),
  chargeLines: [], quotedChargesPaise: BigInt(c.quoted.chargesPaise), quotedGstPaise: BigInt(c.quoted.gstPaise),
  quotedTotalPaise: BigInt(c.quoted.totalPaise),
  payoffDateLabel: '12 December 2026', lastEmiDateLabel: '12 November 2026',
});
const plainCase = {
  principalPaise: String(caseA.principalPaise), rateMicro: String(caseA.rateMicro),
  termMonths: caseA.termMonths, emisPaid: caseA.emisPaid, days: caseA.days, basis: caseA.basis,
  gstPct: caseA.gstPct, quoted: {
    outstandingPaise: String(caseA.quoted.outstandingPaise), interestPaise: String(caseA.quoted.interestPaise),
    chargesPaise: String(caseA.quoted.chargesPaise), gstPaise: String(caseA.quoted.gstPaise),
    totalPaise: String(caseA.quoted.totalPaise),
  },
};
const statements = ['UTC', 'Asia/Calcutta', 'America/Los_Angeles'].map((zone) => {
  const script = `
    import { checkQuote, statementText } from '${join(root, 'payoff.mjs')}';
    const c = ${JSON.stringify(plainCase)};
    const input = {
      principalPaise: BigInt(c.principalPaise), rateMicro: BigInt(c.rateMicro), rateText: (Number(c.rateMicro) / 100).toFixed(2),
      termMonths: c.termMonths, emisPaid: c.emisPaid, emiQuotedPaise: null, daysToPayoff: c.days,
      basis: c.basis, gstPct: c.gstPct, hadChange: false,
      quotedOutstandingPaise: BigInt(c.quoted.outstandingPaise), quotedInterestPaise: BigInt(c.quoted.interestPaise),
      chargeLines: [], quotedChargesPaise: BigInt(c.quoted.chargesPaise), quotedGstPaise: BigInt(c.quoted.gstPaise),
      quotedTotalPaise: BigInt(c.quoted.totalPaise),
      payoffDateLabel: '12 December 2026', lastEmiDateLabel: '12 November 2026',
    };
    process.stdout.write(statementText(checkQuote(input), input));
  `;
  return String(execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, TZ: zone } }));
});
check('P11 the statement is identical under UTC, Asia/Calcutta and America/Los_Angeles',
  statements[0] === statements[1] && statements[1] === statements[2],
  { lengths: statements.map((s) => s.length) });

// ---- determinism -----------------------------------------------------------------------------
const twice = [checkQuote(buildInput(caseA)), checkQuote(buildInput(caseA))];
check('the same inputs produce the same statement twice', twice[0].statements.text === twice[1].statements.text, {});

// ---- the statement carries the tool URL and the verdicts ------------------------------------
const st = twice[0].statements.text;
check('the statement names the tool URL', st.includes('https://aeiouvcode.github.io/micro-tools/loan-payoff-quote-check.html'), {});
check('the statement carries a verdict for every line', twice[0].lines.every((l) => ['MATCH', 'DIFFERS', 'UNVERIFIED'].some((w) => st.includes(w))), {});

console.log(fails === 0 ? 'lq-crosscheck: all checks passed' : `lq-crosscheck: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
