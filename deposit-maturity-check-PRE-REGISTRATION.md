# Pre-registration: deposit maturity check

Written before the first line of page code and committed before the first measurement.
Nothing below is edited after the first measurement except an appended outcome section.

## What the tool is

A reader's fixed deposit matured and the bank credited a figure. The page takes the terms on the
receipt, rebuilds the maturity value, deducts tax at source the way the receipt says, and marks
each line against the amount actually credited: MATCH within one rupee, DIFFERS by a stated
amount, or CANNOT CHECK where the terms cannot produce a figure.

The artefact is a statement the reader can send to the branch: the terms, the figure the
arithmetic gives, the figure credited, the difference, and the question each mismatch raises.
Print stylesheet, copy-as-text, and the same tolerance rule as the payoff page.

## The field, measured before any code

Three queries fetched on 2026-12-10, counts in `/downloads/research/next-candidates-2026-12-10b.md`:

- "FD maturity amount check bank credited less interest calculator": the four top results
  (icici.bank.in, paisabazaar.com, aepwf.in, zerodha.com) all compute what a deposit should pay.
  None takes the amount actually credited. Zero download, PDF, print or share across the four.
- "fixed deposit interest credited less than calculator bank statement mismatch": the results are
  a bank help page, a forum thread on an IndusInd FD payout discrepancy (technofino.in), a
  CA-club discussion of accrued-interest differences, and Reddit threads on TDS before crediting
  and on inconsistent interest calculations. Complaints and explanations, no tool.
- "recurring deposit maturity amount mismatch bank credited less": a practical guide, two
  consumer-court records, a complaint-board page, a bank FAQ and a guide comparing projected with
  actual maturity. No tool that takes the credited figure.

So the question recurs where a link can be posted (forum and Reddit threads), and the tool that
answers it does not exist in what was fetched. The caveat that a JS-rendered tool can be invisible
to a fetch is recorded in P13.

## Scope, and what the page will refuse

- **Cumulative fixed deposit only, in v1.** Quarterly compounding at the receipt rate, interest
  rounded to the paise each quarter, tax at source on the interest for the year, and the maturity
  value compared with what was credited.
- **Recurring deposits are out of v1** and the page says so. Every instalment accrues for a
  different period and banks disagree about the fractional-quarter convention; a page that picked
  one and called the bank wrong would be inventing an answer. RD comes back only when the
  convention can be stated in one sentence the reader can check against their passbook.
- **CANNOT CHECK, with no verdict, when:** the deposit was closed before maturity (the premature
  rate is not on the receipt), the rate changed during the term, the deposit was used as security
  for a loan, or the reader says the bank's TDS differed from the rate typed.
- **No claim** that a shortfall is owed, recoverable, or a breach of anything. No section numbers,
  no regulator path, no "you are entitled". Arithmetic and a question.
- **Tax at source is never assumed.** The reader gives the rate (0, 10, 20, or the figure their
  Form 26AS shows). If they do not give one, the page refuses: every line reads CANNOT CHECK with
  no figure and no verdict, because a wrong TDS assumption would put a DIFFERS on a credit that is
  correct. That is the failure mode this page must not have. The page does not model the reader's
  tax position, their PAN status, or their total interest for the year.

## Shared engine

- `settlement.mjs` money helpers (`roundFraction`, `formatMoney`, `toPaise`-style parsing) lifted
  verbatim, the same bytes the other three pages carry.
- `dates.mjs`: `dayNumber` and `monthLabel` move out of `payoff.mjs` into one module that both
  pages lift, because two pages now need the same date arithmetic. The build asserts the lifted
  text is identical in both generated pages, and the harness holds a mutated copy that the check
  must reject. Same pattern as `emi.mjs`, applied because the parent asked for it wherever two
  pages share arithmetic.

## The stated rule, because the answer depends on it

Quarterly compounding: balance after each quarter is `round(balance x (1 + rate/400))` to the
paise, for the number of completed quarters in the term. Tax at source: the rate the reader picks
(0, 10, 20 per cent, or a figure they type) applied to the total interest, rounded to the paise.
Where a credited figure disagrees, the page also shows the maturity value computed with rounding
only at the end, because a bank may do that and the reader needs to see which convention their
credit is consistent with. Neither is presented as the correct one.

## Predictions

| # | Claim | Predicted value |
| --- | --- | --- |
| P1 | Maturity value and tax at source equal an independent Python Fraction oracle implementing the stated rule, 5,000 random deposits | 0 mismatches above ₹1 |
| P2 | Sensitivity to the rounding convention: rounding only at maturity moves the figure by ₹50 or less | at least 95% of the 5,000, with the maximum reported as a figure |
| P3 | The statement's own identity (principal + interest − tax = credited) holds in 5,000 cases, and a positive control that perturbs one component by ₹1.01 makes the check FAIL | 100% identity; 20 of 20 control cases FAIL. The control is at ₹1.01, not ₹1.00, because ₹1.00 is inside the page's stated tolerance: the payoff page's P3 miss, corrected in the prediction rather than in the page |
| P4 | Verdict reachability with the other verdicts' absence asserted: 3 exact credits all MATCH, 3 short credits DIFFER by exactly the shortfall, 5 refused cases (premature closure, rate change, loan-backed, no tax rate given, tax rate typed as the reader's own figure with no interest line) are CANNOT CHECK with no number and no verdict on those lines | 11 of 11 |
| P4b | The refusal count is a prediction, not a caveat: across the 5,000 random deposits, exactly the cases that carry a refusal flag refuse, and no unflagged case does | 100% of flagged cases refuse, 0 unflagged cases refuse |
| P5 | The tolerance boundary is ₹1.00: a ₹1.00 difference reads MATCH, ₹1.01 reads DIFFERS | both sides, measured on the rendered page |
| P6 | The served page's visible text carries none of 12 advice terms ("entitled", "illegal", "you must", "recover", "section", "§", "RBI", "ombudsman", "unlawful", "guarantee", "sue", "complaint"), and a control text is flagged | 0 hits; control flagged on at least 3 terms |
| P7 | One file: raw under 60 KB, gzip -9 under 26 KB, 1 request, 0 other origins | all four, on the served bytes |
| P8 | Layout at 320, 393, 430, 431 and 900 px: the verdict card, a line amount, the copy button and the statement render (computed display, non-zero box) and the page does not scroll sideways; plus an eight-digit figure at 320 px with no clipped amount | 10 of 10 plus the wide-figure checks |
| P9 | Every rendered money cell uses Indian digit grouping | 0 plain-thousands cells in the constructed cases |
| P10 | The copied statement carries the tool URL, every line label, the credited figure, the rechecked figure and the verdict, and nothing the reader did not type or derive | 100% of 200 sampled |
| P11 | Determinism, and identical results under TZ=UTC, Asia/Calcutta and America/Los_Angeles | identical |
| P12 | Generator reproduces the page byte for byte; card added; card count re-run (30 to 31); reachability re-run; favicon link in the new head verified on the served page | all five |
| P13 | Competitor gap, measured on fetched pages: of the 12 top results across the three queries, 0 take the reader's credited amount and recompute it | 0 of 12, with URLs, and the fetch-visibility caveat stated |

## Every guard, and the perturbation that makes it fire

A control whose perturbation sits inside the page's own tolerance cannot distinguish anything; that
was the payoff page's P3 miss. Each guard here states its firing value up front:

- **Tolerance guard** (one rupee is a rounding difference): fires at ₹1.01, does not fire at ₹1.00.
  Both sides asserted, in the harness and on the rendered page.
- **Identity guard** (principal + interest − tax = credited): fires on a ₹1.01 perturbation of any
  single component; 20 constructed cases, all must FAIL the check.
- **Refusal guard** (a flagged deposit must show no number): fires when the flag is set and must not
  fire when it is clear, so a page that refuses everything fails as loudly as one that refuses
  nothing.
- **Fork guard** (the shared date helpers): fires on a mutated copy of `dates.mjs` with one constant
  changed, which the text-identity check must reject.
- **Advice-term scan**: fires on a control sentence containing three of the terms, and must find
  none in the served page.

## Abandon conditions, decided now

1. If the per-quarter rounding rule and end-only rounding diverge by more than ₹1 in more than 5%
   of cases, the page ships both columns rather than picking one and calling the other wrong.
2. If a refused case (premature, rate change, loan-backed) cannot be made to show CANNOT CHECK with
   no verdict on the affected lines, the page does not ship.
3. If the RD convention cannot be stated in one checkable sentence, RD stays out and the page says
   so; it does not become a hidden assumption.
4. If P7 misses twice, the page ships and the MISS is recorded with the actual figure. The bar does
   not move.

## The test set

- 5,000 random deposits: principal ₹10,000 to ₹2,00,00,000, rate 3% to 9.5%, term 3 to 120 months
  in whole quarters, tax rate in {0, 10, 20}, credited figure equal to, above, or below the
  computed maturity by up to ₹5,000.
- The oracle is Python, written from the stated rule with `fractions.Fraction` and integer paise,
  not ported from the JavaScript.
- The 9 constructed verdict cases, the ₹1.00/₹1.01 boundary pair, the eight-digit layout case, the
  mutated `dates.mjs` copy as the fork control, the advice-term scan with its control, the layout
  matrix, and the build identity check.
- The page driven through its own DOM for input, copy and layout.

## Outcome

(To be appended after the served-bytes measurement. Predictions are reported as PASS or MISS with
the actual figure; a miss is not a bar that moves.)

## Outcome

Appended after the measurements. Nothing above this line was edited. Every figure below was
measured on the committed page `deposit-maturity-check.html` or on the engine it carries, by the
harnesses named beside it. Two predictions are partly measured and say so.

| # | Result | The figure |
| --- | --- | --- |
| P1 | PASS | 0 paise difference from the Python Fraction oracle on all four outputs (maturity value, interest, tax, and the value with rounding only at maturity) across 5,000 random deposits. Not "within ₹1": zero. `tests/dm-crosscheck.mjs` |
| P2 | PASS | The two rounding conventions differ by at most 8 paise, and 100.00% of the 5,000 cases stay within ₹50. Predicted at least 95%; the magnitude came in far below the bar |
| P3 | PASS | The identity holds in 5,000 of 5,000 cases. The control fires at a ₹1.01 perturbation and does not fire at ₹1.00, both asserted |
| P4 | PASS | 11 of 11 on the rendered page: 3 exact credits MATCH, 3 short credits read DIFFERS with the exact shortfall, and the 5 constructed refusals show CANNOT CHECK on every line with no rupee figure on any line. `tests/dm-page.mjs` |
| P4b | PASS | 715 of 715 flagged cases refuse; 0 of 4,285 unflagged cases refuse, and no unflagged case leaves a line blank |
| P5 | PASS | ₹1.00 reads MATCH and ₹1.01 reads DIFFERS ₹1.01, both measured on the rendered page, not in the engine |
| P6 | PASS | 0 of the 12 advice terms in the page's visible text. The control sentence is flagged on 5 of them, so the scan can fire |
| P7 | PARTLY MEASURED | Raw 54,062 bytes (bar 60,000) and gzip -9 25,521 bytes (bar 26,000), measured on the committed file. The request count and the other-origin count are claims about the served site and are not measurable until the relay applies this tree; the file carries no external reference except the schema.org context string in its JSON-LD, which is data, not a request |
| P8 | PASS | 25 render-and-scroll checks at 320, 393, 430, 431 and 900 px (the verdict card, a line amount, the copy button and the statement each rendered with a non-zero box, and no sideways scroll at any width), plus 3 checks at 320 px with a nine-figure amount, which is not clipped |
| P9 | PASS | 0 plain-thousands cells. Every rendered money cell uses Indian grouping |
| P10 | PASS | 200 of 200 sampled statements carry the tool URL, all four line labels, the credited figure, the rechecked figure and a verdict, and none carries an advice term. The clipboard read-back on the page matched the statement byte for byte |
| P11 | PASS | Identical output under TZ=UTC, TZ=Asia/Calcutta and TZ=America/Los_Angeles, and identical on the page after a reload |
| P12 | PASS locally, served part pending | The generator reproduces the page byte for byte; the card is on the front door; the card count re-ran from 30 to 31 and `tests/index-cards.mjs` passes 31 of 31 with reachability; the new head carries the favicon link. The served-page check waits on the relay |
| P13 | PASS | 0 of the 12 fetched results take the reader's credited amount and recompute it, across the three queries listed above, with their URLs in `/downloads/research/next-candidates-2026-12-10b.md`. The caveat stands: a tool rendered by JavaScript can be invisible to a fetch, so this is a measured absence in what was fetched, not a claim that no such tool exists anywhere |

### The one deviation from the plan above

The shared-engine section said `dayNumber` and `monthLabel` would move out of `payoff.mjs` into a
new `dates.mjs`. They did not move: they stayed in `payoff.mjs`, which is already the module both
pages' builds lift from, because moving them would have changed the bytes of
`loan-payoff-quote-check.html`, whose size figures are already published. The guard is built as
specified and is stronger for it: `tests/build-dm.mjs` refuses to write a page unless the lifted
date text is byte-identical in both generated pages, and `tests/dm-crosscheck.mjs` feeds a mutated
copy of `payoff.mjs` through the same check and requires it to be rejected. Both run green.

### What the page says about rounding, and why

The P2 measurement is a finding, not only a test result: on these terms the two conventions differ
by paise, not rupees. So the page says so in its own words, in the section under the result:
a bank that rounds only at maturity is not a shortfall, and the page will not describe it as one.
The figure quoted there is the measured 8 paise, and it is stated as what was measured on 5,000
deposits rather than as a general rule.

### Still to be measured on the served bytes

P7's request and origin counts, and the served-page half of P12. Both need the relay to apply this
tree to `micro-tools` first. The page's own figures above are about the file, and are labelled as
such.

### Correction, in the same session and before this tree was published

The P7 figures first written above (raw 54,062, gzip -9 25,521) were measured on a build that had a
defect the harnesses did not catch and the screenshots did. In the refusal state the summary line
under the lines still carried a rupee figure left over from the previous computed state, so the
page said "no figure is offered on any line" and then printed two of them. Fixed by clearing every
output line at the start of each render, and `tests/dm-page.mjs` now refuses to pass unless the
figures a computed state left behind are gone after a flag is ticked: that check is
"refusing after a computed state leaves no rupee figure in the card", and it fails on the old page.

The shipped page measures raw 54,396 bytes and gzip -9 25,616 bytes. Both bars still hold, and the
gzip bar now has 384 bytes of headroom rather than 479. The earlier figures are left above rather
than replaced, so the record shows what was measured and what changed.
