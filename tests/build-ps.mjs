// Regenerate payslip-deduction-check.html from tests/template-ps.html and payslip.mjs.
//
// Run:  node tests/build-ps.mjs          (writes the page)
//       node tests/build-ps.mjs --check  (exits non-zero if the built page differs from the one on disk)
//
// The engine is embedded with comments and blank lines stripped: same code, same behaviour, and the
// harnesses run both the page's copy and payslip.mjs so the two cannot drift. The build refuses a
// page whose engine is incomplete or whose script tags do not line up, because that class of failure
// still renders in a browser.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { applyRates, rate, stampDate } from './rates.mjs';
import { epsSplit, formatMoney } from '../payslip.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const templatePath = join(here, 'template-ps.html');
const enginePath = join(root, 'payslip.mjs');
const outPath = join(root, 'payslip-deduction-check.html');
const check = process.argv.includes('--check');

for (const path of [templatePath, enginePath]) {
  if (!existsSync(path)) throw new Error(`build-ps: missing ${path}`);
}

const template = readFileSync(templatePath, 'utf8');

// The worked example is rendered from the engine on the registry's own rates, not typed into the page. A
// paragraph with the figures written into it would drift from the arithmetic the first time a rate moved, and
// naming its rates is the one thing this page does that the competitor does not. tests/ps-example.mjs
// recomputes every figure here and fails on a difference, so a hand-edited number cannot survive a run.
function workedExample() {
  const paise = (rupees) => BigInt(Math.round(Number(rupees) * 100));
  const hundredths = (pct) => BigInt(Math.round(Number(pct) * 100));
  const ceilingEntry = rate('pf.ceiling');
  const employeeEntry = rate('pf.employee.rate');
  const epsEntry = rate('pf.eps.rate');
  const capEntry = rate('pf.eps.cap');
  const WAGES = 4000000n; // the example's premise: wages above the ceiling, typed as 40,000 below
  const split = epsSplit({
    wages: WAGES,
    ceiling: paise(ceilingEntry.value),
    employeeRate: hundredths(employeeEntry.value),
    employerRate: hundredths(employeeEntry.value),
    epsRate: hundredths(epsEntry.value),
    epsCap: paise(capEntry.value),
    rounding: 'nearest',
  });
  const m = (value) => formatMoney(value);
  const cite = (entry) => {
    const year = String(entry.source_date || '').slice(0, 4);
    const title = year && !entry.source_title.includes(year) ? `${entry.source_title}, ${stampDate(entry.source_date)}` : entry.source_title;
    return entry.source ? `<a href="${entry.source}">${title}</a>` : title;
  };
  const rows = [
    ['PF wages the contribution is worked on',
      m(split.pfWages),
      `the ceiling of ${m(split.ceiling)} a month, not the ${m(split.wages)} paid, by ${cite(ceilingEntry)}`],
    ['Your share, at ' + employeeEntry.display + ' per cent',
      m(split.yourShare),
      `${employeeEntry.display} per cent of ${m(split.pfWages)}, rounded to the nearest rupee, by ${cite(employeeEntry)}`],
    ["The employer's share, at " + employeeEntry.display + ' per cent',
      m(split.employerShare),
      `the employer's provident fund contribution is the difference between this and the pension share, by ${cite(employeeEntry)}`],
    ['Of which the pension share, at ' + epsEntry.display + ' per cent',
      m(split.eps),
      `${epsEntry.display} per cent of ${m(split.pfWages)} is ${m(split.epsExact)} exactly, which is ${m(split.eps)} rounded to the nearest rupee, and that is the published maximum of ${m(paise(capEntry.value))} a month, by ${cite(epsEntry)} and ${cite(capEntry)}`],
    ['Into the provident fund from the employer',
      m(split.employerEpf),
      `${m(split.employerShare)} less the pension share of ${m(split.eps)}`],
    ['Reaching your EPF account',
      m(split.toEpfAccount),
      `${m(split.yourShare)} of yours plus ${m(split.employerEpf)} of the employer's, not the ${m(split.yourShare + split.employerShare)} the two ${employeeEntry.display} per cent columns add to`],
  ];
  const body = rows.map(([label, amount, basis], index) => {
    const strong = index === rows.length - 1;
    const name = strong ? `<strong>${label}</strong>` : label;
    return `<tr><td>${name}<small>${basis}</small></td><td>${strong ? `<strong>${amount}</strong>` : amount}</td></tr>`;
  }).join('\n');
  return `<h2 id="worked">Worked example: where the employer's ${employeeEntry.display} per cent goes</h2>
<p class="note">Take PF wages of ${m(WAGES)} a month, which is above the ceiling, and the rates this page carries. You are deducted ${employeeEntry.display} per cent and the employer pays ${employeeEntry.display} per cent, and the two columns on a payslip add to ${m(split.yourShare + split.employerShare)}. What reaches the provident fund account is ${m(split.toEpfAccount)} of it, because the pension share comes out of the employer's half before it gets there. That gap is the question a payslip raises and does not answer, and nothing about it is incorrect.</p>
<div class="scroll"><table class="pstable">
<thead><tr><th>Line and where its rate comes from</th><th>Amount</th></tr></thead>
<tbody>
${body}
</tbody></table></div>
<p class="note">The other mistake this example makes visible: a payslip that deducts ${m(split.uncappedYourShare)} is applying ${employeeEntry.display} per cent to the ${m(split.wages)} paid instead of to the ${m(split.ceiling)} ceiling. Type ${m(split.wages)} as the wage base with ${m(split.ceiling)} as the ceiling into the check above, and the PF line is named as that difference rather than left as a number the reader has to notice.</p>`;
}

let font;
const fontPath = join(here, 'fonts', 'aime-400.woff2');
if (existsSync(fontPath)) {
  font = readFileSync(fontPath).toString('base64');
} else {
  // The suite's display face is embedded in every page already; reuse the same bytes so this page
  // matches the others instead of falling back to a system face.
  const donor = [outPath, join(root, 'move-out-settlement.html')].find((p) => existsSync(p));
  const match = donor && /src:url\("data:font\/woff2;base64,([A-Za-z0-9+/=]+)"\)/.exec(readFileSync(donor, 'utf8'));
  if (!match) throw new Error('build-ps: no font at tests/fonts/aime-400.woff2 and none to reuse from a built page');
  font = match[1];
}

// The engine imports the one money formatter, so the page carries that module too: inlined ahead of the engine and
// stripped the same way, and its import line removed so the page stays a classic script with no module syntax.
// The parentheses matter: without them the chain binds to the second operand only and the engine's own export
// lines survive, which is how this patch first failed.
const engine = (readFileSync(enginePath, 'utf8') + '\n' + readFileSync(join(root, 'money.mjs'), 'utf8'))
  .replace(/^import .*$/gm, '')
  .replace(/^export /gm, '')
  .replace(/\/\*\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*\n/gm, '')
  .replace(/\n{2,}/g, '\n')
  .trim();

if (/export /.test(engine)) throw new Error('build-ps: an export survived');

const out = applyRates(template
  .replace('__FONT_B64__', () => font)
  .replace('__ENGINE__', () => engine)
  .replace('__EPS_EXAMPLE__', () => workedExample()));
for (const placeholder of ['__FONT_B64__', '__ENGINE__', '__EPS_EXAMPLE__']) {
  if (out.includes(placeholder)) throw new Error('build-ps: placeholder left in the output: ' + placeholder);
}
for (const marker of ['<!-- suite-nav -->', '<!-- /suite-nav -->', 'class="suite-next"', 'class="suite-line"', 'id="worked"', 'id="crosslink"']) {
  if (!out.includes(marker)) throw new Error('build-ps: the suite footer is missing ' + marker + ', so this page would ship without it');
}
if ((out.match(/<script>/g) || []).length !== 2) throw new Error('build-ps: script tag count is wrong: ' + (out.match(/<script>/g) || []).length);
for (const fn of ['function checkPayslip(', 'function statementText(', 'function formatMoney(', 'function formatPercent(', 'function applyRate(', 'function basisLines(', 'function parsePercent(', 'function epsSplit(', 'function describeOwnArithmetic(']) {
  if (!out.includes(fn)) throw new Error('build-ps: engine incomplete, missing ' + fn);
}

// The page is build output plus the nav block, and nav.mjs runs after the build by design. The
// identity is therefore the two together: this check proves the template and engine reproduce
// everything except the nav block, and `nav.mjs --check` proves the block itself is current. Comparing
// raw bytes here would fail on every correctly built page, which is how a guard gets switched off.
const stripNav = (html) => html
  .replace(/<!-- suite-nav -->[\s\S]*?<!-- \/suite-nav -->\n?/g, '')
  .replace(/<style id="suite-nav-style">[\s\S]*?<\/style>\n?/g, '');

if (check) {
  const current = existsSync(outPath) ? readFileSync(outPath, 'utf8') : '';
  if (stripNav(current) !== stripNav(out)) {
    console.error(`build-ps: the page on disk differs from the template and engine (${Buffer.byteLength(out)} would be written, ${Buffer.byteLength(current)} on disk, compared with the nav block set aside)`);
    process.exit(1);
  }
  console.log(`build-ps: the page on disk is byte for byte what this build produces, once the nav block is set aside (${Buffer.byteLength(out)} built, ${Buffer.byteLength(current)} on disk)`);
} else {
  writeFileSync(outPath, out);
  console.log(`build-ps: wrote ${outPath} (${Buffer.byteLength(out)} bytes)`);
}
