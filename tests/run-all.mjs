// One number that covers the pages, rather than a number that covers some of them.
//
// Run:  node tests/run-all.mjs
//
// Each suite is run as its own process and judged on its exit code, so a suite that fails cannot be
// averaged away by the others. The floor is a count of suites that must have run: a run where nothing
// executed is a failure, not a pass.
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { keyFor, declaredInputs, touchedFromLog, dropLog, diffFiles, saveHashCache, hashStats } from './suite-key.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const SUITES = [
  ['guards.mjs', [], 'guards self-test'],
  ['guards.mjs', ['--mutate', 'population'], 'guards mutant population'],
  ['guards.mjs', ['--mutate', 'probe'], 'guards mutant probe'],
  ['guards.mjs', ['--mutate', 'compare'], 'guards mutant compare'],
  ['guards.mjs', ['--mutate', 'fetch'], 'guards mutant fetch'],
  ['guards.mjs', ['--mutate', 'cachebust'], 'guards mutant cachebust'],
  ['worked.mjs', []],
  ['probe-calculators.mjs', []],
  ['probe-calculators.mjs', ['--control'], 'probe control'],
  ['index-cards.mjs', []],
  ['fleet-count.mjs', []],
  ['shell-selftest.mjs', [], 'the check-page shell'],
  ['generators-idempotent.mjs', []],
  ['nav.mjs', ['--check'], 'nav --check'],
  ['cg-page.mjs', [], 'the capital-gains page'],
  ['at-page.mjs', [], 'the advance-tax planner'],
  ['rb-page.mjs', [], 'the section 156 rebate page'],
  ['hl-page.mjs', [], 'the home-loan caps page'],
  ['pt-state.mjs', [], 'the professional tax table'],
  ['slip-pt.mjs', [], 'the professional tax block on the payslip page'],
  // The dangling-Next: detector, on fixtures: the fleet is clean, so a detector never shown firing on a failing
  // input is the same shape as the defect it was written for.
  ['nav.mjs', ['--selftest'], 'nav dangling-link detector selftest'],
  ['build.mjs', ['--check'], 'build --check (move-out)'],
  ['build-cc.mjs', ['--check'], 'build-cc --check (credit card)'],
  ['tap-cc.mjs', [], 'the credit card page by dispatched touch at 412x915'],
  ['cc-oracle-crosscheck.mjs', [], 'the credit card engine against the exact-fraction oracle'],
  ['copy-path.mjs', [], 'the copy control on the move-out page: clipboard, fallback, and the text itself'],
  // The audit the parent ordered: for each UNMEASURED script, what input does it need and can that input be made in a
  // few lines? These five answered yes - they run green from the repo root with nothing generated - so they collapse
  // into the suite rather than sitting in a list of things that merely looked awkward.
  ['claim-page.mjs', [], 'the claim block and the page fit at five widths'],
  ['csv-reconciliation.mjs', [], 'the CSV reconciliation'],
  ['ff-page.mjs', [], 'the fee page'],
  ['fixtures.mjs', [], 'the hand-worked fixtures'],
  ['hash-structural.mjs', [], 'page hashes against tests/updated.json'],
  ['build-dm.mjs', ['--check'], 'build-dm --check (deposit maturity)'],
  ['build-hb.mjs', ['--check'], 'build-hb --check (hospital bill)'],
  ['hb-page.mjs', []],
  ['hb-crosscheck.mjs', []],
  ['hb-gates.mjs', []],
  // The grouping table. Every other money suite asserts the value of a figure, and a grouping defect does not
  // change a value, which is why one shipped: 1500 printed as 15,00 passed all 76 suites. This one asserts the
  // rendered string at every boundary from 99 upward, on the shared formatter and on each page's own copy.
  ['money-format.mjs', []],
  // Copy that carries a number the page did not compute. Two renders per branch with deliberately different
  // figures: a number that survives both is either a constant of the rule or an example that leaked into the
  // sentence. The loan page shipped the ICICI example's "41,822 is really 41,822.008" under every loan typed.
  ['no-static-figures.mjs', []],
  // Text cut off by the box it is drawn in. Narrowing the desktop form column clipped a placeholder mid-word,
  // the second control to lose its text to a width change in one night. Measured against the element's own box.
  ['no-clipped-text.mjs', []],
  // The same defect one layer down, where no-clipped-text cannot see it: a select's option text is not a laid-out
  // child, so the browser clips it with no ellipsis and the element-box gate reads a control that is exactly its
  // own width. Measured as canvas text in the control's computed font against its content width minus the native
  // indicator, for every option at 390 and 320 - the payslip page shipped "The category with the higher exemption
  // limit" at 362px inside 308px of room, cut mid-word with the chevron on top of it.
  ['select-fit.mjs', []],
  // Two layout suites that were excluded with a STALE and a REAL marker, and are now green: the REAL was the
  // sideways scroll at 320 with a wide figure (fixed in the templates by letting the DIFFERS line wrap inside the
  // amount column), and the STALE was a copy button the page no longer has (the suite now pins the control the
  // page does have). A suite that is green and outside the count is the thing this runner just stopped doing.
  ['dm-layout.mjs', [], 'the deposit page at five widths, empty and with the widest figure'],
  // A check that had never run: it compares settlement.mjs and the engine embedded in move-out-settlement.html
  // against an independent Python oracle over 20,000 cases. It used to need a manual `python3 tests/oracle.py`
  // first, which is why it sat unmeasured - an oracle nothing reads is a document. It now generates its own cases.
  ['crosscheck.mjs', [], 'the move-out settlement against the independent oracle'],
  // The claim block on the settlement page: what the tenant was paid back, compared against the three
  // conventions. It was written for the page and then never run by the runner, so the feature's own suite sat in
  // the pending list while claimComparison stayed unexercised by anything the gate ran.
  ['claim-crosscheck.mjs', [], 'the paid-back claim block against the three conventions'],
  // The standing half of statement-wording: the terms, the tolerance guard, the claim block and the determinism.
  // Its historical half (byte identity against 447fee0, and the page diff) is red for reasons of history and runs
  // with --historical - the split was measured, not assumed.
  ['statement-wording.mjs', [], 'the statement wording properties'],
  // Two of the 42 UNMEASURED scripts, run once by hand on 17 December and green: eb-page checks the electricity-bill
  // page, page-paths checks that every page's stated paths are the ones it serves. Both are promoted here rather
  // than left in the list, which is the only way that list shrinks.
  ['eb-page.mjs', [], 'the electricity bill page'],
  ['page-paths.mjs', [], 'every page serves the paths it states'],
  ['rd-layout.mjs', [], 'the recurring deposit page at its widths with 120 instalments'],
  // The core loop driven by real touch events at Pixel portrait, with a frame at each step. The bar names a
  // real-touch run because a click and a tap differ in hit-target size and in scroll behaviour, and a
  // dispatched mouse click cannot see that. Frames land in /downloads/shots/ named for the build.
  ['touch-loop.mjs', []],
  // Every page's head names its own page. The loan page went live with an electricity bill's title,
  // description, canonical and structured data, and no suite looked at the head at all.
  ['head-check.mjs', []],
  // Whose figures the page is talking about. The notice page shipped an example state saying "recovered from you"
  // under a header saying the figures were not the reader's settlement. The first-person version of that defect had
  // been fixed and checked; nobody ran the same check one pronoun over. Reads the real clipboard payload, and fails
  // in both directions.
  ['example-voice.mjs', []],
  // The passbook interest engine against a second implementation written from para 60's three terms rather than from
  // the engine's month loop. It caught a real defect on its first run: a withdrawal was earning for its own month,
  // which the paragraph does not allow, and that is a whole month's interest on the amount.
  ['epf-interest.mjs', []],
  // The passbook page, driven: the example state, a correct figure, the rounding band on both sides, the
  // closing-balance convention explained rather than accused, an unexplained shortfall asking for a check, the
  // wrong-document case naming its row, the clipboard payload read back, and the rate's source appearing only when
  // that is the rate used.
  ['epf-page.mjs', []],
  // The render harness, proving it repeats itself. The comparison it does needs two trees, so what runs here is the
  // property the comparison rests on: the same tree captured twice must produce identical captures.
  ['render-diff.mjs', ['--selftest'], 'render-diff selftest'],
  // The population baseline: every page captured twice and compared. The three-page selftest could not see the defect
  // it existed for, so the thing that runs periodically is the whole fleet, not a sample of it.
  ['render-diff.mjs', ['--selftest', '--all'], 'render-diff population selftest'],
  // The deploy ledger's refusal rule, exercised on fixtures: a gate that is unrun, a gate that failed, and a gate
  // that is absent from the list entirely, which must not read as a pass.
  ['gate-ledger.mjs', ['--selftest'], 'gate ledger self-test'],
  ['worked.mjs', ['--selftest'], 'oracle selftest'],
  ['ps-ceiling.mjs', []],
  ['ps-message.mjs', []],
  ['ps-page.mjs', []],
  ['ps-crosscheck.mjs', []],
  ['ps-hash.mjs', []],
  ['ps-netpay.mjs', []],
  ['ps-blankrate.mjs', []],
  ['ps-example.mjs', []],
  ['crosslink.mjs', []],
  ['lq-letter.mjs', []],
  ['dm-letter.mjs', []],
  ['mo-letter.mjs', []],
  ['eb-letter.mjs', []],
  ['cc-letter.mjs', []],
  ['rd-letter.mjs', []],
  ['hb-letter.mjs', []],
  ['numerals.mjs', []],
  ['loan-engine.mjs', []],
  ['refinance-engine.mjs', []],
  ['fee-engine.mjs', []],
  ['invoice-engine.mjs', []],
  ['build-invoice.mjs', ['--check'], 'build-invoice --check (invoice cash now)'],
  ['build-fee-financing.mjs', ['--check'], 'build-fee-financing --check (refinance fee financing)'],
  ['build-refinance.mjs', ['--check'], 'build-refinance --check (loan refinance break-even)'],
  ['build-loan.mjs', ['--check'], 'build-loan --check (loan offer comparison)'],
  ['slip-engine.mjs', []],
  ['build-slip.mjs', ['--check'], 'build-slip --check (salary slip)'],
  ['slip-check.mjs', []],
  ['rates-drift.mjs', []],
  ['gst-page.mjs', []],
  ['states.mjs', []],
  ['emi-page.mjs', []],
  ['pw-page.mjs', []],
  ['analytics-flag.mjs', []],
  ['no-external.mjs', []],
  ['dm-page.mjs', []],
  ['cc-page.mjs', []],
  ['ls-crosscheck.mjs', [], 'loan schedule: the engine against the exact-Fraction oracle'],
  ['ls-page.mjs', [], 'loan schedule page'],
  ['run-all.mjs', ['--selftest'], 'runner self-test'],
  // Batch one of the retired-script triage, first five: no fixture needed, all green when measured on
  // 13 December 2026.
  ['rate-rounding.mjs', []],
  ['rate-solve.mjs', []],
  ['gst-midpoint.mjs', []],
  ['tax-oracle.mjs', []],
  ['claim-crosscheck.mjs', []],
  // Second five, same triage.
  ['dm-crosscheck.mjs', []],
  ['ff-crosscheck.mjs', []],
  ['lq-crosscheck.mjs', []],
  ['rd-crosscheck.mjs', []],
  ['cc-predictions.mjs', []],
  // These three read their oracle by a path resolved from the script, so the runner may be started anywhere.
  ['eb-crosscheck.mjs', []],
  ['hh-crosscheck.mjs', []],
  // Batch two of the triage. served.mjs used to key its population on the diff against origin/main, which is
  // empty the moment main is pushed, so it passed after every deploy without fetching a byte; it now reads back
  // the pages the last page commit changed and fails if it has nothing to read. hash-structural compared page
  // dates against git instead of the manifest that governs them and printed 36 false disagreements while
  // exiting 0; it now compares against tests/updated.json and fails on a page it cannot check.
  // The phone design review, as a ratchet. phone-first was correct, measured the right things, and was not in this
  // list, so "phone design review passes" was a named go-live axis that nothing checked: it reported 42 of 56 pages
  // below its 16px floor while every run said green. The baseline is the pages that pass today and may only grow.
  ['phone-gate.mjs', [], 'phone gate: no page that passed the 16px floor has regressed'],
  ['ssc-fit-gate.mjs', [], 'ssc-fit: every file lands inside the window and holds the shape'],
  ['served.mjs', ['--wait', '60'], 'served: the last deploy, read back from the live site'],
  ['hash-structural.mjs', ['--check'], 'hash-structural: every page date against the manifest'],
  // Batch three of the triage: the layout suites that measure a rendered page and pass.
  ['layout.mjs', []],
  ['ff-layout.mjs', []],
  ['pw-layout.mjs', []],
  // The result rows at 390, measured on the drawn text rather than on the boxes: a cell whose text is wider than
  // its column draws over its neighbour while every box stays inside the row, which is how "MATCH, BEFORE SURCHARGE"
  // ran through the figure it judges. Every verdict the render can produce is measured, in three states.
  ['rows-390.mjs', [], 'rows-390: no cell draws over its neighbour, for every verdict the row can carry'],
  ['conflict-markers.mjs', [], 'conflict-markers: no file carries conflict markers'],
  ['store.mjs', [], 'store: the tab keeps the figures and the clear control removes them'],
  ['css-audit.mjs', [], 'css-audit: every rule in every stylesheet proved in effect or named'],
  // The audit's own blind spot, planted: a rule that changes only a bottom margin, and a class that changes nothing.
  // The first must read as an effect and the second as lost, or the audit is judging rules on a property list it
  // cannot see the effect of - which is how three pages nearly lost a live style.
  ['css-audit.mjs', ['--plant-props'], 'css-audit planted properties'],
  // The rent receipt and HRA claim: the page on disk is what the generator produces, the page behaves as a reader
  // drives it, and the engine agrees with an implementation written a different way on 5,008 cases.
  ['build-rh.mjs', ['--check'], 'build-rh --check (rent receipt and HRA claim)'],
  ['rh-page.mjs', []],
  ['rh-crosscheck.mjs', []],
  // The gratuity line: the page is what the generator produces, it behaves as a reader drives it, the engine agrees
  // with an independent implementation on 5,006 cases, and the two readings of the final year are checked against
  // each other rather than one being chosen silently.
  ['build-gr.mjs', ['--check'], 'build-gr --check (gratuity)'],
  ['gr-page.mjs', []],
  ['gr-prorata.mjs', []],
  ['gr-crosscheck.mjs', []],
  // The notice period recovery: the page is what the generator produces, it behaves as a reader drives it, and the
  // engine agrees with an independent implementation on 5,007 cases. The direction is asserted as a word on both sides
  // of zero, because a negative recovery is the defect this tool exists to avoid.
  ['build-np.mjs', ['--check'], 'build-np --check (notice period recovery)'],
  ['build-epf.mjs', ['--check'], 'build-epf --check (EPF passbook interest check)'],
  ['np-page.mjs', []],
  ['np-crosscheck.mjs', []],
  // Leave encashment: the last of the four settlement engines, and the one the aggregator will call rather than
  // reimplement.
  ['build-le.mjs', ['--check'], 'build-le --check (leave encashment)'],
  ['le-page.mjs', []],
  ['le-crosscheck.mjs', []],
  // The aggregator: one form, three engines, and the property that its figures equal each page's figures for the same
  // inputs. A build check, a page check, and the equality assertion inside it.
  ['build-agg.mjs', ['--check'], 'build-agg --check (settlement lines)'],
  ['agg-page.mjs', []],
  // Leave without pay: the payslip side of the row, where the page must stop before tax rather than guess at it.
  ['build-lop.mjs', ['--check'], 'build-lop --check (leave without pay)'],
  ['lop-page.mjs', []],
  ['lop-crosscheck.mjs', []],
  // Notice pay owed: the mirror of notice recovery, and the direction asserted as a word on both sides of zero.
  ['build-npo.mjs', ['--check'], 'build-npo --check (notice pay)'],
  ['npo-page.mjs', []],
  ['npo-crosscheck.mjs', []],
  // Part-month pay: the page, and the harness built to the rule that a check must be wrong to the reader when it is
  // wrong - every scan prints its population, the mutation proves a line moved, and the money slots are checked
  // separately from the money strings so a value printing as a bare number cannot vanish from the scan.
  ['build-pm.mjs', ['--check'], 'build-pm --check (part-month pay)'],
  ['pm-page.mjs', []],
  ['pm-crosscheck.mjs', []],
  // Leave balance reconciliation: the page that refuses to accuse a figure, and its harness built to the rule.
  ['build-lb.mjs', ['--check'], 'build-lb --check (leave balance)'],
  ['lb-page.mjs', []],
  ['lb-crosscheck.mjs', []],
  // Deductions against gross: the page, and a money check that compares rendered figures with the formatter's own output
  // for the engine's values rather than with a regex of its own.
  ['build-dg.mjs', ['--check'], 'build-dg --check (deductions against gross)'],
  ['dg-page.mjs', []],
  ['dg-crosscheck.mjs', []],
  // Earnings against gross: the other end of the payslip's arithmetic, same discipline and same filter.
  ['build-eg.mjs', ['--check'], 'build-eg --check (earnings against gross)'],
  ['eg-page.mjs', []],
  ['eg-crosscheck.mjs', []],
  // A COUNT OF PAGE ERRORS ON EVERY PAGE, because deposit-maturity-check.html threw on the last line of every render
  // for weeks while every visible thing still happened - an error after the observable is complete, which no assertion
  // on the output and no visual review can see. 0 of 62 pages raise anything; 11 seconds for the fleet.
  ['page-errors.mjs', [], 'page-errors: every page loads without raising'],
  ['dead-helpers.mjs', [], 'dead-helpers: every user-facing control is referred to'],
  ['packet-check.mjs', [], 'packet-check: nothing leaves this clone that should not'],
  ['list-premise.mjs', [], 'list-premise: every entry in a decision list still has a true premise'],
  ['lq-page.mjs', [], 'the loan payoff quote page'],
  ['rd-page.mjs', [], 'the recurring deposit page'],
  ['hh-page.mjs', [], 'the household split page: cases that split, refusals that must not'],
  ['copy-real.mjs', [], 'the copy button hands over the letter it says it copies, read back from a real clipboard'],
  ['review-2026-12-16.mjs', ['--gate'], 'the held pages prose column and overflow, with the plant that proves the limits fire'],
  ['worked-scope.mjs', [], 'worked-scope: the worked-example scoping fails open'],
];
// A slice, for a runner that does not fit one shell window: --from N --count M over the same ordered list.
// The floor becomes the size of the slice, so a slice where nothing executed still fails. Slices are
// reported as slices; the number for the whole fleet is the sum of the slices, never one process.
const from = Math.max(1, Number(process.argv.includes('--from') ? process.argv[process.argv.indexOf('--from') + 1] : 1) || 1);
const count = process.argv.includes('--count') ? Number(process.argv[process.argv.indexOf('--count') + 1]) : SUITES.length;
// A suite that reads the deployed site cannot pass before a push, so a gate built on the full run would refuse
// every push that changes a served byte - a gate that can never open is one the operator learns to route around.
// --pre-push runs everything that can be established from the build and the repository, and names what it left out
// rather than quietly running a smaller list.
const LIVE_DEPENDENT = new Set(['served.mjs']);
const prePush = process.argv.includes('--pre-push');
const pool = prePush ? SUITES.filter(([file]) => !LIVE_DEPENDENT.has(file)) : SUITES;
if (prePush) console.log(`pre-push: ${LIVE_DEPENDENT.size} suite(s) left out because they read the deployed site and cannot pass before a push: ${[...LIVE_DEPENDENT].join(', ')}`);
const SLICE = pool.slice(from - 1, from - 1 + count);
// The size of a full run, written down rather than counted from the list above: a list that has quietly lost a
// suite runs every suite it still has and would otherwise report a clean sweep. Bump this in the same commit
// that adds or removes a suite.
const EXPECTED_SUITES = 164;
if (SUITES.length !== EXPECTED_SUITES) {
  console.error(`run-all: the suite list holds ${SUITES.length} suites, and this runner expects ${EXPECTED_SUITES}. A suite was added or removed without the number being brought with it.`);
  process.exit(1);
}
const full = !prePush && from === 1 && SLICE.length === SUITES.length;
const EXPECTED = Number(process.env.EXPECTED_SUITES || (full ? EXPECTED_SUITES : SLICE.length));
if (SLICE.length !== pool.length) console.log(`slice ${from}..${from + SLICE.length - 1} of ${pool.length} suites`);
if (SLICE.length === 0) { console.log('slice is empty: nothing to run, which is a failure rather than a pass'); process.exit(1); }

// Every script in this directory is either a suite, a helper a suite loads, or explicitly retired. A script
// that is none of those looks runnable and is not run, and nothing in the suite says so: index-nav.mjs rewrote
// the deployed front door into a design the other tests reject, and nav-measure.mjs crashed on every run.
// Both were deleted rather than repaired, and this is the check that stops the next one arriving quietly.
// The headline has to be a claim about every script in tests/, not only the ones that ran. "139 of 139 suites
// passed" is what a reader quotes as the fleet being green, and on 17 December five scripts were red on the same
// tree while sitting outside that count with their reasons already written down in retired.json. The reasons were
// there; the number never said so. This is carried out of the block below and printed under the summary.
let EXCLUSIONS = null;
{
  const retiredPath = join(here, 'retired.json');
  const file = existsSync(retiredPath) ? JSON.parse(readFileSync(retiredPath, 'utf8')) : { retired: [] };
  const retired = file.retired || [];
  // A script named in a decision is accounted for whether or not the decision was to run it: the file records
  // what was decided, and "decided not to run, here is why" is as explicit as "retired".
  const decided = (file.decisions || []).flatMap((d) => d.scripts || []);
  // There is no "pending" state. A suite that exists and is not run is unrun, and filing it under "pending" reads as
  // "somebody is on it" - two suites sat in that column for days, one of them red. The states are run, retired, and
  // UNMEASURED with a date and a reason; UNMEASURED is an honest answer, pending is not an answer at all.
  const unmeasured = (file.unmeasured || []).flatMap((u) => u.scripts || []);
  for (const u of file.unmeasured || []) {
    if (!u.marker || !u.why || !u.since) { console.error('run-all: every unmeasured entry needs a marker, a since date and a why'); process.exit(1); }
  }
  // EVERY ENTRY MUST NAME A FILE THAT EXISTS. An entry naming nothing inflates the unmeasured population and makes the
  // number untrustworthy - check-pt-table.mjs sat on this list with no file behind it, reading as "not yet measured"
  // when nothing could ever measure it. That is a dead control one level up, so it fails here rather than being counted
  // as pending: an entry that resolves to no file is not a gap, it is a mistake.
  {
    const missing = [...new Set([...unmeasured, ...decided])].filter((n) => !existsSync(join(here, n)));
    if (missing.length) {
      console.error(`run-all: ${missing.length} manifest entr(y/ies) in tests/retired.json name no file in tests/: ${missing.join(', ')} - an entry that resolves to nothing makes the unmeasured count untrustworthy`);
      process.exit(1);
    }
  }
  // A known-red check is accounted for: somebody ran it, wrote down its numbers and the question that is open. It is
  // not run by this suite, and it is not unmeasured, and leaving it unaccounted would make the accounting rule refuse
  // the very list that exists to keep it visible.
  const knownRedScripts = (() => {
    try { return (JSON.parse(readFileSync(join(here, 'known-red.json'), 'utf8')).entries || []).map((e) => e.check); }
    catch { return []; }
  })();
  const pending = [...unmeasured, ...decided, ...knownRedScripts];
  const suiteFiles = new Set(SUITES.map(([file]) => file));
  // AN EXCEPTION IS A DECISION ONLY WHILE ITS PREMISE IS TRUE. Every entry in these lists says, in some words, "no suite
  // runs this" - so an entry naming a script that a suite DOES run has rotted, and the rot is invisible: the entry still
  // reads as a decision and the script runs anyway. Five of twenty-one entries were stale this way, three of them because
  // scripts were promoted to suites and the entry was left behind. So it fails here rather than being counted.
  {
    const stale = [];
    for (const [kind, rows] of [['unmeasured', file.unmeasured || []], ['decisions', file.decisions || []], ['helpers', file.helpers || []]]) {
      for (const row of rows) {
        const now = (row.scripts || []).filter((n) => suiteFiles.has(n));
        if (now.length) stale.push(`${kind}: ${now.join(', ')}`);
      }
    }
    if (stale.length) {
      console.error(`run-all: ${stale.length} retired.json entr(y/ies) name a script a suite now runs, so the entry's premise has gone: ${stale.join(' | ')}`);
      console.error('run-all: an exception whose premise has gone is an omission with a comment attached');
      process.exit(1);
    }
  }
  const suiteSources = [...suiteFiles].filter((f) => f !== 'run-all.mjs').map((f) => [f, readFileSync(join(here, f), 'utf8')]);
  const scripts = readdirSync(here).filter((n) => /\.(mjs|py)$/.test(n) && n !== 'run-all.mjs');
  if (unmeasured.length) console.log(`run-all: ${unmeasured.length} script(s) in tests/ are UNMEASURED - no suite runs them and nobody has decided they should not; each carries a date and a reason in tests/retired.json`);
  const knownRed = (file.decisions || []).filter((d) => /\b(REAL|STALE)\b/.test(d.why || '')).flatMap((d) => d.scripts || []);
  EXCLUSIONS = { decided: new Set([...decided, ...pending]).size, unmeasured: unmeasured.filter((n) => !suiteFiles.has(n)).length, knownRed: [...new Set(knownRed)].filter((n) => !suiteFiles.has(n)) };
  // A reference is a real one: an import, a require, a new URL('./x', import.meta.url), or a subprocess call naming
  // the file as a literal. It is NOT a mention. The old rule accepted any substring of a suite's source, so a script
  // named only in a comment counted as loaded - which is how a red script could hide behind a string - and the fix
  // is the reference itself rather than a tighter pattern around the same idea.
  const helpers = (file.helpers || []).flatMap((h) => h.scripts || []);
  // The marker is a required field, not a convention: an entry that says "decided not to run" without saying what
  // kind of thing it is leaves the next reader to guess whether it was retired, wired, unmeasured or never a test.
  for (const [kind, rows] of [['decision', file.decisions || []], ['helper', file.helpers || []], ['retired', []]]) {
    for (const row of rows) {
      if (typeof row === 'string') continue;
      if (!row.marker || !row.why) { console.error(`run-all: every ${kind} entry in tests/retired.json needs a marker and a why`); process.exit(1); }
    }
  }
  const referenced = (src, n) => {
    const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return [
      new RegExp(`(?:from|import|require)\\s*\\(?\\s*['"]\\.?/?${esc}['"]`),
      new RegExp(`new URL\\(\\s*['"]\\./${esc}['"]`),
      new RegExp(`(?:execFileSync|execSync|spawnSync|spawn|exec)\\s*\\([^)]*['"]\\.?/?${esc}['"]`),
      // A PATH BUILT THROUGH A HELPER STILL NAMES THE FILE. claim-oracle.py and cc-oracle.py were both called by real
      // subprocess calls and counted as used by nothing, because one suite wrote 'tests/claim-oracle.py' and the other
      // resolved it through a helper - so the rule matched literals while the code resolved paths. Any string literal
      // that ends with the script's name counts, which is the name appearing as a name rather than as prose.
      new RegExp(`['"][^'"]*${esc}['"]`),
    ].some((re) => re.test(src));
  };
  const unaccounted = scripts.filter((n) => !suiteFiles.has(n) && !retired.includes(n) && !pending.includes(n) && !helpers.includes(n)
    && !suiteSources.some(([f, src]) => f !== n && referenced(src, n)));
  if (unaccounted.length) {
    console.error(`run-all: ${unaccounted.length} script(s) are neither run by this suite, loaded by a suite, nor listed in tests/retired.json: ${unaccounted.join(', ')}`);
    console.error('run-all: a script that is not run must be visibly retired rather than quietly present');
    process.exit(1);
  }
}

// One judge, used by the run and by the self-test: a suite passes on its exit code alone, never on
// what it printed. A suite that fails while printing nothing is still a failure.
// A suite that prints a failure count and still exits 0 is the vacuous check this lane keeps finding: served.mjs
// said "nothing to read back", hash-structural printed 36 disagreements, phone-first printed "7 of 44 pages
// fail". The exit code is the judge, so a passing suite whose own output counts failures above zero is a failure
// here, whatever it chose to return.
// Only a summary line counts: one that begins with the number ("7 check(s) failed") or reads "7 of 44 pages
// fail". A suite's running commentary can mention a failure and still be a pass - guards.mjs prints "3 case(s)
// failed once population was neutered" precisely because it is proving a mutant was caught - so the matcher is
// anchored rather than searching for the word anywhere.
const CLAIMS_FAILURES = [/^(\d+)\b[^\n]{0,40}\b(fail|fails|failed)\b/i, /\b(\d+) of \d+\b[^\n]{0,30}\b(fail|fails|failed)\b/i];
const claims = (out) => out.split('\n')
  .map((line) => { for (const re of CLAIMS_FAILURES) { const m = line.match(re); if (m) return Number(m[1]); } return null; })
  .filter((n) => Number.isFinite(n) && n > 0);

// The touched set is observed by a preload hook (tests/touch-hook.cjs), which any node child inherits through
// NODE_OPTIONS, so a suite that shells out to a builder still records the files the builder read.
const HOOK = join(here, 'touch-hook.cjs');
function judge(file, args) {
  const abs = file.startsWith('/') ? file : join(here, file);
  const logPath = join(tmpdir(), `suite-touch-${process.pid}-${Math.random().toString(36).slice(2)}.log`);
  const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --require ${HOOK}`.trim(), SUITE_TOUCH_LOG: logPath };
  let result;
  try {
    const out = execFileSync('node', [abs, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env });
    const counted = claims(out);
    result = counted.length
      ? { ok: false, last: `printed a failure count (${counted.join(', ')}) but exited 0: a report that counts failures is a check` }
      : { ok: true, last: out.trim().split('\n').filter(Boolean).pop() || '' };
  } catch (error) {
    const out = String(error.stdout || '') + String(error.stderr || '');
    result = { ok: false, last: out.trim().split('\n').filter(Boolean).slice(-2).join(' / ') };
  }
  const suiteRel = relative(root, abs);
  const touched = touchedFromLog(root, logPath, suiteRel);
  dropLog(logPath);
  const declared = declaredInputs(root, abs);
  result.files = [...new Set([...touched.files, ...declared])].sort();
  result.observed = touched.observed;
  result.declared = declared.length;
  return result;
}

// The positive control for the number that says "all pass". A failure count that can silently read
// zero is the least trustworthy number here, so the judge is run against cases that must fail before
// the run is allowed to report a clean sweep.
if (process.argv.includes('--selftest')) {
  const dir = tmpdir();
  const cases = [
    ['selftest-pass.mjs', 'process.exit(0);', true],
    ['selftest-fail-loud.mjs', 'console.log("boom"); process.exit(1);', false],
    ['selftest-fail-quiet.mjs', 'process.exit(1);', false],
    ['selftest-throws.mjs', 'throw new Error("boom");', false],
  ];
  let wrong = 0;
  for (const [name, source, wantOk] of cases) {
    const path = join(dir, name);
    writeFileSync(path, source);
    if (readFileSync(path, 'utf8') !== source) throw new Error(`runner self-test: ${name} did not land`);
    const got = judge(path, []);
    if (got.ok !== wantOk) { wrong += 1; console.log(`FAIL  ${name}: judged ${got.ok ? 'pass' : 'fail'}, expected ${wantOk ? 'pass' : 'fail'}`); }
  }
  if (wrong) { console.log(`\nrunner self-test: ${wrong} of ${cases.length} cases judged wrongly`); process.exit(1); }
  // The zero denominator, proved rather than assumed: a sweep that ran nothing must refuse, and a sweep
  // that ran one suite must not.
  if (zeroRefusal(0) === null) { console.log('\nrunner self-test: a sweep that ran nothing was allowed to pass'); process.exit(1); }
  if (zeroRefusal(1) !== null) { console.log('\nrunner self-test: a sweep that ran one suite was refused as empty'); process.exit(1); }
  console.log('runner self-test: zero suites refuses, one suite does not');
  console.log(`runner self-test: ${cases.length} cases, a quiet failure and a thrown failure are both counted`);
  process.exit(0);
}

// A zero denominator is not a pass. "0 of 0 suites passed" is what this runner printed while the sweep
// had not run at all, and a summary that treats an empty denominator as success will report green for
// every future failure of the thing that produces the denominator. Extracted so the self-test can prove
// it refuses zero rather than the operator having to imagine it.
function zeroRefusal(ran) {
  return ran === 0
    ? 'run-all: the sweep did not run - no suite was executed, so nothing was measured and nothing passed'
    : null;
}

// PER-SUITE CACHE, KEYED ON THE SUITE'S OWN INPUTS. The state used to be keyed to the whole tree, so rebuilding one
// page invalidated all 146 suites and a green ledger always described an older object: the key was too coarse, not
// the run too slow. Each suite is now keyed on its own file plus the files it touched on its last run, so a rebuild
// costs the suites that read the changed file and a pass can name the inputs it covers. A cache hit counts as ran
// because the suite's inputs are unchanged, and the summary says how many were served from cache so a cached pass
// is never mistaken for a fresh measurement.
const CACHE = process.env.SUITE_CACHE || '/tmp/gate-ledger-suite-cache.json';
let cache = {};
try { if (existsSync(CACHE)) cache = JSON.parse(readFileSync(CACHE, 'utf8')); } catch { cache = {}; }
const relOf = (f) => relative(root, f.startsWith('/') ? f : join(here, f));

let failed = 0;
let ran = 0;
let cached = 0;
let invalidated = 0;
let uncachedByConstruction = 0;
// Provenance per suite, and the record that carries it out of this process. A pass that came from the cache is a
// statement about the tree the suite last ran on, not about this one, and the difference used to live only in a
// printed phrase - which was read past. The record makes it a field so a reader cannot accept a cached result by
// not noticing a word.
let measured = 0;
const rows = [];
const t0 = Date.now();
const invalidatedWhy = [];
for (const [file, args, label] of SLICE) {
  const name = label || (args.length ? `${file} ${args.join(' ')}` : file);
  const entry = cache[name];
  let ok; let last; let prov; let suiteMs = null;
  // A suite that names most of its inputs in its own source has a declared set the size of the tree, so its key
  // invalidates whenever anything changes and the cache costs a hash for no benefit. It is UNCACHED BY CONSTRUCTION:
  // always run, never consulted, and not counted among the suites whose cache can hit. The honest denominator is the
  // suites with a cache that can actually hit, not every suite in the list.
  // UNCACHED BY CONSTRUCTION means the declared set IS the tree, not merely that it is large: index-cards.mjs names
  // all 62 pages, so its key changes whenever any page does and its cache can never hit. At half the inputs the rule
  // excluded 70 of 147 suites and the pass never got faster - the suites it excluded were exactly the ones that could
  // have been cached. The threshold is therefore near-total: nine tenths of the inputs, and at least eight of them.
  const byConstruction = (declared, files) => declared >= 8 && declared >= 0.9 * files;
  const cacheable = (e) => !(e && e.files && byConstruction(e.declared || 0, Object.keys(e.files).length));
  if (entry && entry.ok && entry.files && cacheable(entry)) {
    const fresh = keyFor(root, relOf(file), entry.files);
    if (fresh.key === entry.key) {
      ok = true;
      prov = 'cached';
      cached += 1;
      last = `served from cache, its own inputs unchanged since ${entry.at}`;
    }
  }
  if (ok === undefined) {
    // PER-SUITE DURATION, because slice size has to be derived from what the suites actually take rather than fixed: a
    // slice of ten containing the slow browser suites exceeds a single call, and a fixed size that stalls records nothing.
    const suiteStarted = Date.now();
    const res = judge(file, args);
    suiteMs = Date.now() - suiteStarted;
    ok = res.ok;
    prov = 'measured';
    measured += 1;
    last = res.last;
    const k = keyFor(root, relOf(file), res.files);
    if (entry && entry.ok && entry.key !== k.key) {
      invalidated += 1;
      const why = diffFiles(entry.files || {}, k.files);
      invalidatedWhy.push(`${name}${why.length ? ' (' + why.join(', ') + ' changed)' : ' (the suite reads different files now)'}`);
    }
    cache[name] = { key: k.key, files: k.files, ok, at: new Date().toISOString(), observed: res.observed, declared: res.declared,
      cacheable: !byConstruction(res.declared, Object.keys(k.files).length) };
    try { writeFileSync(CACHE, JSON.stringify(cache, null, 1)); } catch { /* a cache that cannot be written is not a failed suite */ }
  }
  ran += 1;
  if (!ok) failed += 1;
  if (cache[name] && cache[name].cacheable === false) uncachedByConstruction += 1;
  rows.push({ name, ok, provenance: prov, ms: suiteMs });
  console.log(`${ok ? 'pass' : 'FAIL'}  ${prov === 'measured' ? 'MEASURED' : 'CACHED  '}  ${name}${last ? ' — ' + last.slice(0, 160) : ''}`);
}

// THE PROVENANCE RECORD. Written before any exit, because a slice that failed still has to say what it measured.
// `provenance` is the aggregate: measured only when every suite in this slice executed against this tree.
{
  const recordPath = process.env.SUITE_RECORD || '/tmp/run-all-record.json';
  const provenance = cached === 0 ? 'measured' : measured === 0 ? 'cached' : 'mixed';
  try {
    writeFileSync(recordPath, JSON.stringify({
      at: new Date().toISOString(), from, count: SLICE.length, ran, passed: ran - failed, failed,
      measured, cached, durationMs: Date.now() - t0, provenance, suites: rows,
    }, null, 1));
  } catch (e) { console.log(`run-all: could not write the provenance record to ${recordPath}: ${e.message}`); }
}

const refused = zeroRefusal(ran);
if (refused) { console.log(`\n${refused}`); process.exit(1); }
if (ran < EXPECTED) {
  console.log(`\nonly ${ran} of ${EXPECTED} suites ran`);
  process.exit(1);
}
console.log(`\n${ran - failed} of ${ran} suites passed`);
// Printed whenever anything came from cache OR anything was invalidated, because an invalidation with no line is a
// rebuild that silently re-ran a suite and a reader who cannot see which input changed cannot judge the result.
{
  const cacheable = ran - uncachedByConstruction;
  console.log(`suite cache: ${cached} of ${cacheable} cacheable suite(s) served from cache because their own inputs are unchanged`
    + `${uncachedByConstruction ? `; ${uncachedByConstruction} UNCACHED BY CONSTRUCTION (declared inputs dominate, so the cache could not hit)` : ''}`
    + `${invalidated ? `; ${invalidated} re-ran because an input changed: ${invalidatedWhy.join('; ')}` : ''}`);
  if (cacheable > 0 && cached === cacheable) console.log('suite cache: NOTHING was re-measured this run - every cacheable suite came from cache');
}
// KNOWN RED. A check that fails and is not wired in is a defect on its way to being forgotten, and wiring a red check
// into the suite count is a lie in the other direction. So it is printed at the end of every run with its numbers and
// the question that is still open, and never counted among the suites that passed. The entry comes off the list the run
// it goes green, which is why the list lives in the tree where the fix does.
try {
  const knownRed = JSON.parse(readFileSync(join(here, 'known-red.json'), 'utf8')).entries || [];
  for (const e of knownRed) {
    if (!e.check || !e.command || !e.since || !e.numbers || !e.unresolved || !e.expires) {
      console.error('run-all: every known-red entry needs a check, a command, a since date, an expiry date, its numbers and what is unresolved');
      process.exit(1);
    }
    // AN EXPIRY, because a list with no expiry becomes the permanent home for a defect - which is the exact thing this
    // list was built to prevent. The entry must be fixed, or re-justified with a new date and a stated reason, before it
    // expires; a run refuses one that has aged out rather than printing it politely forever.
    if (new Date(e.expires).getTime() < Date.now()) {
      console.error(`run-all: known-red entry ${e.check} expired on ${e.expires} - fix it, or re-justify it with a new expiry and the reason it is still open`);
      process.exit(1);
    }
  }
  if (knownRed.length) {
    console.log(`\nknown red, NOT counted in the total above: ${knownRed.length} check(s)`);
    for (const e of knownRed) console.log(`  ${e.check} (since ${e.since}, must be fixed or re-justified by ${e.expires}) - ${e.numbers}\n    open: ${e.unresolved}\n    run: ${e.command}`);
  }
} catch (error) {
  if (String(error && error.message || '').includes('ENOENT')) { /* no list is not a failure */ }
  else throw error;
}
const hs = saveHashCache();
if (hs.reused || hs.rehashed) console.log(`hash cache: ${hs.reused} file(s) reused from size and mtime, ${hs.rehashed} re-hashed`);
// A stamp for the frame step: frames must be captured after the suites that rebuild pages, and the capture script
// refuses to run when a page is newer than this stamp rather than producing frames that are stale on arrival.
try { writeFileSync('/tmp/gate-ledger-suites.stamp', new Date().toISOString()); } catch { /* a missing stamp only makes the frame step refuse */ }
if (EXCLUSIONS) {
  const { decided, knownRed, unmeasured } = EXCLUSIONS;
  // The count of unrun-but-undecided scripts rides in the state line, because a backlog with a number and no trend is
  // furniture: 42 at one or two per run is twenty to forty runs, and only a number that moves says whether the
  // discipline is working.
  console.log(`outside this count: ${decided} script(s) in tests/ are decided not to run, each with its reason in tests/retired.json; ${unmeasured} UNMEASURED (no suite runs them, nobody has decided)` +
    (knownRed.length ? `; ${knownRed.length} of them carry a REAL or STALE marker and are red or unmeasured on this tree: ${knownRed.join(', ')}` : ''));
}
process.exit(failed === 0 ? 0 : 1);
