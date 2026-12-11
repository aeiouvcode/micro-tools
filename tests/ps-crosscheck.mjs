// Generates 5,000 payslips, runs the page's engine over them, and writes the cases and the engine's
// figures for tests/ps-oracle.py to recompute independently. The generator is seeded, so a failure is
// reproducible from the seed printed in the output.
//
// Run:  node tests/ps-crosscheck.mjs
import { writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
import { checkPayslip } from '../payslip.mjs';

let seed = 20261210;
function rnd() {
  // xorshift32, so the sequence is the same on every machine and every run
  seed ^= seed << 13; seed >>>= 0;
  seed ^= seed >>> 17;
  seed ^= seed << 5; seed >>>= 0;
  return seed / 4294967296;
}
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const money = (paise) => {
  const whole = String(paise / 100n);
  const frac = String(paise % 100n).padStart(2, '0');
  return `${whole}.${frac}`;
};

const RATES = ['12', '10', '8.33', '3.67', '1.75', '0.5', '0.05', '13'];
const ESI_RATES = ['0.75', '3.25', '1.75', '0.5', '4'];
const CEILINGS = ['', '15000', '20000', '21000', '5000'];
const ROUNDINGS = ['nearest', 'up', 'none'];

const cases = [];
const results = [];

function addCase(c, why) {
  const res = checkPayslip(c);
  if (res.errors && res.errors.length) throw new Error(`case ${why} refused: ${res.errors.join(' | ')}`);
  cases.push({ ...c, why });
  results.push({
    why,
    pfEmployee: String(res.pfEmployee),
    pfEmployer: String(res.pfEmployer),
    eps: String(res.eps),
    edli: String(res.lines.find((l) => l.label === 'EDLI').amount),
    admin: String(res.lines.find((l) => l.label === 'PF admin charges').amount),
    esiEmployee: String(res.esiEmployee),
    esiEmployer: String(res.esiEmployer),
    employeeTotal: String(res.employeeTotal),
    netPay: res.netPay == null ? null : String(res.netPay),
    kind: res.kind,
  });
}

// The boundary cases the ceiling and the EPS cap turn on, named so a failure says which rule broke.
const boundaries = [
  ['base exactly on the 15,000 ceiling', { base: '15000', pfCeiling: '15000' }],
  ['base one rupee above the ceiling', { base: '15001', pfCeiling: '15000' }],
  ['base far above the ceiling', { base: '185000', pfCeiling: '15000' }],
  ['base below the ceiling', { base: '9000', pfCeiling: '15000' }],
  ['no ceiling entered', { base: '45000', pfCeiling: '' }],
  ['ESI wages exactly on the 21,000 ceiling', { esiWages: '21000', esiCeiling: '21000' }],
  ['ESI wages one rupee above the ceiling', { esiWages: '21001', esiCeiling: '21000' }],
  ['ESI wages far above the ceiling', { esiWages: '60000', esiCeiling: '21000' }],
];
for (const [why, over] of boundaries) {
  addCase({
    month: '2026-11', currency: '₹', base: '30000', gross: '40000',
    pfRate: '12', pfCeiling: '15000', pfRounding: 'nearest',
    epsRate: '8.33', epsCap: '1250',
    esiWages: '30000', esiRate: '0.75', esiCeiling: '21000', esiRounding: 'up',
    empPfRate: '12', edliRate: '0.5', adminRate: '0.5', empEsiRate: '3.25',
    others: [], printed: { pf: '1' },
    ...over,
  }, why);
}

// The EPS cap binding is the case a naive calculator gets wrong: the split stops being proportional.
addCase({
  month: '2026-11', currency: '₹', base: '30000', gross: '40000',
  pfRate: '12', pfCeiling: '15000', pfRounding: 'nearest',
  epsRate: '8.33', epsCap: '1250',
  esiWages: '30000', esiRate: '0.75', esiCeiling: '21000', esiRounding: 'up',
  empPfRate: '12', edliRate: '0.5', adminRate: '0.5', empEsiRate: '3.25',
  others: [], printed: { pf: '1' },
}, 'EPS cap binding at the ceiling');

for (let i = 0; i < 5000; i += 1) {
  const basePaise = BigInt(500000 + Math.floor(rnd() * 19500000));
  const grossPaise = basePaise + BigInt(Math.floor(rnd() * 2000000));
  const othersCount = Math.floor(rnd() * 4);
  const others = [];
  for (let k = 0; k < othersCount; k += 1) {
    others.push({ name: `Deduction ${k + 1}`, amount: money(BigInt(Math.floor(rnd() * 500000))) });
  }
  const esiWagesPaise = BigInt(Math.floor(rnd() * 8000000));
  addCase({
    month: `20${20 + Math.floor(rnd() * 10)}-${String(1 + Math.floor(rnd() * 12)).padStart(2, '0')}`,
    currency: '₹',
    base: money(basePaise),
    gross: money(grossPaise),
    pfRate: pick(RATES),
    pfCeiling: pick(CEILINGS),
    pfRounding: pick(ROUNDINGS),
    epsRate: pick(['8.33', '8.33', '8.33', '3.67', '0']),
    epsCap: pick(['', '1250', '1800', '2500']),
    esiWages: money(esiWagesPaise),
    esiRate: pick(ESI_RATES),
    esiCeiling: pick(['', '21000', '25000']),
    esiRounding: pick(ROUNDINGS),
    empPfRate: pick(RATES),
    edliRate: pick(['0.5', '0.5', '0.05']),
    adminRate: pick(['0.5', '0.5', '0.05', '0']),
    empEsiRate: pick(ESI_RATES),
    others,
    printed: { pf: '1' },
  }, `random ${i}`);
}

writeFileSync('/tmp/ps-cases.json', JSON.stringify({ cases, results }, null, 0));
console.log(`ps-crosscheck: ran ${cases.length} payslips through the engine and wrote /tmp/ps-cases.json (seed 20261210)`);

// The oracle is stage two, and stage one on its own reports success whatever the engine did. So it
// runs here, and this script fails when the oracle disagrees. There is no way to invoke half of it
// and get a pass.
const oracle = spawnSync('python3', [join(here, 'ps-oracle.py'), '/tmp/ps-cases.json'], { encoding: 'utf8' });
const oracleText = `${oracle.stdout || ''}${oracle.stderr || ''}`.trim();
console.log(oracleText.split('\n').slice(-3).join('\n'));
if (oracle.status !== 0 || !/0 mismatches/.test(oracleText)) {
  console.error('ps-crosscheck: the oracle disagrees with the engine, so this gate fails');
  process.exit(1);
}
console.log('ps-crosscheck: the oracle agrees with the engine on every case');
