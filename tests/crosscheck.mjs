// Cross-check the settlement engine against the independent Python oracle, and
// check the properties named in PRE-REGISTRATION.md.
//
// Run:  python3 tests/oracle.py && node tests/crosscheck.mjs
//
// Two copies of the engine are checked, not one: settlement.mjs, and the copy
// embedded in move-out-settlement.html, extracted from the file the browser
// actually loads. A difference between them is a failure here.
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const oraclePath = process.argv[2] || join(tmpdir(), 'oracle-cases.json');
if (!existsSync(oraclePath)) {
  // Generate the cases rather than refuse. This check compares three independent implementations of the move-out
  // settlement, and until 17 December it had never run because it needed a manual `python3 tests/oracle.py` first -
  // a check with a manual first step is a check that does not run, and an oracle nothing reads is a document. The
  // generator is deterministic and takes about a second, so the suite makes its own fixture.
  try {
    execFileSync('python3', [fileURLToPath(new URL('./oracle.py', import.meta.url)), oraclePath], { encoding: 'utf8' });
  } catch (error) {
    throw new Error(`crosscheck: could not generate the oracle cases with python3 tests/oracle.py: ${String((error && error.message) || error).slice(0, 200)}`);
  }
  if (!existsSync(oraclePath)) throw new Error(`crosscheck: oracle.py ran but wrote no cases to ${oraclePath}`);
}
const cases = JSON.parse(readFileSync(oraclePath, 'utf8'));
const html = readFileSync(new URL('../move-out-settlement.html', import.meta.url), 'utf8');

function engineFrom(source, label) {
  try {
    return { label, api: new Function(source + '; return {settlement, statementText, partMonthCharge, noticeCharge, daysInMonth};')() };
  } catch (error) {
    throw new Error(`${label}: engine did not load: ${error.message}`);
  }
}

const embedded = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])[0];
const engines = [
  engineFrom(readFileSync(new URL('../settlement.mjs', import.meta.url), 'utf8').replace(/^export /gm, ''), 'settlement.mjs'),
  engineFrom(embedded, 'move-out-settlement.html'),
];

// The proration engine from the previous tool, read out of the page that ships it.
let prorate = null;
try {
  // rent-proration.html ships its engine in a module block that also wires the DOM,
  // so take the engine part only: everything before the first DOM reference.
  const rent = readFileSync(new URL('../rent-proration.html', import.meta.url), 'utf8');
  const block = [...rent.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((b) => /function prorate/.test(b));
  if (block) {
    const cut = block.indexOf('document.');
    const head = cut > 0 ? block.slice(0, cut) : block;
    // end on a top-level closing brace so nothing is left dangling mid-statement
    const enginePart = head.slice(0, head.lastIndexOf('\n}') + 2);
    prorate = new Function(enginePart + '; return prorate;')();
  }
} catch (error) { prorate = null; console.log('prorate engine not loaded: ' + error.message); }

const failures = [];
const stats = { cases: 0, lineComparisons: 0, driftCases: 0, driftMax: 0, cappedPart: 0, cappedNotice: 0, noticeLines: 0, p3Checked: 0 };

for (const { input, expected } of cases) {
  stats.cases += 1;
  for (const engine of engines) {
    const got = engine.api.settlement(input);
    if (!got.ok) { failures.push({ engine: engine.label, kind: 'refused', error: got.error, input }); continue; }

    const wantByKey = new Map(expected.lines.map((l) => [l.key, BigInt(l.rounded)]));
    if (got.lines.length !== expected.lines.length) failures.push({ engine: engine.label, kind: 'line count', got: got.lines.map((l) => l.key), want: expected.lines.map((l) => l.key), input });
    for (const line of got.lines) {
      stats.lineComparisons += 1;
      const want = wantByKey.get(line.key);
      if (want === undefined) { failures.push({ engine: engine.label, kind: 'unexpected line', key: line.key, input }); continue; }
      if (line.rounded !== want) failures.push({ engine: engine.label, kind: 'line amount', key: line.key, got: String(line.rounded), want: String(want), input });
    }
    if (got.netMinor !== BigInt(expected.netMinor)) failures.push({ engine: engine.label, kind: 'net', got: String(got.netMinor), want: String(expected.netMinor), input });

    const sum = got.lines.reduce((s, l) => s + l.rounded, 0n);
    if (sum !== got.netMinor) failures.push({ engine: engine.label, kind: 'P1', sum: String(sum), net: String(got.netMinor), input });

    if (got.driftMinor !== 0n) {
      stats.driftCases += 1;
      const mag = Number(got.driftMinor < 0n ? -got.driftMinor : got.driftMinor);
      if (mag > stats.driftMax) stats.driftMax = mag;
    }
    if (got.part.capped) stats.cappedPart += 1;

    if (got.notice) {
      if (got.notice.short < 0) failures.push({ engine: engine.label, kind: 'P5 negative', input });
      if (got.notice.served >= got.notice.required && got.notice.short !== 0) failures.push({ engine: engine.label, kind: 'P5 served', input });
      if (got.notice.capped) stats.cappedNotice += 1;
      if (got.notice.short > 0) stats.noticeLines += 1;
    }
    const rentMinor = BigInt(Math.round(Number(String(input.rent).replace(/,/g, '')) * 100));
    for (const line of got.lines) {
      if (line.key === 'partMonth' || line.key === 'notice') {
        const mag = line.rounded < 0n ? -line.rounded : line.rounded;
        if (mag > rentMinor) failures.push({ engine: engine.label, kind: 'P6', key: line.key, amount: String(line.rounded), rent: String(rentMinor), input });
      }
    }

    if (prorate) {
      const [y, m, d] = input.lastDay.split('-');
      const other = prorate(input.rent, `${y}-${m}-01`, `${y}-${m}-${d}`, input.currency, input.method);
      if (!other || other.ok === false) failures.push({ engine: engine.label, kind: 'P3 refused', input });
      else {
        stats.p3Checked += 1;
        const partLine = got.lines.find((l) => l.key === 'partMonth');
        if (-partLine.rounded !== BigInt(other.totalMinor)) {
          failures.push({ engine: engine.label, kind: 'P3', got: String(-partLine.rounded), want: String(other.totalMinor), input });
        }
      }
    }

    if (stats.cases % 500 === 0) {
      const a = engine.api.statementText(got);
      const b = engine.api.statementText(engine.api.settlement(input));
      if (a !== b) failures.push({ engine: engine.label, kind: 'P11', input });
      if (!a.includes('https://aeiouvcode.github.io/micro-tools/move-out-settlement.html')) failures.push({ engine: engine.label, kind: 'P9 url', input });
    }
  }
}

console.log(JSON.stringify({
  cases: stats.cases,
  engines: engines.map((e) => e.label),
  lineComparisons: stats.lineComparisons,
  failures: failures.length,
  firstFailures: failures.slice(0, 6),
  P1: failures.filter((f) => f.kind === 'P1').length === 0,
  P2_driftCases: stats.driftCases,
  P2_driftRatePct: +(100 * stats.driftCases / (stats.cases * engines.length)).toFixed(2),
  P2_maxDriftMinor: stats.driftMax,
  P3_checked: stats.p3Checked,
  P3_failures: failures.filter((f) => String(f.kind).startsWith('P3')).length,
  P5_failures: failures.filter((f) => String(f.kind).startsWith('P5')).length,
  P6_failures: failures.filter((f) => f.kind === 'P6').length,
  cappedPartMonths: stats.cappedPart,
  cappedNoticeLines: stats.cappedNotice,
  noticeShortfallLines: stats.noticeLines,
}, null, 2));
process.exit(failures.length === 0 ? 0 : 1);
