# Pre-registration: loan payoff quote check

Written before the first line of page code and committed before the first measurement.
Nothing below is edited after the first measurement except an appended outcome section.

## What the tool is

A reader has been handed a payoff (foreclosure / pre-closure / settlement) figure by a lender.
It arrives as four or five numbers: outstanding principal, interest to the payoff date, charges,
GST, and a total demanded. The page takes those numbers, rebuilds the loan schedule from the
loan's own terms, and marks each quoted line as matching the arithmetic, differing from it by a
stated amount, or not checkable from what the reader typed.

The artefact is a statement the reader can send to the lender: one row per line, quoted figure,
recomputed figure, difference, and the single question each mismatch raises. Print stylesheet,
copy-as-text, and a local .txt download (a Blob, no network).

## The job, and why this one

Four candidate fields were measured on 2026-12-10 by fetching the live top results, not from
recollection. Three of them are already served by an incumbent that does the whole job:

- **Deposit-refund claim letter.** 6 fetched: 5 hand over a letter as PDF and/or WhatsApp text
  (legalrecovery pdf=3 whatsapp=19, wonder.legal pdf=3, toolninja pdf=1 whatsapp=4, pgento
  download=4 pdf=1, fundraksha download=1). The artefact gap is closed.
- **Household split when someone leaves mid-month.** The named job has its own products:
  divvi.tech/tools/settlement-calculator, housr.io/split-rent/roommate-leaving-mid-lease,
  upkeeppapers.com/.../housemate-move-out-settlement-calculator, you-owe-me.com/tools/roommate-bill-split-calculator,
  proratedrentcalculator.us (download=9 pdf=4 share=21). Closed.
- **Salary arrears statement.** galaxyoftools.com/salary-arrear-calculator takes "the pay you
  should have received and the pay you actually got" per period, splits by financial year,
  computes arrears tax relief, and offers a CSV download. toolpoint.in and helloaccounting.in
  both compute month-wise tables. Closed, and closed by a page better than a plain statement
  would be.
- **Loan payoff quote check.** The top 10 for "home loan foreclosure charges calculator verify
  statement" and "loan prepayment quote check interest charged bank statement" are 3 lenders'
  own pages (ltfinance, kotak, tescobank), 2 charge calculators (credivitt pdf=1 share=1,
  pocketly), and 5 explainers (livemint, loanreveal, investopedia, consumerfinance.gov,
  loansplainly). None takes the reader's own quote figures and recomputes them. The job is
  unserved in what was fetched; the caveat that a JS-rendered competitor tool could be invisible
  to a fetch is recorded in P14.

The lane's two shipped pages both check a number a counterparty handed the reader: the employer's
full-and-final, the landlord's deposit. This is the same job against a lender, in a field where
the incumbents only explain the rules.

## Shared engine, and which of the two it is

`emi-prepayment.html` and `emi-calculator.html` already carry the primitives: `emiFor(p,r,n)`
with `r = annual/1200`, and `simulate(balance,r,payment,maxMonths)` on monthly rests. The payoff
page needs a third: a schedule that returns the outstanding balance and the EMI index at a stated
payoff month. It reuses `emiFor` unchanged and does not fork it. A crosscheck harness asserts the
`emiFor` source text on this page and on `emi-prepayment.html` is identical, with a mutated copy
as the positive control, so a later refactor that copies the function into one page and drifts it
fails a test instead of quietly changing two answers.

## The stated rule, because the answer depends on it

Recomputation uses: monthly rests, monthly rate = annual/12, EMI rounded to paise, each month's
interest rounded to paise, balance carried exactly from those two rounded figures. The page names
this rule in its about section. Where a quoted figure disagrees, the page also shows the
unrounded-EMI figure, because a lender may use a different convention and the reader needs to see
which one the quote is consistent with. It never presents a convention as the correct one.

Interest to the payoff date is shown on two bases, monthly rests (outstanding × rate/1200) and
daily at 365 (outstanding × rate/365 × days from the last EMI date), because lenders differ and
the page cannot know which was used. Both are shown with the quoted figure beside them.

## What the page will not do

- No part-payments, rate resets or EMI changes in v1. If the reader says the loan had any of
  them, the affected lines are marked CANNOT CHECK and no verdict is shown on them. A page that
  recomputed through an unknown rate history would be inventing the lender's schedule.
- No claim about whether a charge is lawful, permissible, negotiable or refundable. No section
  numbers, no "you are entitled", no "you must", no regulator escalation path. The output is
  arithmetic and a question.
- No advice on whether to close the loan.

## Predictions

| # | Claim | Predicted value |
| --- | --- | --- |
| P1 | Outstanding balance and accrued interest from the page engine equal an independent Python Fraction oracle implementing the stated rule, 5,000 random loans | 0 mismatches above ₹1 |
| P2 | Sensitivity to the convention: recomputing with an unrounded EMI changes the outstanding by ₹50 or less | in at least 95% of the 5,000 cases, and the maximum change is reported with the figure |
| P3 | The displayed lines sum to the displayed total to the paise, 5,000 cases, and a positive control that perturbs one component by ₹1 makes the check FAIL | 100% sum identity; 100% of 20 constructed cases FAIL on the perturbed copy |
| P4 | Each verdict is reachable, and only the right one fires: 3 exact quotes all MATCH; 3 padded-charge quotes DIFFER by exactly the padding; 3 quotes with a stated part-payment or rate change are CANNOT CHECK with no verdict on those lines | 9 of 9, with the absence of the other verdicts asserted in each set |
| P5 | The tolerance boundary is ₹1.00: a ₹1.00 difference reads MATCH, a ₹1.01 difference reads DIFFERS | both sides of the boundary, measured |
| P6 | The served page contains no entitlement or advice language, from a word list of 12 terms including "entitled", "illegal", "you must", "recover", "section", "§", "RBI", "ombudsman", with a positive control page the scan must flag | 0 hits on the served page, 1 hit minimum on the control |
| P7 | One file: raw under 60 KB, gzip -9 under 26 KB, 1 request, 0 other origins | all four, measured on the served bytes |
| P8 | Layout at 320, 393, 430, 431 and 900 px, both directions: verdict card, a line amount, the copy button and the statement preview render (computed display, non-zero box) and the page does not scroll sideways; plus an eight-digit ₹1,00,00,000 total at 320 px with scrollWidth ≤ clientWidth + 1 | 10 of 10 combinations plus the wide-figure case |
| P9 | Every money cell on the served page uses Indian digit grouping | 0 cells with plain thousands grouping in the constructed cases |
| P10 | The copied statement carries the tool URL, every line label, the quoted figure, the recomputed figure and the verdict, and nothing the reader did not type or derive | 100% of 200 sampled statements |
| P11 | Determinism and date independence: same inputs give the same statement twice, and identical results under TZ=UTC, Asia/Calcutta and America/Los_Angeles | identical |
| P12 | `node tests/build-lq.mjs` reproduces the served page byte for byte | identical, served sha256 reported |
| P13 | Index: card added, card count re-run (29 to 30), reachability re-run, KNOWN_UNLISTED empty; the new page's head carries the favicon link, verified on the served page | all four |
| P14 | Competitor job gap, measured on fetched pages: of the 10 top results across the two payoff/foreclosure queries, 0 recompute the reader's own quote; 3 are lenders' own pages, 2 are charge calculators, 5 are explainers | 0 of 10, with URLs, and the fetch-visibility caveat stated |

## Abandon conditions, decided now

1. If the oracle and the page disagree systematically under the stated rule, the page does not
   ship until the rule is stated in a way both implement identically. Two plausible conventions is
   not a reason to pick one silently: both columns ship.
2. If any constructed case produces a verdict the arithmetic does not support, the page does not
   ship, and the case goes into the harness as a regression.
3. If the CANNOT CHECK path cannot be made to fire on a part-payment or rate-change input, the
   page drops the claim that it detects them, and says in its about section that it assumes a
   clean schedule.
4. If P7 misses on two builds, the page ships and the MISS is recorded with the actual figure.
   The bar does not move (precedent: the full-and-final P8).

## The test set

- 5,000 random loans: principal ₹1,00,000 to ₹2,00,00,000, rate 6% to 15%, term 12 to 360 months,
  payoff at a random EMI index, charges 0 to 3 lines, GST 0% or 18%.
- The oracle is Python, written from the stated rule with `fractions.Fraction` and integer paise,
  not ported from the JavaScript.
- 9 constructed verdict cases (3 MATCH, 3 DIFFERS, 3 CANNOT CHECK), the ₹1.00 / ₹1.01 boundary
  pair, the eight-digit layout case, and the mutated `emiFor` as the fork detector's control.
- The page driven through its own DOM for input, copy and layout, plus the build identity check
  and the index card count and reachability checks.

## Outcome

(To be appended after the served-bytes measurement. Predictions are reported as PASS or MISS with
the actual figure; a miss is not a bar that moves.)
