// Compare both copies of the engine against an independent oracle, and run the properties the
// pre-registration predicted. Nothing here needs a browser.
//
// Run:  python3 tests/ff-oracle.py && node tests/ff-crosscheck.mjs
//
// Two copies of the engine: the module (full-and-final.mjs, which imports the shared functions
// from settlement.mjs) and the copy inlined in the served page. The oracle is Python and was
// written from the definitions, not ported from the JavaScript.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { ffSettlement, ffStatementText } from '../full-and-final.mjs';
import { noticeCharge } from '../settlement.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const casePath = process.argv[2] || join(process.env.TMPDIR || '/tmp', 'ff-cases.json');
const pagePath = join(here, '..', 'full-and-final-settlement.html');
// The oracle is a separate program, so this gate runs it rather than asking the reader to. A gate
// that reports success when only its first half has run is worse than no gate, because it is trusted.
const oracleRun = spawnSync('python3', [join(here, 'ff-oracle.py'), casePath], { encoding: 'utf8' });
if (oracleRun.status !== 0) {
  console.error(`${oracleRun.stdout || ''}${oracleRun.stderr || ''}`);
  throw new Error('ff-crosscheck: the oracle failed, so this gate fails');
}
if (!existsSync(casePath)) throw new Error(`ff-crosscheck: the oracle wrote no cases to ${casePath}`);
if (!existsSync(pagePath)) throw new Error(`ff-crosscheck: missing ${pagePath}`);

const cases = JSON.parse(readFileSync(casePath, 'utf8'));
const html = readFileSync(pagePath, 'utf8');
const engineText = /<script>([\s\S]*?)<\/script>/.exec(html);
if (!engineText) throw new Error('ff-crosscheck: no engine script in the page');
const page = new Function(`${engineText[1]}\nreturn { ffSettlement, ffStatementText, noticeCharge, partMonthCharge, roundFraction, formatMoney, dailyRate };`)();

const asInput = (c) => ({
  gross: c.gross,
  lastDay: c.last,
  basis: c.basis,
  leaveDays: String(c.leaveDays),
  leaveBasis: c.leaveBasis,
  basic: c.basic,
  noticeApplies: c.noticeApplies,
  noticeRequired: String(c.noticeRequired),
  noticeGiven: c.noticeGiven,
  bonusApplies: c.bonusApplies,
  bonusAnnual: c.bonusAnnual,
  bonusMonths: String(c.bonusMonths),
  gratuityApplies: c.gratuityApplies,
  gratuityYears: String(c.gratuityYears),
  tds: c.tds,
  recoveries: c.recoveries.map((r) => ({ label: r.label, amount: (r.minor / 100).toFixed(2) })),
  paid: c.paid.map((r) => ({ label: r.label, amount: (r.minor / 100).toFixed(2) })),
});

const results = { P1: 0, P2: 0, P3: 0, P4: 0, P5: 0, P6: 0, P15: 0 };
let p4Checks = 0;
const misses = [];
let driftCases = 0;
let maxDrift = 0;
let guardBindings = 0;
let noticeCompared = 0;
let noticeDifferences = 0;

for (const c of cases) {
  const input = asInput(c);
  const module = ffSettlement(input);
  const inPage = page.ffSettlement(input);
  if (!module.ok || !inPage.ok) { misses.push(['engine rejected a generated case', c.last, module.error || inPage.error]); continue; }

  // P4: every line and the net reproduced by the independent oracle, on both copies.
  const expected = c.expected.lines;
  for (const [name, result] of [['module', module], ['page', inPage]]) {
    const keys = result.lines.map((l) => l.key).join(',');
    const wanted = expected.map((l) => l.key).join(',');
    if (keys !== wanted) { misses.push([`P4 ${name} line keys`, c.last, { got: keys, wanted }]); continue; }
    for (let i = 0; i < expected.length; i += 1) {
      p4Checks += 1;
      if (result.lines[i].rounded !== BigInt(expected[i].minor)) {
        misses.push([`P4 ${name} line ${expected[i].key}`, c.last, { got: String(result.lines[i].rounded), wanted: expected[i].minor }]);
      }
    }
    p4Checks += 1;
    if (result.netMinor !== BigInt(c.expected.net)) misses.push([`P4 ${name} net`, c.last, { got: String(result.netMinor), wanted: c.expected.net }]);

    // P1: the displayed lines add to the displayed net.
    const sum = result.lines.reduce((total, line) => total + line.rounded, 0n);
    if (sum === result.netMinor) results.P1 += 1; else misses.push([`P1 ${name}`, c.last, { sum: String(sum), net: String(result.netMinor) }]);

    // P15: the three unconditional lines are always there; the two conditional ones only when ticked.
    const keys2 = result.lines.map((l) => l.key);
    const ok15 = keys2.includes('salary') && keys2.includes('leave') && keys2.includes('notice')
      && keys2.includes('bonus') === Boolean(c.bonusApplies)
      && keys2.includes('gratuity') === Boolean(c.gratuityApplies);
    if (ok15) results.P15 += 1; else misses.push([`P15 ${name}`, c.last, keys2]);

    // P6: notice recovery never exceeds one month's gross.
    const noticeLine = result.lines.find((l) => l.key === 'notice');
    if (noticeLine && -noticeLine.rounded > BigInt(c.gross_minor)) {
      misses.push([`P6 ${name}`, c.last, { recovery: String(-noticeLine.rounded), gross: c.gross_minor }]);
    } else results.P6 += 1;

    // P5: the guard, counted rather than assumed.
    if (result.salaryGuard) {
      guardBindings += 1;
      if (!/guarded at one month/.test(result.lines[0].detail) || !/guarded at one month/.test(ffStatementText(result))) {
        misses.push([`P5 ${name} guard label`, c.last, result.lines[0].detail]);
      }
      if (result.lines[0].rounded !== BigInt(c.gross_minor)) misses.push([`P5 ${name} guarded figure`, c.last, String(result.lines[0].rounded)]);
    }
  }

  // P2: how often the visible sum differs from the rounded exact total, and by how much.
  const drift = Number(module.netMinor - BigInt(c.expected.exactNet));
  if (drift !== 0) { driftCases += 1; maxDrift = Math.max(maxDrift, Math.abs(drift)); }

  // P3: the notice line is the settlement page's own function, fed the same inputs.
  if (c.noticeApplies) {
    const lastDate = c.last.split('-').map(Number);
    const givenDate = c.noticeGiven.split('-').map(Number);
    const last = { year: lastDate[0], month: lastDate[1], day: lastDate[2], dayNumber: dayNumberFromCivil(lastDate) };
    const given = { year: givenDate[0], month: givenDate[1], day: givenDate[2], dayNumber: dayNumberFromCivil(givenDate) };
    const a = noticeCharge(c.basis, BigInt(c.gross_minor), c.noticeRequired, given, last);
    const b = page.noticeCharge(c.basis, BigInt(c.gross_minor), c.noticeRequired, given, last);
    noticeCompared += 1;
    const same = ['served', 'short', 'required', 'capped'].every((k) => a[k] === b[k]) && a.numerator === b.numerator && a.denominator === b.denominator;
    if (!same) noticeDifferences += 1;
  }
}

function daysInMonth(year, month) {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function dayNumberFromCivil(parts) {
  const [year, month, day] = parts;
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor((y >= 0 ? y : y - 399) / 400);
  const yoe = y - era * 400;
  const mp = (month + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

// The fork detector must be able to go red: a mutated copy of the notice function with one
// constant changed has to fail the same comparison.
function mutatedNotice(method, amountMinor, requiredDays, noticeDate, lastDate) {
  const served = lastDate.dayNumber - noticeDate.dayNumber; // one constant changed: no inclusive day
  const short = Math.max(0, requiredDays - served);
  if (short === 0) return { served, short: 0, required: requiredDays, numerator: 0n, denominator: 1n, capped: false };
  const rate = method === 'actual'
    ? { numerator: amountMinor, denominator: BigInt(daysInMonth(lastDate.year, lastDate.month)) }
    : { numerator: amountMinor, denominator: 30n };
  let numerator = rate.numerator * BigInt(short);
  let denominator = rate.denominator;
  let capped = false;
  if (numerator > amountMinor * denominator) { numerator = amountMinor * denominator; capped = true; }
  return { served, short, required: requiredDays, numerator, denominator, capped };
}

let mutantCompared = 0;
let mutantDiffered = 0;
for (const c of cases) {
  if (!c.noticeApplies) continue;
  const lastDate = c.last.split('-').map(Number);
  const givenDate = c.noticeGiven.split('-').map(Number);
  const last = { year: lastDate[0], month: lastDate[1], day: lastDate[2], dayNumber: dayNumberFromCivil(lastDate) };
  const given = { year: givenDate[0], month: givenDate[1], day: givenDate[2], dayNumber: dayNumberFromCivil(givenDate) };
  const a = noticeCharge(c.basis, BigInt(c.gross_minor), c.noticeRequired, given, last);
  const b = mutatedNotice(c.basis, BigInt(c.gross_minor), c.noticeRequired, given, last);
  mutantCompared += 1;
  const same = ['served', 'short', 'required', 'capped'].every((k) => a[k] === b[k]) && a.numerator === b.numerator && a.denominator === b.denominator;
  if (!same) mutantDiffered += 1;
}

// P5, the constructed cases: the guard is reachable, and it is labelled where it binds.
const guardCases = [
  { name: 'C1 30-day basis, 31 March', input: { gross: '100000', lastDay: '2026-03-31', basis: 'thirty', leaveDays: '0' }, binds: true },
  { name: 'C2 30-day basis, 30 March', input: { gross: '100000', lastDay: '2026-03-30', basis: 'thirty', leaveDays: '0' }, binds: false },
  { name: 'C3 calendar basis, 31 March', input: { gross: '100000', lastDay: '2026-03-31', basis: 'actual', leaveDays: '0' }, binds: false },
];
const guardRows = [];
for (const gc of guardCases) {
  const result = ffSettlement({ ...gc.input, leaveBasis: 'gross', noticeApplies: false, bonusApplies: false, gratuityApplies: false, tds: '0' });
  if (!result.ok) { misses.push([`P5 ${gc.name}`, 'rejected', result.error]); continue; }
  const inDetail = /guarded at one month/.test(result.lines[0].detail);
  const inStatement = /guarded at one month/.test(ffStatementText(result));
  const salary = result.lines[0].rounded;
  const ok = gc.binds
    ? (inDetail && inStatement && salary === 10000000n)
    : (!inDetail && !inStatement && salary === 10000000n);
  if (ok) results.P5 += 1; else misses.push([`P5 ${gc.name}`, { inDetail, inStatement, salary: String(salary) }, 'expected binds=' + gc.binds]);
  guardRows.push({ name: gc.name, binds: gc.binds, labelInDetail: inDetail, labelInStatement: inStatement, salary: String(salary) });
}

// P11: determinism, and P10: identical under three timezones.
const tzInput = { gross: '85000', lastDay: '2026-11-20', basis: 'actual', leaveDays: '7', leaveBasis: 'basic', basic: '40000', noticeApplies: true, noticeRequired: '60', noticeGiven: '2026-10-01', bonusApplies: true, bonusAnnual: '100000', bonusMonths: '7', gratuityApplies: true, gratuityYears: '6', tds: '12000', recoveries: [{ label: 'laptop', amount: '25000' }], paid: [{ label: 'November salary', amount: '30000' }] };
const first = ffStatementText(ffSettlement(tzInput));
const second = ffStatementText(ffSettlement(tzInput));
const deterministic = first === second && first.length > 0;
const tzDigests = ['UTC', 'Asia/Calcutta', 'America/Los_Angeles'].map((zone) => {
  const script = `import('./full-and-final.mjs').then(m => { const r = m.ffSettlement(${JSON.stringify(tzInput)}); process.stdout.write(m.ffStatementText(r)); })`;
  return { zone, text: execFileSync(process.execPath, ['--input-type=module', '-e', script], { cwd: join(here, '..'), env: { ...process.env, TZ: zone }, encoding: 'utf8' }) };
});
const tzIdentical = tzDigests.every((d) => d.text === tzDigests[0].text) && tzDigests[0].text === first;

const report = {
  cases: cases.length,
  P1_linesAddToNet: `${results.P1}/${cases.length * 2} engine runs`,
  P2_drift: `${driftCases} of ${cases.length} cases differ (${(100 * driftCases / cases.length).toFixed(2)}%), max ${maxDrift} paisa`,
  P3_noticeIdentical: `${noticeCompared} notice cases compared, ${noticeDifferences} differences`,
  P3_mutant: `${mutantCompared} cases, mutant differed in ${mutantDiffered} (${(100 * mutantDiffered / mutantCompared).toFixed(1)}% of notice cases, ${(100 * mutantDiffered / cases.length).toFixed(1)}% of all cases), verdict ${mutantDiffered > 0 ? 'FAIL as required' : 'PASSED, which means the detector cannot fail'}`,
  P4_oracle: `${p4Checks - misses.filter((m) => String(m[0]).startsWith('P4')).length}/${p4Checks} line-and-net comparisons matched the oracle`,
  P5_guard: { randomBindings: guardBindings, constructed: guardRows },
  P6_noticeCap: `${results.P6}/${cases.length * 2} engine runs within one month's gross`,
  P10_timezones: tzIdentical ? 'identical under UTC, Asia/Calcutta, America/Los_Angeles' : 'DIFFER',
  P11_determinism: deterministic ? 'identical twice' : 'DIFFER',
  P15_conditionalLines: `${results.P15}/${cases.length * 2} engine runs`,
  misses: misses.slice(0, 10),
  missCount: misses.length,
};
console.log(JSON.stringify(report, null, 2));
process.exit(misses.length === 0 && noticeDifferences === 0 && mutantDiffered > 0 && deterministic && tzIdentical ? 0 : 1);
