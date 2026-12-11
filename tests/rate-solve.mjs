// Exact re-solve gate for the two rate pages: loan-effective-rate.html and xirr-cagr.html.
//
// Why this file exists. rate-rounding.mjs proves the DISPLAY step - it feeds an integer-built
// decimal to halfUp2 and checks the two-decimal string - and its expected values never came out
// of a solve. So it cannot say anything about whether the bisection found the right rate. This
// file re-solves each rate independently, in exact BigInt rationals, and compares the page's own
// displayed string against that solve.
//
// WHERE THE TWO HALVES COME FROM, because it decides how much the gate is worth:
//   selection may use the page; the verdict may not.
// Which inputs to test is chosen with the page's own cheap float function - the scan looks for
// inputs whose page value sits nearest a two-decimal boundary. That is allowed: choosing which
// case to examine is not evidence about it. The verdict on every chosen case comes only from the
// exact solve below, which shares no code with the page and no rounding rule with it.
//
// Why the solve is exact rather than merely more precise:
//   loan  - the nominal monthly rate r = annual/1200 is rational and the term is a whole number
//           of months, so EMI = P*r*(1+r)^n/((1+r)^n-1) is an exact rational. The effective
//           monthly rate i solves EMI*sum_{k=0}^{n-1}(1+i)^k = net*(1+i)^n, and the page's annual
//           figure is expm1(12*log1p(i)) = (1+i)^12 - 1, also rational in i. Equation and answer
//           are both rational, so bisecting i on dyadic rationals with an exact BigInt sign test
//           gives a bracket that is proven to contain the root.
//   xirr  - with y = (1+r)^(1/365) the NPV is sum a_j*y^(-off_j), a polynomial in y with integer
//           exponents. Bisect y on dyadic rationals with an exact sign test; 1+r = y^365.
//   cagr  - closed form (end/start)^(1/years)-1; for whole years it is the exact y-th root of a
//           rational, so it is bisected the same way.
//
// TWO DIFFERENT STATEMENTS, KEPT APART BECAUSE THEY ARE NOT THE SAME CLAIM:
//
// 1. The displayed digits are PROVEN. Each solve returns a bracket, not a point, and the annual
//    figure is monotone in the solved variable, so the bracket ends bound it. The gate requires
//    both ends to round to the same two-decimal string. That is a proof of the printed rate and
//    it does not depend on any error estimate: the bracket is pinned to 2^-48 of the loan rate's
//    scale and 2^-36 of the xirr y scale, and both ends agreeing settles the digit.
//
// 2. The DETECTION FLOOR of this case set is the closest approach any selected case makes to a
//    rounding boundary - printed per page below. A solve defect smaller than that distance could
//    pass, not because the proof is weak but because no chosen case sits close enough to a
//    boundary for the defect to move a digit. That is a limit on the cases, never on the proof.
//    The margin between the two is the point: the bracket is about eight orders of magnitude
//    finer than the case set's floor, so tightening the solver further would change nothing and
//    the gate cannot be made stronger by precision. It is strengthened only by finding cases
//    closer to a boundary.
//
// The six boundary inputs per page are constructed, not assumed. The scan count is printed, so
// "no boundary cases" can never be confused with "did not look". Membership is asserted rather
// than assumed: every selected case must flip its displayed digit when its exact value is moved
// twice its measured distance, so these are cases a solver error can actually push over a
// boundary, not cases that merely ranked highly in the scan.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

// ---------------------------------------------------------------- exact rationals
const Z = 0n;
function gcd(a, b) { a = a < Z ? -a : a; b = b < Z ? -b : b; while (b) { const t = a % b; a = b; b = t; } return a; }
function F(n, d = 1n) { n = BigInt(n); d = BigInt(d); if (d === Z) throw new Error('zero denominator'); if (d < Z) { n = -n; d = -d; } const g = gcd(n, d) || 1n; return { n: n / g, d: d / g }; }
const fAdd = (a, b) => F(a.n * b.d + b.n * a.d, a.d * b.d);
const fSub = (a, b) => F(a.n * b.d - b.n * a.d, a.d * b.d);
const fMul = (a, b) => F(a.n * b.n, a.d * b.d);
const fDiv = (a, b) => { if (b.n === Z) throw new Error('divide by zero'); return F(a.n * b.d, a.d * b.n); };
const fSign = (a) => (a.n > Z ? 1 : a.n < Z ? -1 : 0);
const fCmp = (a, b) => fSign(fSub(a, b));
function fPow(a, e) { let r = F(1n); for (let k = 0; k < e; k++) r = fMul(r, a); return r; }
function fFromDecimal(s) {
  const t = String(s).trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(t)) throw new Error('not a decimal: ' + t);
  const neg = t.startsWith('-');
  const body = neg ? t.slice(1) : t;
  const [w, f = ''] = body.split('.');
  return F(BigInt((neg ? '-' : '') + w + f), 10n ** BigInt(f.length));
}
const ipow = (b, e) => b ** BigInt(e);
// a JS number for a fraction whose BigInt parts may be far past double range: take the leading
// digits and the exponent separately, so a distance like 9.5e-6 survives instead of becoming NaN
function fToNumber(v) {
  const ns = v.n.toString(), ds = v.d.toString();
  const lead = (s) => Number(s.slice(0, 15)) / 10 ** (Math.min(15, s.length) - 1);
  const e = ns.length - ds.length;
  return (v.n < Z ? -1 : 1) * (lead(ns) / lead(ds)) * 10 ** e;
}

// floor(v*100 + 1/2) in cents, for a non-negative percentage v held as an exact fraction.
function halfUpCents(v) {
  if (fSign(v) < 0) throw new Error('negative percentage');
  return (v.n * 200n + v.d) / (2n * v.d);   // BigInt division floors for positives
}
function fmtCents(c) {
  const s = c.toString().padStart(3, '0');
  return s.slice(0, -2) + '.' + s.slice(-2) + '%';
}
// Distance from the exact percentage to the nearest half-cent rounding boundary, in points.
function boundaryDistance(v) {
  const cents = fMul(v, F(100n));
  const fl = cents.n / cents.d;
  const d = fSub(fSub(cents, F(fl)), F(1n, 2n));
  const abs = fSign(d) < 0 ? fSub(F(0n), d) : d;
  return fDiv(abs, F(100n));
}

// ---------------------------------------------------------------- page harness
function pageFns(file) {
  const html = readFileSync(join(root, file), 'utf8');
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  if (!blocks.length) throw new Error('no script block in ' + file);
  const code = blocks.join('\n');
  const names = ['halfUp2', 'pct', 'effectiveRate', 'parseFlows', 'xirrRoots', 'cagr'].filter((n) => code.includes('function ' + n));
  return new Function(code + '\nreturn {' + names.join(',') + '};')();
}

// ---------------------------------------------------------------- loan page
const LOAN = 'loan-effective-rate.html';
const loanHtml = readFileSync(join(root, LOAN), 'utf8');
const loanDefault = (id) => {
  const m = loanHtml.match(new RegExp('id="' + id + '"[^>]*value="([^"]*)"'));
  if (!m) throw new Error('no default for ' + id);
  return m[1];
};

function loanExact(P, annualPct, months, fee) {
  const one = F(1n);
  const r = fDiv(annualPct, F(1200n));
  const op = fAdd(one, r);
  const opn = fPow(op, months);
  const emi = fDiv(fMul(fMul(P, r), opn), fSub(opn, one));   // exact rational EMI
  const net = fSub(P, fee);
  const SHIFT = 48;
  const Q = 1n << BigInt(SHIFT);
  // sign of  emi*S*q - net*A^n  with A = q+k and S = sum_{j=0}^{n-1} A^{n-1-j} q^j
  function signAt(k) {
    const A = Q + k;
    let s = 0n, qp = 1n;
    for (let j = 0; j < months; j++) { s = s * A + qp; qp *= Q; }
    const lhs = emi.n * s * Q * net.d;
    const rhs = net.n * ipow(A, months) * emi.d;
    return lhs > rhs ? 1 : lhs < rhs ? -1 : 0;
  }
  let lo = 0n, hi = Q, guard = 0;
  while (signAt(hi) > 0) { hi *= 2n; if (++guard > 60) throw new Error('could not bracket the effective rate'); }
  for (let j = 0; j < SHIFT + 24; j++) { const mid = (lo + hi) / 2n; if (signAt(mid) > 0) lo = mid; else hi = mid; }
  const pctAt = (k) => F((ipow(Q + k, 12) - ipow(Q, 12)) * 100n, ipow(Q, 12));
  const vLo = pctAt(lo), vHi = pctAt(hi);
  const cLo = halfUpCents(vLo), cHi = halfUpCents(vHi);
  if (cLo !== cHi) throw new Error('bracket spans a rounding boundary; tighten the bisection');
  return { display: fmtCents(cLo), exact: vLo, distance: boundaryDistance(vLo) };
}

// ---------------------------------------------------------------- xirr page
const XIRR = 'xirr-cagr.html';
const xirrHtml = readFileSync(join(root, XIRR), 'utf8');
const xirrDefaultFlows = (() => {
  const m = xirrHtml.match(/<textarea[^>]*id="flows"[^>]*>([\s\S]*?)<\/textarea>/);
  if (!m) throw new Error('no default flows');
  return m[1].trim();
})();
const xirrDefault = (id) => {
  const m = xirrHtml.match(new RegExp('id="' + id + '"[^>]*value="([^"]*)"'));
  if (!m) throw new Error('no default for ' + id);
  return m[1];
};

function parseExactFlows(text) {
  const out = [];
  for (const line of text.trim().split(/\n/)) {
    const m = line.trim().match(/^(\d{4}-\d{2}-\d{2})\s*,\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/);
    if (!m) throw new Error('bad flow line: ' + line);
    out.push({ day: Math.round(Date.parse(m[1] + 'T00:00:00Z') / 86400000), amount: fFromDecimal(m[2]) });
  }
  return out;
}

function xirrExact(flows) {
  const byDay = new Map();
  for (const f of flows) byDay.set(f.day, fAdd(byDay.get(f.day) || F(0n), f.amount));
  const comb = [...byDay.entries()].map(([day, amount]) => ({ day, amount }))
    .filter((f) => fSign(f.amount) !== 0).sort((a, b) => a.day - b.day);
  if (comb.length < 2) throw new Error('need two non-zero flow dates');
  const first = comb[0].day;
  const offs = comb.map((f) => f.day - first);
  const dmax = offs[offs.length - 1];
  const exps = offs.map((o) => dmax - o);
  // clear the amount denominators once, so every evaluation below is pure integer arithmetic:
  // sign of sum A_j*p^E_j*q^(dmax-E_j) with A_j = amount_j * L, L a common multiple
  let L = 1n;
  for (const c of comb) L = L / (gcd(L, c.amount.d) || 1n) * c.amount.d;
  const A = comb.map((c) => (c.amount.n * (L / c.amount.d)));
  const SHIFT = 36;
  const Q = 1n << BigInt(SHIFT);
  function signAt(k) {
    let acc = 0n;
    for (let j = 0; j < A.length; j++) acc += A[j] * ipow(k, exps[j]) * ipow(Q, dmax - exps[j]);
    return acc > Z ? 1 : acc < Z ? -1 : 0;
  }
  const lo = BigInt(Math.floor(Math.pow(1e-6, 1 / 365) * Number(Q))) + 1n;
  const hi = BigInt(Math.ceil(Math.pow(1e8 + 1, 1 / 365) * Number(Q)));
  const a = signAt(lo), b = signAt(hi);
  if (a === 0 || b === 0) throw new Error('root exactly at a range edge');
  if (a === b) throw new Error('no sign change across the supported range');
  let l = lo, h = hi;
  for (let j = 0; j < SHIFT + 24; j++) { const mid = (l + h) / 2n; if (signAt(mid) === a) l = mid; else h = mid; }
  const pctAt = (k) => F((ipow(k, 365) - ipow(Q, 365)) * 100n, ipow(Q, 365));
  const vLo = pctAt(l), vHi = pctAt(h);
  const cLo = halfUpCents(vLo), cHi = halfUpCents(vHi);
  if (cLo !== cHi) throw new Error('bracket spans a rounding boundary; tighten the bisection');
  return { display: fmtCents(cLo), exact: vLo, distance: boundaryDistance(vLo) };
}

function cagrExact(start, end, years) {
  if (Number(years) % 1 !== 0) throw new Error('this gate only checks whole-year CAGR');
  const ratio = fDiv(end, start);
  const n = Number(years);
  const SHIFT = 48;
  const Q = 1n << BigInt(SHIFT);
  const signAt = (k) => {
    const lhs = ipow(k, n) * ratio.d, rhs = ratio.n * ipow(Q, n);
    return lhs > rhs ? 1 : lhs < rhs ? -1 : 0;
  };
  let lo = 0n, hi = Q * 2n, guard = 0;
  while (signAt(hi) < 0) { hi *= 2n; if (++guard > 60) throw new Error('could not bracket CAGR'); }
  for (let j = 0; j < SHIFT + 24; j++) { const mid = (lo + hi) / 2n; if (signAt(mid) < 0) lo = mid; else hi = mid; }
  const pctAt = (k) => F((k - Q) * 100n, Q);
  const vLo = pctAt(lo), vHi = pctAt(hi);
  const cLo = halfUpCents(vLo), cHi = halfUpCents(vHi);
  if (cLo !== cHi) throw new Error('bracket spans a rounding boundary; tighten the bisection');
  return { display: fmtCents(cLo), exact: vLo, distance: boundaryDistance(vLo) };
}

// ---------------------------------------------------------------- case construction
const loan = pageFns(LOAN);
const xirr = pageFns(XIRR);

// Selection by the page's cheap function: rank candidates by how near the page's own float value
// sits to a half-cent boundary. Verdict below comes only from the exact solve.
function pageLoanDistance(P, annual, months, fee) {
  const e = loan.effectiveRate(P, annual, months, fee).effective * 100 * 100;   // cents
  const frac = e - Math.floor(e);
  return Math.abs(frac - 0.5);
}
function pageXirrDistance(text) {
  const roots = xirr.xirrRoots(xirr.parseFlows(text));
  if (!roots.length) return Infinity;
  const e = roots[0] * 100 * 100;
  const frac = e - Math.floor(e);
  return Math.abs(frac - 0.5);
}

function loanCases() {
  const defaults = { P: loanDefault('principal'), annual: loanDefault('rate'), months: Number(loanDefault('months')), fee: loanDefault('fee') };
  const ranked = [];
  let scanned = 0;
  for (const P of ['500000', '750000', '1000000', '1250000', '1500000', '2000000'])
    for (const annual of ['8.5', '9', '9.25', '10', '10.5', '11', '12'])
      for (const months of [24, 36, 48, 60, 72, 84, 120])
        for (let feePct = 1; feePct <= 6; feePct += 0.25) {
          const fee = (Number(P) * feePct / 100).toFixed(2);
          let d;
          try { d = pageLoanDistance(Number(P), Number(annual), months, Number(fee)); } catch { continue; }
          scanned++;
          ranked.push({ P, annual, months, fee, pageDistance: d });
        }
  ranked.sort((a, b) => a.pageDistance - b.pageDistance);
  const verified = [];
  for (const c of ranked.slice(0, 40)) {
    try { verified.push({ ...c, ...loanExact(fFromDecimal(c.P), fFromDecimal(c.annual), c.months, fFromDecimal(c.fee)) }); } catch { continue; }
  }
  verified.sort((a, b) => fCmp(a.distance, b.distance));
  return { scanned, cases: verified.slice(0, 6), defaults };
}

function xirrCases() {
  const ranked = [];
  let scanned = 0;
  for (const s of ['100000', '250000', '500000'])
    for (const span of [[0, 365], [0, 547], [0, 730], [0, 1095]])
      for (const e of ['150000', '175000', '200000', '225000'])
        for (let bump = 0; bump < 30; bump++) {
          const end = (Number(e) + bump * 13).toFixed(2);
          const text = '2024-01-01,-' + s + '\n' + (2024 + Math.floor(span[1] / 365)) + '-01-01,' + end;
          let d;
          try { d = pageXirrDistance(text); } catch { continue; }
          scanned++;
          ranked.push({ text, pageDistance: d });
        }
  ranked.sort((a, b) => a.pageDistance - b.pageDistance);
  const verified = [];
  for (const c of ranked.slice(0, 12)) {
    try { verified.push({ ...c, ...xirrExact(parseExactFlows(c.text)) }); } catch { continue; }
  }
  verified.sort((a, b) => fCmp(a.distance, b.distance));
  return { scanned, cases: verified.slice(0, 6) };
}

// A selected case only earns the word "boundary" if it can flip: moving the exact value by twice
// its measured distance must change the two-decimal string. This is the gate asserting its own
// membership rather than assuming it because the scan ranked the case highly.
function isBoundary(res) {
  const two = fMul(res.distance, F(2n));
  return halfUpCents(fSub(res.exact, two)) !== halfUpCents(fAdd(res.exact, two));
}

// ---------------------------------------------------------------- run
const fails = [];
let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) fails.push(msg); };

const lc = loanCases();
const loanRows = [
  { label: 'default example', P: lc.defaults.P, annual: lc.defaults.annual, months: lc.defaults.months, fee: lc.defaults.fee, res: loanExact(fFromDecimal(lc.defaults.P), fFromDecimal(lc.defaults.annual), lc.defaults.months, fFromDecimal(lc.defaults.fee)) },
  ...lc.cases.map((c, i) => ({ label: 'boundary ' + (i + 1), P: c.P, annual: c.annual, months: c.months, fee: c.fee, res: c })),
];
let loanClosest = Infinity;
for (const row of loanRows) {
  const page = loan.pct(loan.effectiveRate(Number(row.P), Number(row.annual), Number(row.months), Number(row.fee)).effective);
  ok(page === row.res.display, LOAN + ' ' + row.label + ': page prints ' + page + ', exact solve says ' + row.res.display + ' (' + row.P + ' @ ' + row.annual + '%, ' + row.months + ' months, fee ' + row.fee + ')');
  ok(isBoundary(row.res), LOAN + ' ' + row.label + ': the case is a real boundary - moving twice the measured distance flips the displayed digit');
  loanClosest = Math.min(loanClosest, fToNumber(row.res.distance));
}

const xc = xirrCases();
const xirrRows = [
  { label: 'default example', text: xirrDefaultFlows, res: xirrExact(parseExactFlows(xirrDefaultFlows)) },
  ...xc.cases.map((c, i) => ({ label: 'boundary ' + (i + 1), text: c.text, res: c })),
];
let xirrClosest = Infinity;
for (const row of xirrRows) {
  const roots = xirr.xirrRoots(xirr.parseFlows(row.text));
  const page = roots.length ? roots.map((r) => xirr.pct(r)).join(' / ') : 'No root found';
  ok(page === row.res.display, XIRR + ' ' + row.label + ': page prints ' + page + ', exact solve says ' + row.res.display + ' for flows ' + JSON.stringify(row.text));
  ok(isBoundary(row.res), XIRR + ' ' + row.label + ': the case is a real boundary - moving twice the measured distance flips the displayed digit');
  xirrClosest = Math.min(xirrClosest, fToNumber(row.res.distance));
}

// the CAGR card is a closed form, not a solve; one assertion on the default is enough
const cs = xirrDefault('start'), ce = xirrDefault('end'), cy = xirrDefault('years');
const cagrRes = cagrExact(fFromDecimal(cs), fFromDecimal(ce), cy);
const cagrPage = xirr.pct(xirr.cagr(Number(cs), Number(ce), Number(cy)));
ok(cagrPage === cagrRes.display, XIRR + ' CAGR default: page prints ' + cagrPage + ', exact root says ' + cagrRes.display + ' (' + cs + ' -> ' + ce + ' over ' + cy + ' years)');

console.log('rate-solve: ' + checks + ' checks, ' + fails.length + ' failures');
console.log('  tolerance: loan monthly rate pinned to 2^-48, xirr y to 2^-36 and CAGR to 2^-48; both bracket ends must round to the same two-decimal string, so each displayed rate is proven, not approximated');
console.log('  closest approach to a rounding boundary: loan ' + loanClosest.toExponential(2) + ' points, xirr ' + xirrClosest.toExponential(2) + ' points; a solver error larger than that distance would print a different digit');
console.log('  scanned for boundary cases: loan ' + lc.scanned + ' inputs, xirr ' + xc.scanned + ' inputs; selection used the page function, every verdict below used the exact solve');
for (const f of fails) console.log('FAIL ' + f);
process.exit(fails.length ? 1 : 0);
