// The passbook interest engine against an independent implementation, and the tolerance against its own rule.
//
// Run:  node tests/epf-interest.mjs
//
// The oracle is written from para 60(2)(a) as the paragraph states it, not as the engine computes it: the year's
// opening balance (less withdrawals) for twelve months, each withdrawal for the months before it was taken, each
// contribution from the first day of the month after it was credited. The engine works month by month over an earning
// balance; the oracle works over the three terms the paragraph names. Two routes to the same figure, in exact integer
// arithmetic, and a difference is a defect in one of them.
import { passbookInterest, inputFault, roundToRupee, toPaise, toRateHundredths, TOLERANCE_PAISE } from '../epf-interest.mjs';

let checks = 0;
const failures = [];
function ok(condition, label) {
  checks += 1;
  if (!condition) failures.push(label);
}
function equal(actual, expected, label) {
  ok(String(actual) === String(expected), `${label}: expected ${expected}, got ${actual}`);
}

/** The oracle: para 60(2)(a) term by term, in paise-months, exact. */
function oraclePaiseMonths(openingPaise, contributions, withdrawals) {
  const opening = BigInt(openingPaise);
  const totalWithdrawn = withdrawals.reduce((sum, w) => sum + BigInt(w.paise), 0n);
  // (i) the opening balance less sums withdrawn, for twelve months
  let paiseMonths = (opening - totalWithdrawn) * 12n;
  // (ii) sums withdrawn, from the beginning of the year to the last day of the month preceding withdrawal
  for (const w of withdrawals) paiseMonths += BigInt(w.paise) * BigInt(w.month - 1);
  // (iii) sums credited after the year began, from the first day of the month succeeding the month of credit
  contributions.forEach((c, index) => { paiseMonths += BigInt(c) * BigInt(12 - (index + 1)); });
  return paiseMonths;
}

function oracleInterest(openingPaise, contributions, withdrawals, rateHundredths) {
  return roundToRupee((oraclePaiseMonths(openingPaise, contributions, withdrawals) * BigInt(rateHundredths)) / 120000n);
}

// A small deterministic generator: the same 200 passbooks on every run, so a failure is reproducible by name.
function generator(seed) {
  let state = seed;
  const next = (max) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state % max;
  };
  return next;
}

const next = generator(20261216);
let compared = 0;
for (let n = 0; n < 200; n += 1) {
  const openingPaise = BigInt(next(400000)) * 100n;               // up to 4 lakh rupees
  const contributions = Array.from({ length: 12 }, () => BigInt(next(3000)) * 100n);
  // A withdrawal can only come out of a balance that is there, which is what makes the paragraph's three-term form
  // valid: its first term subtracts every withdrawal from the opening balance, and that is only the same arithmetic as
  // the engine's month-by-month earning balance when the withdrawal never exceeds what the account held.
  const withdrawals = [];
  if (next(3) === 0) {
    const month = 1 + next(12);
    // Out of the opening balance alone. A withdrawal funded by a contribution credited the same month sits on a
    // modelling question the paragraph does not answer - whether that contribution is in the account before the
    // withdrawal is taken - and this oracle is not the place to settle it. The engine's month-by-month form handles it;
    // the paragraph's three-term form is only equal to it when the withdrawal comes out of what the year opened with.
    const take = BigInt(next(50000)) * 100n;
    if (take <= openingPaise) withdrawals.push({ month, paise: take });
  }
  const rateHundredths = BigInt([725, 800, 815, 825, 850, 910][next(6)]);

  const engine = passbookInterest({ openingPaise, contributionsPaise: contributions, withdrawals, rateHundredths });
  const want = oracleInterest(openingPaise, contributions, withdrawals, rateHundredths);
  if (engine.schemePaise !== want) {
    ok(false, `passbook ${n}: engine ${engine.schemePaise} against oracle ${want}`);
  }
  compared += 1;
}
ok(compared === 200, `200 passbooks compared, ${compared} run`);

// The closing-balance figure, checked the same way: the oracle sums each month's closing balance.
function oracleClosing(openingPaise, contributions, withdrawals) {
  let balance = BigInt(openingPaise);
  let paiseMonths = 0n;
  for (let m = 0; m < 12; m += 1) {
    const w = withdrawals.filter((x) => x.month === m + 1).reduce((sum, x) => sum + BigInt(x.paise), 0n);
    balance += BigInt(contributions[m]) - w;
    paiseMonths += balance;
  }
  return paiseMonths;
}
const next2 = generator(777);
for (let n = 0; n < 200; n += 1) {
  const openingPaise = BigInt(next2(400000)) * 100n;
  const contributions = Array.from({ length: 12 }, () => BigInt(next2(3000)) * 100n);
  let withdrawals = [];
  if (next2(2) === 0) {
    const month = 1 + next2(12);
    const take = BigInt(next2(50000)) * 100n;
    if (take <= openingPaise) withdrawals = [{ month, paise: take }];
  }
  const rateHundredths = 825n;
  const engine = passbookInterest({ openingPaise, contributionsPaise: contributions, withdrawals, rateHundredths });
  const want = roundToRupee((oracleClosing(openingPaise, contributions, withdrawals) * rateHundredths) / 120000n);
  if (engine.closingPaise !== want) ok(false, `closing passbook ${n}: engine ${engine.closingPaise} against oracle ${want}`);
}
ok(true, 'closing-balance figure compared over 200 passbooks');

// Rounding: fifty paise counts as the next higher rupee, and nothing else moves.
equal(roundToRupee(12350n), 12400n, 'twelve rupees fifty paise rounds up');
equal(roundToRupee(12349n), 12300n, 'twelve rupees forty-nine paise rounds down');
equal(roundToRupee(0n), 0n, 'nothing stays nothing');

// The tolerance, against the rule that produced it: twelve months of fifty paise plus the annual rounding.
equal(TOLERANCE_PAISE, 650n, 'the tolerance is 650 paise');
const flat = { openingPaise: 20000000n, contributionsPaise: Array(12).fill(500000n), rateHundredths: 825n };
const scheme = passbookInterest(flat).schemePaise;
ok(passbookInterest({ ...flat, creditedPaise: scheme + 650n }).verdict === 'MATCH_ROUNDING', '650 paise away reads as a match, named as rounding');
ok(passbookInterest({ ...flat, creditedPaise: scheme + 651n }).verdict === 'HIGHER', '651 paise away does not read as a match');
ok(passbookInterest({ ...flat, creditedPaise: scheme }).verdict === 'MATCH', 'an exact figure reads as a match');

// The convention: a passbook credited on closing balances is explained, not accused.
const closingFigure = passbookInterest(flat).closingPaise;
equal(passbookInterest({ ...flat, creditedPaise: closingFigure }).verdict, 'CONVENTION_HIGHER', 'the closing-balance figure is explained as the convention, above the Scheme');

// The pre-registered P1: the gap is one month's interest on the year's total contributions.
const gap = passbookInterest(flat).conventionGapExactPaise;
equal(gap, 41250n, "P1 measured: the gap is 412.50 rupees on the pre-registered passbook, twelve months of interest on one month's contribution");

// The wrong-document case: a row that cannot come from a passbook names the row and stops.
const fault = inputFault({ openingPaise: 100000n, contributionsPaise: Array(12).fill(0n), withdrawals: [{ month: 3, paise: 200000n }] });
ok(fault && fault.row === 3, `a withdrawal larger than the balance is caught at its row: ${JSON.stringify(fault)}`);
ok(inputFault({ openingPaise: 100000n, contributionsPaise: Array(12).fill(100000n) }) === null, 'a plain passbook passes the fault check');

// Parsing: what the reader types.
equal(toPaise('1,20,000'), 12000000n, 'Indian comma grouping parses');
equal(toPaise('120000.5'), 12000050n, 'one decimal place parses to paise');
equal(toPaise('12.345'), null, 'three decimals is not a rupee amount');
equal(toRateHundredths('8.25'), 825n, 'the declared rate parses to hundredths of a percent');
equal(toRateHundredths('0'), null, 'a zero rate is not a rate');

if (failures.length) {
  console.error(`epf-interest: ${failures.length} of ${checks} checks failed`);
  for (const f of failures) console.error('  - ' + f);
  process.exit(1);
}
console.log(`epf-interest: ${checks} checks, 400 passbooks against the oracle, all passed`);
