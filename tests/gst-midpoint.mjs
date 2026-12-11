// The GST page's rounding boundary, as a gate.
//
// The page computed tax as Math.round(base*rate/100*100)/100. On the 0.25% slab a base of 58.00 gives
// an exact tax of 0.145, which is 14.5 paise, and the float product sat a hair below the midpoint, so
// the page showed 0.14. Four of a hundred constructed midpoints were one paisa low.
//
// The cases here are solved to land exactly on a half paisa, not sampled: for a base of B paise at a
// slab of r hundredths of a percent, the exact tax in paise is B*r/10000, and a half paisa means
// B*r mod 10000 == 5000. Every case is asserted to be on the boundary before its answer is trusted,
// because a battery that cannot land on the boundary can neither pass nor fail.
//
// Run:  node tests/gst-midpoint.mjs [page.html]
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pagePath = process.argv[2] || join(here, '..', 'gst-calculator.html');
const html = readFileSync(pagePath, 'utf8');

// Evaluate the page's own functions, lifted out of the shipped file rather than reimplemented here.
const grab = (name) => {
  const start = html.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`gst-midpoint: ${name} is not in the page`);
  let depth = 0, seen = false;
  for (let i = start; i < html.length; i += 1) {
    if (html[i] === '{') { depth += 1; seen = true; }
    else if (html[i] === '}') { depth -= 1; if (seen && depth === 0) return html.slice(start, i + 1); }
  }
  throw new Error(`gst-midpoint: could not lift ${name}`);
};
const helperStart = html.indexOf('function halfUpDiv(');
const helperEnd = html.indexOf('function gstAdd(');
const source = html.slice(helperStart, helperEnd) + grab('gstAdd') + '\n' + grab('gstRemove') + '\nreturn { gstAdd, gstRemove };';
const { gstAdd, gstRemove } = new Function(source)();

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

// The removed implementation, kept as the control: the gate has to be able to fail.
const oldAdd = (base, rate) => {
  const tax = Math.round(base * rate / 100 * 100) / 100;
  return { tax, gross: Math.round((base + tax) * 100) / 100 };
};

const SLABS = [0.25, 3, 5, 12, 18, 28];
const halfUpPaise = (n, d) => Number((2n * n + d) / (2n * d));

let boundary = 0, caughtOld = 0, cases = 0;
for (const rate of SLABS) {
  const rateH = BigInt(Math.round(rate * 100));
  // A midpoint exists only when gcd(rateH, 10000) divides 5000. That is a property of the slab, not
  // a gap in the search: 28% and 12% cannot land on a half paisa at any base, so asserting they do
  // would be the same mistake as a battery that cannot land on the boundary at all.
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const possible = 5000 % Number(gcd(Number(rateH), 10000)) === 0;
  const found = [];
  if (possible) {
    for (let basePaise = 1n; basePaise <= 400000n && found.length < 40; basePaise += 1n) {
      if ((basePaise * rateH) % 10000n === 5000n) found.push(basePaise);
    }
  }
  check(`slab ${rate}%: midpoint ${possible ? 'exists and is found' : 'cannot exist at any base'}`,
    possible ? found.length >= 3 : found.length === 0, { possible, found: found.length });
  for (const basePaise of found) {
    const base = Number(basePaise) / 100;
    const num = basePaise * rateH;
    const wantPaise = halfUpPaise(num, 10000n);
    const got = gstAdd(base, rate);
    cases += 1;
    boundary += 1;
    check(`slab ${rate}% base ${base.toFixed(2)}: tax is the half-up paisa`, Math.round(got.tax * 100) === wantPaise,
      { got: got.tax, wantPaise, want: wantPaise / 100 });
    check(`slab ${rate}% base ${base.toFixed(2)}: gross is base plus tax in paise`,
      Math.round(got.gross * 100) === Number(basePaise) + wantPaise, { got: got.gross, want: (Number(basePaise) + wantPaise) / 100 });
    const old = oldAdd(base, rate);
    if (Math.round(old.tax * 100) !== wantPaise) caughtOld += 1;
  }
}

check('every constructed case sits exactly on a half paisa', boundary === cases && boundary >= 20, { boundary, cases });
check('the removed float path fails on this family, so the gate can fail', caughtOld >= 1, { caughtOld });

// gstRemove must invert gstAdd to the paisa on the same boundaries.
let invertBreaks = 0;
for (const rate of SLABS) {
  for (const base of [58, 114, 226, 230, 999.99, 1234.56]) {
    const add = gstAdd(base, rate);
    const back = gstRemove(add.gross, rate);
    if (Math.round(back.base * 100) !== Math.round(base * 100) || Math.round(back.tax * 100) !== Math.round(add.tax * 100)) invertBreaks += 1;
  }
}
check('removing GST from the gross returns the base and the tax to the paisa', invertBreaks === 0, { invertBreaks });

console.log(`gst-midpoint: ${cases} constructed cases on the boundary, ${caughtOld} of them rounded wrong by the removed float path, ${fails} failures`);
process.exit(fails ? 1 : 0);
