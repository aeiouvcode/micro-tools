// The rent receipt and HRA claim, measured against the pre-registration.
//
// Run:  node tests/rh-crosscheck.mjs
//
// Three things here, and they are separate on purpose:
//   1. the cases the pre-registration named, asserted by value, so a miss is a miss and not a rewrite;
//   2. the property that a monthly figure times twelve is the annual figure, with no drift;
//   3. 5,000 random cases against an implementation written a different way (tests/rh-oracle.py, Decimal),
//      because an engine checked only against itself agrees with itself.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hraClaim, toPaise, toPercentHundredths, limbRows } from '../rent-hra.mjs';
import { formatMoney } from '../money.mjs';

const here = dirname(fileURLToPath(import.meta.url));

let checks = 0;
const failures = [];
function ok(condition, label) {
  checks += 1;
  if (!condition) failures.push(label);
}
function equal(actual, expected, label) {
  ok(String(actual) === String(expected), `${label}: expected ${expected}, got ${actual}`);
}

const rupees = (n) => BigInt(n) * 100n;
const r = (paise) => formatMoney(paise);

// THE ANCHOR, tier 3, from ANCHORS.md: salary-calculator.in's worked example for a Level 10 officer on the old regime.
// Salary is basic plus dearness allowance (Rs 67,000 + 63 per cent = Rs 1,09,210 a month), rent Rs 25,000 a month,
// HRA Rs 20,100 a month, 12 months, floor 10 per cent, 50 per cent cap. Their stated exemption is Rs 1,68,948 and the
// rent limb is what limits it. The expected figure comes from their arithmetic, not from this engine.
const anchored = hraClaim({
  basicMonthlyPaise: 10921000n,
  hraMonthlyPaise: 2010000n,
  rentMonthlyPaise: 2500000n,
  months: 12,
  floorPercentHundredths: 1000,
  capMetroPercentHundredths: 5000,
  capOtherPercentHundredths: 4000,
  capChoice: 'metro',
  receiptsPaise: []
});
ok(anchored && formatMoney(anchored.exemption) === '\u20b91,68,948.00', 'ANCHOR (tier 3, salary-calculator.in): the published Rs 1,68,948 is reproduced');
ok(anchored && anchored.limiting.length === 1 && anchored.limiting[0] === 'rentLessFloor', 'ANCHOR: the rent limb is named as limiting, as the source states');
ok(anchored && formatMoney(anchored.values.hra) === '\u20b92,41,200.00' && formatMoney(anchored.values.cap) === '\u20b96,55,260.00', 'ANCHOR: the other two limbs match the source too');

// THE CAP ANCHOR, tier 3, from ANCHORS.md: dealplexus.com's side-by-side, fetched 16 December 2026. Basic Rs 60,000 a
// month, HRA Rs 30,000 a month, rent Rs 33,000 a month, everything identical except the city. Their figures: the metro
// employee's exemption is Rs 3,24,000 (the rent limb), the non-metro employee's is Rs 2,88,000 because the 40 per cent
// ceiling binds. The Rs 36,000 gap is the cap and nothing else, which is exactly what the first anchor could not test.
const capInputs = {
  basicMonthlyPaise: 6000000n,
  hraMonthlyPaise: 3000000n,
  rentMonthlyPaise: 3300000n,
  months: 12,
  floorPercentHundredths: 1000,
  capMetroPercentHundredths: 5000,
  capOtherPercentHundredths: 4000,
  receiptsPaise: []
};
const capMetro = hraClaim({ ...capInputs, capChoice: 'metro' });
const capOther = hraClaim({ ...capInputs, capChoice: 'other' });
ok(capMetro && formatMoney(capMetro.exemption) === '\u20b93,24,000.00', 'CAP ANCHOR (tier 3, dealplexus): the metro employee gets Rs 3,24,000');
ok(capOther && formatMoney(capOther.exemption) === '\u20b92,88,000.00', 'CAP ANCHOR: the non-metro employee gets Rs 2,88,000');
ok(capOther && capOther.limiting.length === 1 && capOther.limiting[0] === 'cap', 'CAP ANCHOR: on the 40 per cent cap the cap is the binding limb');
ok(capMetro && capMetro.limiting.length === 1 && capMetro.limiting[0] === 'rentLessFloor', 'CAP ANCHOR: on the 50 per cent cap the rent limb binds instead');
ok(capMetro && capOther && formatMoney(capMetro.exemption - capOther.exemption) === '\u20b936,000.00', 'CAP ANCHOR: the gap between the two cities is Rs 36,000, which is the cap and nothing else');

function claim(basic, hra, rent, months, floorPct, capPct, receipts = []) {
  return hraClaim({
    basicMonthlyPaise: rupees(basic),
    hraMonthlyPaise: rupees(hra),
    rentMonthlyPaise: rupees(rent),
    months,
    floorPercentHundredths: toPercentHundredths(String(floorPct)),
    // Both caps are always supplied and the choice is always explicit, which is the point: the cap is a fact about
    // where the reader lives, not a number the engine can work out from the salary.
    capMetroPercentHundredths: toPercentHundredths(String(capPct === 40 ? 50 : capPct)),
    capOtherPercentHundredths: toPercentHundredths(String(capPct === 50 ? 40 : capPct)),
    capChoice: capPct === 50 ? 'metro' : 'other',
    receiptsPaise: receipts.map((x) => rupees(x)),
  });
}

// ---- 1. The cases the pre-registration named -------------------------------------------------------------

// P1: 50,000 basic, 20,000 HRA, 18,000 rent, metro. Limbs: 2,40,000 / 1,56,000 / 3,00,000.
{
  const c = claim(50000, 20000, 18000, 12, 10, 50, Array(12).fill(15000));
  equal(r(c.hraAnnual), '₹2,40,000.00', 'P1 HRA received');
  equal(r(c.rentLessFloor), '₹1,56,000.00', 'P1 rent less floor');
  equal(r(c.cap), '₹3,00,000.00', 'P1 cap');
  equal(r(c.exemption), '₹1,56,000.00', 'P1 exemption');
  equal(c.limiting.join(','), 'rentLessFloor', 'P1 limiting limb');
  equal(r(c.receiptsShortfall), '₹36,000.00', 'P7 receipts shortfall');
}

// P2: the same under the 40% cap. The cap falls to 2,40,000 and the answer does not move.
{
  const c = claim(50000, 20000, 18000, 12, 10, 40);
  equal(r(c.cap), '₹2,40,000.00', 'P2 cap');
  equal(r(c.exemption), '₹1,56,000.00', 'P2 exemption');
  equal(c.limiting.join(','), 'rentLessFloor', 'P2 limiting limb');
}

// The cap the statement prints is the one the reader chose, and both caps are carried so the page can show them.
{
  const metro = claim(50000, 20000, 18000, 12, 10, 50);
  const other = claim(50000, 20000, 18000, 12, 10, 40);
  equal(metro.capChoice, 'metro', 'cap choice carried back');
  equal(r(metro.capMetroPercent ? metro.cap : 0n), r(metro.cap), 'metro cap present');
  equal(String(metro.capPercentUsed), '5000', 'metro cap percentage used');
  equal(String(other.capPercentUsed), '4000', 'other cap percentage used');
  equal(r(metro.cap), '₹3,00,000.00', 'metro cap figure');
  equal(r(other.cap), '₹2,40,000.00', 'other cap figure');
}

// P3: rent 12,000. 1,44,000 - 60,000 = 84,000.
{
  const c = claim(50000, 20000, 12000, 12, 10, 50);
  equal(r(c.exemption), '₹84,000.00', 'P3 exemption');
  equal(c.limiting.join(','), 'rentLessFloor', 'P3 limiting limb');
}

// P4: HRA 8,000. The HRA received is now the smallest limb.
{
  const c = claim(50000, 8000, 18000, 12, 10, 50);
  equal(r(c.exemption), '₹96,000.00', 'P4 exemption');
  equal(c.limiting.join(','), 'hra', 'P4 limiting limb');
}

// P5: rent 6,000. 72,000 - 60,000 = 12,000, and not zero.
{
  const c = claim(50000, 20000, 6000, 12, 10, 50);
  equal(r(c.exemption), '₹12,000.00', 'P5 exemption');
  ok(c.exemption > 0n, 'P5 exemption is not zero');
}

// P6: rent exactly the floor. The limb is zero and the page must say zero.
{
  const c = claim(50000, 20000, 5000, 12, 10, 50);
  equal(r(c.exemption), '₹0.00', 'P6 exemption');
  equal(c.limiting.join(','), 'rentLessFloor', 'P6 limiting limb');
  ok(c.exemption === 0n, 'P6 exemption is exactly zero, not blank');
}

// P7's shortfall is asserted inside P1 above, from the same case.

// P8: a tie. HRA 18,000 and rent 18,000 with a 10% floor both give 1,80,000.
{
  const c = claim(50000, 18000, 18000, 12, 10, 50);
  equal(r(c.values.hra), '₹2,16,000.00', 'P8 HRA limb');
  equal(r(c.values.rentLessFloor), '₹1,56,000.00', 'P8 rent-less-floor limb');
  // Not a tie: 18,000 HRA is 2,16,000 against 1,56,000, so the rent limb still limits. The tie case needs the
  // HRA received to equal rent less the floor, which is rent 18,000 and HRA 13,000.
  const t = claim(50000, 13000, 18000, 12, 10, 50);
  equal(r(t.values.hra), '₹1,56,000.00', 'P8 tie HRA limb');
  equal(r(t.values.rentLessFloor), '₹1,56,000.00', 'P8 tie rent limb');
  equal(t.limiting.join(','), 'hra,rentLessFloor', 'P8 tie names both limbs');
}

// The three limbs always print, in a fixed order, whichever one limits.
{
  const c = claim(50000, 20000, 18000, 12, 10, 50);
  const rows = limbRows(c);
  equal(rows.length, 3, 'three limb rows');
  equal(rows.map((x) => x.limb).join(','), 'hra,rentLessFloor,cap', 'limb order');
  equal(rows.filter((x) => x.limiting).length, 1, 'one limiting limb on a non-tie');
}

// ---- 2. The property: monthly times months is the annual figure -------------------------------------------

{
  let seed = 20261214;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed;
  };
  for (let i = 0; i < 5000; i += 1) {
    const basic = next() % 450000 + 5000;
    const hra = next() % Math.floor(basic * 0.6);
    const rent = next() % Math.floor(basic * 0.9);
    const monthly = claim(basic, hra, rent, 12, 10, 50);
    const annual = hraClaim({
      basicMonthlyPaise: rupees(basic) * 12n,
      hraMonthlyPaise: rupees(hra) * 12n,
      rentMonthlyPaise: rupees(rent) * 12n,
      months: 1,
      floorPercentHundredths: toPercentHundredths('10'),
      capMetroPercentHundredths: toPercentHundredths('50'),
      capOtherPercentHundredths: toPercentHundredths('40'),
      capChoice: 'metro',
      receiptsPaise: [],
    });
    if (monthly.exemption !== annual.exemption || monthly.rentLessFloor !== annual.rentLessFloor) {
      ok(false, `P9 drift at case ${i}: ${monthly.exemption} vs ${annual.exemption}`);
      break;
    }
    if (i === 4999) ok(true, 'P9 no drift over 5,000 cases');
  }
}

// ---- 3. The independent implementation -------------------------------------------------------------------

const raw = execFileSync('python3', [join(here, 'rh-oracle.py')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const cases = raw.trim().split('\n').map((line) => JSON.parse(line));
ok(cases.length === 5008, `oracle produced 5,008 cases, got ${cases.length}`);

let differences = 0;
const firstDifferences = [];
for (const { in: input, out: expected } of cases) {
  const got = hraClaim({
    ...input,
    capMetroPercentHundredths: input.capPercentHundredths,
    capOtherPercentHundredths: input.capPercentHundredths,
    capChoice: 'metro',
  });
  const pairs = [
    ['basicAnnual', expected.basicAnnual],
    ['hraAnnual', expected.hraAnnual],
    ['rentAnnual', expected.rentAnnual],
    ['floorDeduction', expected.floorDeduction],
    ['rentLessFloor', expected.rentLessFloor],
    ['cap', expected.cap],
    ['exemption', expected.exemption],
    ['receiptsTotal', expected.receiptsTotal],
    ['receiptsShortfall', expected.receiptsShortfall],
  ];
  let differed = false;
  for (const [key, want] of pairs) {
    if (String(got[key]) !== String(want)) {
      differed = true;
      if (firstDifferences.length < 5) firstDifferences.push(`${key}: engine ${got[key]} oracle ${want}`);
    }
  }
  if (got.limiting.join(',') !== expected.limiting.join(',')) {
    differed = true;
    if (firstDifferences.length < 5) firstDifferences.push(`limiting: engine ${got.limiting} oracle ${expected.limiting}`);
  }
  if (differed) differences += 1;
}
equal(differences, 0, 'P10 differences against the independent implementation');
if (firstDifferences.length) for (const d of firstDifferences) console.log('  ' + d);

// ---- Result ----------------------------------------------------------------------------------------------

if (failures.length) {
  console.error(`rh-crosscheck: ${failures.length} of ${checks} checks failed`);
  for (const f of failures.slice(0, 20)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`rh-crosscheck: ${checks} checks passed, 5,008 oracle cases, 0 differences`);
