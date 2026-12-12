# Pre-registration: payslip deduction check

Written and committed before any code for this page and before the first measurement. Nothing below
is edited after the first measurement except an appended outcome section.

## Why this page, and why not the one I tested first

I tested GST invoice checking first and **it is not a gap**: galaxyoftools' GST Invoice Validator
(fetched today) validates GSTIN check characters with the mod-36 algorithm, decides CGST+SGST against
IGST from the place of supply, checks rates against the invoice date, checks HSN digits and checks the
totals, and privanetools' tool has a check mode over a pasted invoice register plus a printable tax
invoice. Two incumbents already do the check direction and hand over an artefact, so that candidate is
dropped before any code. Recording it because a measured absence of a gap is the same evidence as a
gap, and cheaper to find now than after a build.

The field pass then went to payslip deductions:

| Query | Results fetched | download | pdf | share | "statement" |
| --- | --- | --- | --- | --- | --- |
| check PF ESI deduction in payslip, verify contribution | etoolsx.com, toolsflow.in, kanakkupillai.com | 0 | 8 (kanakkupillai, forms) | 4 | 0 |
| security deposit interest calculator | leasebinder, moneydeck, dhcd.maryland.gov, leasedecoded | 0 | 0 | 0 | 2 |

For payslip deductions, no fetched result carries a download, and the one PDF count is a forms library.
Both fields are thin on artefacts; payslip deductions win on stakes and on arithmetic that a
single-formula calculator gets wrong.

## What the page does

The reader types the wage figures and the rates **from their own payslip or the notification in
force**, and the page recomputes each deduction and compares it with what the payslip printed:
**MATCH**, **DIFFERS by a stated amount**, or **CANNOT CHECK** with the reason. The output is a
statement listing each line, the expected figure and the difference, to send to payroll.

The suite already has `in-hand-salary-manual.html` (CTC to take-home) and `hra-exemption.html` (exemption arithmetic).
Neither is this page and this page must not drift into either: those compute what a payslip *should* be from a
CTC, and this one starts from the payslip the reader was handed and ends with a statement of the differences.
The check direction, the verdict and the statement are the product; a take-home figure is not.

The page ships no statutory rate table. Rates, ceilings and the EPS diversion cap change by
notification, and a page carrying last year's numbers would be confidently wrong in the one place a
reader cannot check it.

## The edge cases, which are the reason this is not one multiplication

1. **The wage ceiling.** PF applies to basic + DA up to the ceiling the payslip uses; above it, the
   contribution stops rising. A calculator that applies 12% to the whole gross is wrong.
2. **The EPS diversion.** The 8.33% share is capped, and the remainder stays in EPF. The cap binds at
   the ceiling, so the split is not 8.33 / 3.67 of the same figure at every wage.
3. **Rounding.** PF is commonly rounded to the nearest rupee and ESI up to the next rupee. The reader
   picks the rule the payslip uses and the page names which one it applied on the line.
4. **ESI eligibility.** ESI applies only up to the wage ceiling, and the employee share is 0.75% of
   wages. Above the ceiling the deduction is zero, not small.
5. **Basic + DA against gross.** The base for PF is basic + DA, never gross, and the page refuses to
   guess which column is which.
6. **Employer lines shown separately**, because a payslip that adds the employer's share into the
   employee's deduction is a real and common error, and the page says which column each line belongs
   in.

## Predictions

| # | Claim | Predicted value |
| --- | --- | --- |
| P1 | Every line equals an independent Python `Fraction` oracle over 5,000 random payslips, including wages exactly on the ceiling, just above it and far above it | 0 mismatches |
| P2 | The lines add to the page's total exactly, summed from the printed lines and compared with the payslip's printed total read from the input, never re-derived the engine's way; a one-rupee shift in a line breaks it | 100%, perturbation fails |
| P3 | Verdict reachability on the rendered page: MATCH, DIFFERS above, DIFFERS below, ESI zero above the ceiling, the rounding case called rounding, and a missing rate refused with no figure | 6 of 6 |
| P4 | The forbidden-term scan: 0 of 27 accusation and legal terms in the visible text and 200 sampled statements, with a control sentence flagged | 0 hits, control flagged |
| P5 | Statement completeness: 200 of 200 statements carry the month, the wage base, every line with its rate and rule, both totals, the verdict, the date and the tool URL | 200 of 200 |
| P6 | Indian digit grouping on every money cell | 0 ungrouped |
| P7 | Layout at 320, 393, 430, 431 and 900 px with eight deduction lines: **every condition the harness checks passes, zero fail**, at those five widths | zero failing conditions |
| P8 | Determinism, and an identical statement hash under three timezones | identical |
| P9 | The generator reproduces the served page byte for byte once the nav block is set aside, `nav.mjs --check` proves the block, the index gains its 35th card, and the card count, reachability and nav checks re-run | all of them |
| P10 | The size gate is the transferred bytes with `Content-Encoding: gzip` from the origin, under 28,000. Raw and gzip -9 on disk are reported and gate nothing | transferred under 28,000 |
| P11 | packet-check green, every tracked entry mode 100644, no symlinks, tree listed before the bundle | all four |
| P12 | Field gap, on the fetched results above: 0 of the fetched payslip-deduction results hand over a statement artefact, with the PDF count on kanakkupillai stated as a forms library rather than a check output | 0 of 4, stated |

**The layout prediction is an outcome, not a count.** P7 says every condition passes and none fails.
The harness prints how many conditions it ran as a measured fact in its own result, so the count is
recorded by the thing that knows it rather than claimed in advance.

## Abandon conditions, decided now

1. If fewer than four of the six edge cases can be stated as arithmetic the reader can verify from
   numbers they typed, the page is not built and the finding is reported.
2. If P10 misses, the bar stays and the wire number is recorded.
3. If a fetched incumbent turns out to hand over a payslip check statement, the page is not built and
   the URL is reported.

## The test set

5,000 random payslips: basic + DA from ₹5,000 to ₹2,00,000, the ceiling set to 15,000 or 20,000 or
absent, rates from the reader's own figures, rounding nearest or up, ESI below, on and above its
ceiling, 1 to 8 lines, and a share where the payslip printed figure is exactly right, a share inside
the rounding band and a share outside it. The oracle is Python `Fraction`, written from the stated
rules, not ported. Plus the six verdict cases, the 27-term scan with its control, the layout case,
the built-page identity check, and the served measurement from the origin.

## Outcome

(To be appended after the served measurement. Every prediction reported PASS or MISS with its figure;
a miss does not move a bar.)

## Amendment 1, before any code and before any measurement

Two additions from review, both recorded here before the engine exists. They add predictions; they
change none of P1 to P12.

**The statement carries its own basis.** The electricity check refuses to bake a rate table; this page
goes further, because its artefact can put someone in a room with their employer. Every rate, ceiling
and rounding rule the reader typed is printed on the statement itself, and each line prints the base
and rate it was computed from beside its amount. A DIFFERS statement whose working is invisible is an
assertion: the reader cannot check it before sending, and payroll cannot see what it was checked
against.

**MATCH names what it matched against.** A match against rates the reader typed is not correctness. A
reader who typed last year's rate would otherwise get a green result on a wrong payslip and walk away
confident. So the verdict reads as agreement with the entered figures, in those words, and never as
agreement with the law or with what is in force.

| # | Claim | Predicted value |
| --- | --- | --- |
| P13 | Statement basis: 200 of 200 statements carry every rate, ceiling and rounding rule entered, and every computed line prints the base and rate beside its amount | 200 of 200 |
| P14 | Verdict wording: no verdict text claims correctness or legality, scanned for 9 such words against a control sentence that must be flagged, and every MATCH text names the entered figures as what it agreed with | 0 hits, control flagged, every MATCH names them |

## Outcome, measured on the built page and the local harnesses (the served bytes are not measured yet)

| # | Result | Figure |
| --- | --- | --- |
| P1 | PASS | 5,009 payslips through the engine (5,000 seeded random plus nine named boundary cases), 45,081 figures recomputed in exact fractions, 0 mismatches |
| P2 | PASS | the lines add to the printed total and the net pay on that basis; a one-rupee shift in the printed total flips the verdict to DIFFERS naming ₹1.00 on the total line |
| P3 | PASS | 6 of 6 verdict cases reachable on the rendered page |
| P4 | PASS | 0 of 27 terms in the visible text and the statement; the control sentence flagged. Two terms were caught by the scan during the build and reworded rather than removed from the list: a hint that said a calculator "gets it wrong there", and the employer-share sentence's "wrong column" |
| P5 | PASS | the statement carries the month, the employer, the basis, both totals, the verdict, the date and the URL |
| P6 | PASS | every money cell grouped the Indian way, including ₹1,48,148.00 from a seven-figure base |
| P7 | PASS | 45 conditions run, zero fail, at 320, 393, 430, 431 and 900 px with eight deduction lines |
| P8 | PASS | statement hash 06eb4858... identical under UTC, Asia/Calcutta and America/New_York over 200 statements |
| P9 | PASS | build reproduces the served page byte for byte with the nav block set aside, nav.mjs --check green at 35 of 36, index at 35 cards, index-nav and index-cards green, page-paths 14 of 14 |
| P10 | NOT MEASURED YET | local gzip -9 is 26,535 bytes against the electricity page's 25,035, which wired at 24,052; the gate is the served transferred bytes and it is not measured until the page is live |
| P11 | PASS | packet-check green at 122 tracked files, every mode 100644, no symlinks, tree listed before the bundle |
| P12 | PASS | 0 of the 4 fetched payslip-deduction results hand over a statement artefact; kanakkupillai's 8 PDFs are a forms library |
| P13 | PASS | every computed line prints its base and rate beside its amount, and the statement prints every entered rate, ceiling and rounding rule |
| P14 | PASS | no verdict text claims correctness or legality; every MATCH names the entered figures as what it agreed with and says it is not a statement that they are in force |

## Second build, 12 December 2026: the net-pay check and the EPS worked example

Predictions, written before the code and not edited after the first measurement. The comparison with
salarytruth.in said the work that would make this page clearly better is narrow: the net-pay check and a
worked example of the EPS diversion. This is what each is predicted to do.

| # | Prediction |
| --- | --- |
| P15 | With the gross left empty and the printed net pay and total deducted entered, the page names the gross those two figures imply, and says that net pay was not checked and what would check it. Before this build, a typed net pay with no gross produced no row, no sentence and no mention: it was dropped in silence. Measured as: of the five printed figures, the number that produce neither a row nor a sentence is 0. |
| P16 | The payslip's own arithmetic is checked on its own figures: printed net pay plus printed total deducted against the gross. With gross 40,000, total 2,025 and net 37,000 the verdict is DIFFERS and carries a sentence saying the three figures do not agree and by how much; with net 37,975 the same figures agree and the verdict carries the agreeing sentence. Both directions are asserted, because a single case cannot catch a hardcoded direction word. |
| P17 | The message cannot say every figure agrees while a typed figure was not checked. With the net pay unchecked, the match message names it as unchecked. Before this build, that case produced the sentence "every figure agrees", which is false: measured as 1 of 1 before, 0 of 1 after. |
| P18 | The worked example carries no hand-typed figure. All five of its numbers are computed by the engine from rates.json, and a test recomputes them and fails on any difference; each rate carries its source title and date beside the figure it drives. Predicted value reaching the EPF account on the example's figures: 3,917.00 on wages of 40,000 with the 25,000 ceiling. |
| P19 | Both pages name each other by the question the other answers, the href resolves to a file that exists, and the sentence is visible at 390 px measured in a browser rather than read from the DOM. Predicted to pass both directions on the first run. |
| P20 | The aggregate run goes from 48 suites to 54: the payslip page's own rendered-page suite, its crosscheck and its statement hash have been outside the count, so a run reporting 48 green did not cover this page's rendering. Predicted: all three pass as they stand; if one fails, it has been failing inside a count that did not include it. |
| P21 | The page grows and stays inside the working budget: local gzip -9 under 27,500 bytes against 26,535 before this build, with brotli reported beside it because brotli is what a reader downloads. Served bytes are not measurable while the Pages hold is in force, and are recorded as not measured rather than as passed. |

## Outcome, second build, 12 December 2026

| # | Result | Figure |
| --- | --- | --- |
| P15 | **MISS, in the worse direction** | The prediction was that a typed net pay with no gross produced no row and no sentence. It threw: `printedValue - computed` in the compare loop, with `computed` null. Measured on the page as served: a page error, the previous verdict left standing, and the badge reading MATCH over a figure that was never checked. The defect is live, not staged. Now: the figure is a row saying it was not checked, the verdict names it, the statement and the message name it, and the badge reads MATCH, WITH A FIGURE NOT CHECKED. |
| P16 | PASS | Both directions on the engine and on the page: net pay plus total deducted 1,200.00 below the gross, and 300.00 above it, and the agreeing case. Each direction has its mirror, so a hardcoded word cannot pass. |
| P17 | **MISS, harmless** | The false "every figure agrees" sentence could not occur in that state, because the crash came first and the message was never built. After the fix it is asserted directly: the match message says every figure it could check agrees and names the unchecked one. |
| P18 | PASS | All ten amounts in the worked example are computed by the engine from rates.json, none typed: 25,000.00 wages, 3,000.00 your share, 3,000.00 employer, 2,082.50 exactly to the pension fund, 2,083.00 rounded, 917.00 into the provident fund from the employer, 3,917.00 reaching the account, 4,800.00 for the payslip that applies the rate to the wages paid, 6,000.00 the two columns, 40,000.00 the premise. Each of the four rates carries its source title and a link. The suite fails on any amount the engine does not produce, which is what catches a hand-edited number. |
| P19 | PASS | Both directions, measured in a browser at 390 px: the paragraph is in the flow with a real box, the link text names the other page, the sentence names the question it answers, and the link has a tappable box. |
| P20 | **MISS** | Three suites were predicted to pass as they stood. `ps-page.mjs` fails at HEAD, twice: a stale `#copy` reference to a button the page deliberately does not have, and the word scan hitting "error" in a sentence that predates this build. Both are the class this lane keeps meeting - a check whose population is wider or narrower than the thing it means. The layout conditions it guards had therefore not run inside any count that reported green. Fixed: the page's tap-to-select box is measured instead, the absence of a copy button is asserted as the contract, and the copy is reworded rather than the scan loosened, because a negation-aware scan is how a real accusation gets through. The aggregate is 54 suites, all passing in three slices of 18. |
| P21 | **MISS** | gzip -9 is 30,660 B against a predicted 27,500, and the baseline in the prediction (26,535) was itself wrong: the page measured 28,133 B gzip -9 at HEAD. Brotli-11 is 27,553 B against 25,421 B, so the build costs a reader 2,132 B on the wire. Raw 78,979 B against 69,167 B. The miss stands; the arithmetic is here rather than a widened budget. Served bytes are not measurable while the pages hold is in force. |

One finding recorded as a class: a verdict badge is part of the claim. The badge said MATCH while a typed figure had not been checked, which is the same defect as a stale verdict - the headline said more than the arithmetic did. The badge now has its own word for it, and the amber styling is not the only signal because the words carry it.

## Correction to what I reported, 13 December 2026

The sentence the shipped page carries is: "the only gross these figures give is the net pay plus the
deductions again, **which restates the figure rather than checking it**". In the message that reported the
build I quoted it as "restates the figure instead of checking it". The page was right and the quotation was
wrong. Checked against the served bytes: the live page contains "rather than checking it" and contains
"instead of checking" zero times. Recorded here because a quotation in a message is read once and a record
is read later, and a record that misquotes its own artefact is worse than no record.

## Known gap, recorded while it is fresh

This page and the electricity bill check both went live on 10 December 2026 without a real-touch run on
a phone. What was measured is the served bytes and the layout conditions at five widths in a headless
browser; what was not measured is a real device and a real thumb. The bar asks for a phone run before
go-live, and it was not met for either page. That is a gap in the process, not a claim about the pages,
and it is written here rather than left to be noticed.

## Outcome, P10 on the served bytes

| # | Result | Figure |
| --- | --- | --- |
| P10 | PASS | served sha256 f416a505de358632fc4b55e1c9828dde31bd7ef7f65f50b037eb1e63d78e3fef, the local file's own hash, at 59,516 bytes raw; transferred 25,467 bytes with Content-Encoding gzip, 1,068 under the local gzip -9 figure of 26,535 |

Measured at 05:51 on 11 December 2026 from the origin, after the push went d2fc0d7 to 6c6b40c. The sha
was checked before anything was measured and matched on the first fetch, so this is the pushed build and
not a lagged neighbour. Three compressed fetches and one plain one: 25,467 bytes each time with gzip,
59,516 without, and the headers carry content-encoding: gzip and vary: Accept-Encoding with
content-length 25,467.

The prediction was "about 25,600" from the local gzip -9 figure. The served number came in 1,068 bytes
under the local figure, the same relationship the other pages show, and it is the transferred figure that
gates, not the local one.

The neighbours moved as predicted: electricity-bill-check.html is served at e77897f1 at 50,772 bytes, the
footer digit and nothing else, and index.html at 1b1a7471 at 14,475 bytes carrying both the payslip card
and the relay's hit-target change, saying "Search 35 tools".
