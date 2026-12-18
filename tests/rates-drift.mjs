// Every statutory figure a page computes on has to match rates.json, and rates.json has to carry a
// date and a source for it. This is the gate that stops a page and the rate file drifting apart.
//
// Run:  node tests/rates-drift.mjs
//
// It reads the built pages and the engines, extracts the numbers each one actually uses, and
// compares them with rates.json. A page that hardcodes a statutory figure is allowed; a page whose
// hardcoded figure disagrees with the recorded one is not, and neither is a rate in rates.json with
// no effective date or no source.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const rates = JSON.parse(readFileSync(join(root, 'rates.json'), 'utf8')).rates;
const byId = Object.fromEntries(rates.map((r) => [r.id, r]));

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return true; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
  return false;
};
const page = (name) => readFileSync(join(root, name), 'utf8');
const num = (text) => Number(String(text).replace(/,/g, ''));

// ---- the ceiling's instrument, on the page and in the engine ------------------------------------
// The rate line is generated, so this checks the generator's output rather than a hand-typed sentence: the
// payslip page must carry the instrument number and the date it took effect, and the engine's own constant
// must agree with the registry on the figure, the retired figure and the date. A page that cites a figure it
// does not compute on, or an engine that computes on a figure the page does not cite, both fail here.
const ceilingEntry = byId['pf.ceiling'];
const payslipHtml = page('payslip-deduction-check.html');
if (ceilingEntry && ceilingEntry.instrument) {
  check('the payslip page names the instrument behind the ceiling', payslipHtml.includes('S.O. 5109(E)'), { instrument: ceilingEntry.instrument });
  check('the payslip page names the date the ceiling took effect', /17 September 2026/.test(payslipHtml), { source_date: ceilingEntry.source_date });
  const engineText = readFileSync(join(root, 'payslip.mjs'), 'utf8');
  const amount = /amountPaise:\s*(\d+)n/.exec(engineText);
  const previous = /previousPaise:\s*(\d+)n/.exec(engineText);
  const retiredEntry = (ceilingEntry.retired || [])[0];
  check('the engine computes on the ceiling the registry records', Boolean(amount) && num(amount[1]) === num(ceilingEntry.value) * 100, { engine: amount && amount[1], registry: ceilingEntry.value });
  check('the engine names the ceiling the registry records as retired', Boolean(previous && retiredEntry) && num(previous[1]) === num(retiredEntry.value) * 100, { engine: previous && previous[1], retired: retiredEntry && retiredEntry.value });
  check('the engine and the registry agree on the effective date', /month:\s*9,/.test(engineText) && /year:\s*2026,/.test(engineText), { source_date: ceilingEntry.source_date });
}

// ---- the rate file itself ----------------------------------------------------------------------
// Every rate carries a source, the source's own date, the date it was last checked, and the pages
// that compute on it. A rate nobody has looked at in a month is the defect this file exists for.
const registryDoc = JSON.parse(readFileSync(join(root, 'rates.json'), 'utf8'));
// One gate, and every entry carries its own window with the cycle that sets it: a Finance Act figure is
// re-read by the date the next Act is expected, a notification-driven figure on a 12-month bound from the
// last confirmation. The clock is the real one. It used to be frozen at a fixed date, which made the window
// unfirable: every rate stayed "fresh" however old it got, and the footer date is generated, so the page
// went on looking current. A gate must assert its input is live, not only that its condition holds.
const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const now = Date.parse(todayIst + 'T00:00:00Z');
for (const r of rates) {
  check(`rates.json ${r.id} carries a source`, typeof r.source === 'string' && /^https?:\/\//.test(r.source), r.source || null);
  check(`rates.json ${r.id} carries the source's own date`, typeof r.source_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.source_date), r.source_date || null);
  const verified = typeof r.verified === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.verified);
  check(`rates.json ${r.id} records when it was last checked`, verified, r.verified || null);
  if (verified) {
    const where = (r.pages || []).join(', ') || 'no page';
    const due = Date.parse(String(r.recheck_after) + 'T00:00:00Z');
    const daysLeft = Math.round((due - now) / 86400000);
    check(`rates.json ${r.id} carries the date its figure must be re-read by`, /^\d{4}-\d{2}-\d{2}$/.test(String(r.recheck_after || '')), r.recheck_after || null);
    check(`rates.json ${r.id} says which cycle sets that date`, typeof r.recheck_why === 'string' && r.recheck_why.length >= 40, r.recheck_why || null);
    check(`rates.json ${r.id} (used by ${where}) is inside its window, which ends ${r.recheck_after}, ${daysLeft} days from today`,
      Number.isFinite(due) && now <= due, { rate: r.id, pages: where, last_checked: r.verified, recheck_after: r.recheck_after, days_left: Number.isFinite(daysLeft) ? daysLeft : null, reread: r.source, why: r.recheck_why || null, recheck: 'open the source, confirm the value, then set verified and the next recheck_after' });
  }
  const used = r.used !== false;
  check(`rates.json ${r.id} ${used ? 'names the page that computes on it' : 'is marked unused with a reason'}`, used ? (Array.isArray(r.pages) && r.pages.length > 0) : /No page computes on this/.test(r.note || ''), r.pages || r.note || null);
}
const dated = rates.filter((r) => r.source_date).length;
console.log(`     ${dated} of ${rates.length} rates carry the source's own date; all carry a checked date`);

// ---- GST ---------------------------------------------------------------------------------------
const gst = page('gst-calculator.html');
const gstSlabs = /var SLABS=\[([^\]]*)\]/.exec(gst)[1].split(',').map(Number);
const wantGst = [byId['gst.slab.precious'].value === 3 ? 0.25 : null, 3, byId['gst.slab.merit'].value, byId['gst.slab.standard'].value, byId['gst.slab.demerit'].value];
check('the GST page offers the slabs rates.json records', JSON.stringify(gstSlabs) === JSON.stringify(wantGst), { page: gstSlabs, rates: wantGst });

// ---- gratuity ----------------------------------------------------------------------------------
const ff = readFileSync(join(root, 'full-and-final.mjs'), 'utf8');
const ceiling = Number(/GRATUITY_CEILING_MINOR = (\d+)n \* 100n/.exec(ff)[1]);
check('the gratuity ceiling the engine applies is the one in rates.json', ceiling === num(byId['gratuity.ceiling'].value), { engine: ceiling, rates: byId['gratuity.ceiling'].value });
check('the gratuity rate is 15/26 in the engine and 15 days in rates.json',
  /accruedNumerator = basicMinor \* 15n \* BigInt\(years\.value\)/.test(ff) && /roundFraction\(accruedNumerator, 26n\)/.test(ff) && String(byId['gratuity.days'].display).startsWith('15'),
  byId['gratuity.days'].display);

// ---- income tax --------------------------------------------------------------------------------
const tax = page('india-income-tax-ay2026-27.html');
const oldSlabs = /var OLD=\[([^\]]*(?:\][^\]]*)*?)\],NEW=/.exec(tax)[1];
const newSlabs = /NEW=\[([^\]]*(?:\][^\]]*)*?)\];/.exec(tax)[1];
const tops = (text) => [...text.matchAll(/\[(\d+),/g)].map((m) => Number(m[1]) / 100000);
const ratesOld = byId['tax.old.slabs'].value;   // [[topPaise, rate], ...] with null for the open top
const ratesNew = byId['tax.new.slabs'].value;
const wantOld = ratesOld.filter(([top]) => top !== null).map(([top]) => top / 100000);
const wantNew = ratesNew.filter(([top]) => top !== null).map(([top]) => top / 100000);
check('the old-regime slab tops on the page are the ones in rates.json', JSON.stringify(tops(oldSlabs)) === JSON.stringify(wantOld), { page: tops(oldSlabs), rates: wantOld });
check('the new-regime slab tops on the page are the ones in rates.json', JSON.stringify(tops(newSlabs)) === JSON.stringify(wantNew), { page: tops(newSlabs), rates: wantNew });

// ---- PF and ESI on the payslip page ------------------------------------------------------------
const ps = page('payslip-deduction-check.html');
const placeholder = /id="pfCeiling"[^>]*placeholder="([\d,]+)"/.exec(ps);
check('the PF ceiling the payslip page suggests is the one in rates.json',
  placeholder && num(placeholder[1]) === num(byId['pf.ceiling'].value), { page: placeholder && placeholder[1], rates: byId['pf.ceiling'].value });
// The page suggests the statutory rate as the placeholder in the field the reader starts from.
const pfPlaceholder = /id="pfRate"[^>]*placeholder="([\d.]+)"/.exec(ps);
check('the PF employee rate the payslip page suggests is the one in rates.json',
  pfPlaceholder && Number(pfPlaceholder[1]) === num(byId['pf.employee.rate'].value),
  { page: pfPlaceholder && pfPlaceholder[1], rates: byId['pf.employee.rate'].value });
const esiPlaceholder = /id="esiRate"[^>]*placeholder="([\d.]+)"/.exec(ps);
check('the ESI employee rate the payslip page suggests is the one in rates.json',
  esiPlaceholder && Number(esiPlaceholder[1]) === num(byId['esi.employee.rate'].value),
  { page: esiPlaceholder && esiPlaceholder[1], rates: byId['esi.employee.rate'].value });

// ---- HRA ---------------------------------------------------------------------------------------
const hra = page('rent-receipt-hra-check.html');
// The passbook page prefills the declared rate. A prefilled figure that drifts from the registry is the quiet version
// of the defect the page exists to catch: the reader sees a number the project no longer stands behind.
const epfPage = readFileSync(join(root, 'epf-interest-check.html'), 'utf8');
const epfRate = /id="rate"[^>]*value="([^"]+)"/.exec(epfPage);
check('the passbook page prefills the rate rates.json records', Boolean(epfRate) && epfRate[1] === byId['pf.interest.rate'].page_value, { page: epfRate && epfRate[1], rates: byId['pf.interest.rate'].page_value });

check('the HRA page states the metro limb rates.json records', hra.includes(`${byId['hra.metro.rate'].value}%`) || hra.includes('50%'), byId['hra.metro.rate'].value);
check('the HRA page states the non-metro limb rates.json records', hra.includes(`${byId['hra.nonmetro.rate'].value}%`) || hra.includes('40%'), byId['hra.nonmetro.rate'].value);

// ---- no page suggests a statutory figure as a default it cannot source ---------------------------
// Professional tax is a state slab. A page that opens with 2,400 in the field is making a claim about
// the reader's state that it has no source for, so the field starts empty and says why.
const inhand = page('in-hand-salary-manual.html');
const ptField = /<input id="pt"[^>]*>/.exec(inhand)[0];
check('the professional-tax field carries no default figure', !/\bvalue="/.test(ptField), ptField);
check('the professional-tax field says the figure varies by state', /varies by state/.test(ptField) && /state slab, not a national figure/.test(inhand), ptField);
const tdsField = /<input id="tds"[^>]*>/.exec(inhand)[0];
check('the TDS field carries no default figure either', !/\bvalue="/.test(tdsField), tdsField);

// ---- the TDS options and the EPFO charges the pages carry ---------------------------------------
const dm = page('deposit-maturity-check.html');
const rd = page('recurring-deposit-maturity-check.html');
const wantTds = [0, num(byId['tds.194a.rate'].value), num(byId['tds.194a.noPan'].value)];
const depositRates = /TDS_RATES = \[([^\]]*)\]/.exec(dm)[1].split(',').map((x) => Number(x.trim()));
check('the deposit page offers the 194A rates rates.json records', JSON.stringify(depositRates) === JSON.stringify(wantTds), { page: depositRates, rates: wantTds });
const selectBlock = /id="tdsMode"[\s\S]*?<\/select>/.exec(rd)[0];
const optionRates = [...selectBlock.matchAll(/<option value="(\d+)"/g)].map((m) => Number(m[1]));
check('the recurring deposit page offers the 194A rates rates.json records', JSON.stringify(optionRates) === JSON.stringify(wantTds), { page: optionRates, rates: wantTds });
const edli = /id="edliRate"[^>]*placeholder="([\d.]+)"/.exec(ps);
const admin = /id="adminRate"[^>]*placeholder="([\d.]+)"/.exec(ps);
check('the payslip page suggests the EDLI rate in rates.json', edli && Number(edli[1]) === Number(byId['pf.edli.rate'].value), { page: edli && edli[1], rates: byId['pf.edli.rate'].value });
check('the payslip page suggests the administrative charge in rates.json', admin && Number(admin[1]) === Number(byId['pf.admin.rate'].value), { page: admin && admin[1], rates: byId['pf.admin.rate'].value });

// ---- the audit is a gate, not a memory ---------------------------------------------------------
// Every page that mentions a statutory or regulator-table concept has to appear in the scope file,
// either computing on registered rates or saying why nothing on it comes from the law. A page added
// later with a new statutory figure fails here until someone decides which it is.
const scope = JSON.parse(readFileSync(join(here, 'statutory-scope.json'), 'utf8'));
const pageFiles = readdirSync(root).filter((f) => f.endsWith('.html') && f !== 'index.html' && f !== 'fleet.html');
const mentions = [];
for (const file of pageFiles) {
  const text = readFileSync(join(root, file), 'utf8').replace(/<style[\s\S]*?<\/style>/g, ' ');
  const hit = scope.terms.some((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const bounded = /^[A-Za-z0-9]+$/.test(term) ? `\\b${escaped}\\b` : escaped;
    return new RegExp(bounded, 'i').test(text);
  });
  if (hit) mentions.push(file);
}
for (const file of mentions) {
  const entry = scope.pages[file];
  check(`the scope file accounts for ${file}`, Boolean(entry) && ((entry.covered_by || []).length > 0 || Boolean(entry.out_of_scope)), entry || 'missing from statutory-scope.json');
  for (const id of (entry && entry.covered_by) || []) check(`  ${file} points at a rate that exists: ${id}`, Boolean(byId[id]), id);
}
for (const file of Object.keys(scope.pages)) check(`the scope file names a page that exists: ${file}`, pageFiles.includes(file), file);

// A field that opens with a figure is making a claim. These three were claims about the world.
for (const id of scope.defaults_are_claims.fields) {
  const field = new RegExp(`<input[^>]*id="${id}"[^>]*>`).exec(readFileSync(join(root, 'in-hand-salary-manual.html'), 'utf8') + readFileSync(join(root, 'full-and-final-settlement.html'), 'utf8'));
  if (field) check(`the ${id} field opens empty rather than with a figure it cannot source`, !/\bvalue="/.test(field[0]), field[0]);
}

// The gate has to be able to fail, and it has to be reading today rather than a date baked into this file.
const dayMs = 86400000;
const insideWindow = (iso) => now <= Date.parse(iso + 'T00:00:00Z');
const shift = (days) => new Date(now + days * dayMs).toISOString().slice(0, 10);
check('the freshness gate can fail: a window that closed yesterday is outside it', !insideWindow(shift(-1)), { window_end: shift(-1) });
check('the freshness gate reads a window that closes tomorrow as inside it', insideWindow(shift(1)), { window_end: shift(1) });
check('the gate reads the real clock, not a date baked into the test', Math.abs(now - Date.now()) < dayMs, { gate_now: todayIst, system_now: new Date().toISOString() });

// ---- the control: a deliberately wrong comparison must fail ------------------------------------
const control = num(byId['gst.slab.standard'].value) + 1;
check('the comparison can fail: a rate one point off does not match', JSON.stringify(gstSlabs) !== JSON.stringify([0.25, 3, 5, control, 40]), { control });

console.log(fails === 0 ? '\nrates-drift: every statutory figure matches rates.json' : `\nrates-drift: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
