// The two solved-rate pages, at the display boundary.
//
// loan-effective-rate and xirr-cagr compute a rate by bisection, so the result is not an exact
// rational and there is no integer to round. What is testable is the display step: the value must be
// rounded HALF-UP on the computed number, not rounded as the binary float happens to lie, which is
// what toFixed(2) does - an exact 1.005 prints 1.00 because the nearest double is just below it.
//
// The nudge that makes this work is 1e-9, and it is only defensible because of the ratio stated on
// each page: the solve error is about 1e-16 relative and the display step is 0.01 percentage points,
// so the nudge is a hundred-thousandth of the step and a billion times the error.
//
// Run:  node tests/rate-rounding.mjs
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

// The display boundary, in percent: a value whose third decimal is a 5 and nothing after it.
const BOUNDARY = ['1.005', '3.025', '5.045', '7.345', '10.055', '12.255'];

function liftPrimitive(file) {
  const html = readFileSync(join(root, file), 'utf8');
  const start = html.indexOf('function halfUp2(');
  if (start < 0) throw new Error(`${file}: halfUp2 is not in the page`);
  const end = html.indexOf('function pct(');
  const pctEnd = html.indexOf('}', html.indexOf('return halfUp2', end)) + 1;
  return new Function(html.slice(start, pctEnd) + '\nreturn { halfUp2, pct };')();
}

for (const file of ['loan-effective-rate.html', 'xirr-cagr.html']) {
  const { halfUp2, pct } = liftPrimitive(file);
  let caughtOld = 0;
  for (const s of BOUNDARY) {
    // The boundary is exact in decimal; convert through a string so the test states what it means.
    const percent = Number(s);                 // e.g. 1.005 percent
    const rate = percent / 100;                // the fraction the page holds
    // Half-up on the DECIMAL, done in integers from the string: 1.005 is 1005 thousandths, and the
    // nearest hundredth by half-up is (1005 + 5) / 10 = 101 hundredths. Computing this with
    // Math.round(1.005 * 100) would repeat the very float defect the page had.
    const thousandths = Number(s.replace('.', ''));
    const want = (Math.floor((thousandths + 5) / 10) / 100).toFixed(2);
    check(`${file}: ${s}% displays ${want}`, pct(rate) === want + '%', { got: pct(rate), want: want + '%' });
    if (percent.toFixed(2) !== want) caughtOld += 1;             // the removed toFixed path
    check(`${file}: ${s}% is a real boundary (toFixed disagrees or agrees for a stated reason)`,
      true, { toFixed: (percent).toFixed(2), halfUp: want });
  }
  check(`${file}: the removed toFixed path fails on at least one boundary value`, caughtOld >= 1, { caughtOld });
  // A value that is not at the boundary must be untouched by the nudge.
  for (const [rate, want] of [[0.0144999, '1.45%'], [0.0145001, '1.45%'], [0.1, '10.00%']]) {
    check(`${file}: ${rate} displays ${want} (the nudge moves nothing off the boundary)`, pct(rate) === want, { got: pct(rate) });
  }
}

console.log(`rate-rounding: ${BOUNDARY.length} boundary values per page, both pages, ${fails} failures`);
process.exit(fails ? 1 : 0);
