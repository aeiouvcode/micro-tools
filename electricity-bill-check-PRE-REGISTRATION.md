# Pre-registration: electricity bill check

Written and committed before any code for this page and before the first measurement. Nothing below
is edited after the first measurement except an appended outcome section.

## Why this page

The shortlist is spent: candidate 1 shipped, candidate 2 is built, candidate 3 shipped as a mode. So
this unit is a fresh field pass, run today rather than inherited, and it points at the same gap the
deposit and payoff pages fill: **people can check a number someone else printed, and nobody hands them
the check as a document.**

Five results fetched for "check my electricity bill calculation slab tariff verify bill amount units
fixed charges":

| Result | Text bytes | download | pdf | share | "statement" | "slab" |
| --- | --- | --- | --- | --- | --- | --- |
| thediscombill.com/check-my-bill | 2,568 | 0 | 1 | 0 | 0 | 0 |
| ebbillcalc.com/bill-checker | 2,003 | 0 | 0 | 0 | 0 | 1 |
| bijlihisaab.in | 2,817 | 0 | 0 | 0 | 0 | 3 |
| bijliwise.in | 16,302 | 1 | 0 | 1 | 1 | 17 |
| electricbilltool.com | 5,927 | 0 | 0 | 0 | 0 | 10 |

Four of the five carry no download, no PDF, no share and no statement anywhere in the fetched text.
The exception, bijliwise, carries one of each and is the largest page. Counts are occurrences in the
fetched page text; the caveat that applies is that a JavaScript-rendered calculator is invisible to a
fetch, and none of these returned a page small enough to suggest that, but the count is not proof of
absence and is not reported as one.

The other side of the field, the calculators that predict a bill from units ("split electricity bill
between roommates slab rates"), is crowded: eight results, all computing, none handing over a
statement you can send to a landlord or a board.

## What the page does, and what it refuses to do

The reader types the terms **from their own bill or their state's tariff order** and the amount the
bill printed. The page telescopes the slabs, adds the fixed and other charges, applies the duty the
reader states, and compares its own figure with the printed one: **MATCH**, **DIFFERS by a stated
amount**, or **CANNOT CHECK** with the reason.

It does not know any state's tariff. That is the boundary: a tariff order changes, and a page that
ships yesterday's slab table would be the plausible-but-wrong artefact this lane exists to avoid.
Every number on the page comes from the reader's own typing.

## The edge cases, which are the reason a single-formula calculator gets this wrong

1. **Telescoping slabs.** 250 units at the first rate, the next 250 at the second, and the last rate
   for everything above the last edge. A calculator that multiplies total units by the highest rate
   reached, or by the first rate, is wrong in opposite directions.
2. **Duty base.** Some bills apply duty to energy plus fixed charges, some to energy alone. The page
   takes that as a choice the reader makes from the bill, and states which base it used on the line.
3. **Rounding.** A bill prints whole rupees. A one-rupee difference is rounding, not an error, and the
   page says so in words rather than calling it a mismatch. The tolerance is one constant.
4. **Fixed charges pro-rated for a part month**, which the reader turns on only if their bill does.
5. **Meter multiplier** for a metered supply where the printed units are already multiplied.
6. **Units above the last slab edge**, where the last rate continues.

## The language rule, which is this lane's guardrail

No "overcharged", no "you were cheated", no "wrong bill". A difference is reported as **DIFFERS by X**
with the lines that produce it, plus one sentence saying a difference can come from a convention this
page cannot see (average billing, a duty base, a slab edge the reader typed differently, rounding)
rather than from an error. The reader takes it to the board; the page states arithmetic.

## Predictions

| # | Claim | Predicted value |
| --- | --- | --- |
| P1 | Every line equals an independent Python `Fraction` oracle over 5,000 random bills, including slabs whose edges are hit exactly and bills whose units exceed the last edge | 0 mismatches |
| P2 | The lines add to the page's total exactly, checked by summing the printed lines and comparing to the printed total, never by re-deriving the engine's figure; a one-rupee perturbation of a line must break it | 100%, perturbation fails |
| P3 | Verdict reachability on the rendered page: MATCH, DIFFERS above, DIFFERS below, CANNOT CHECK for a missing rate, and the rounding case that must be called rounding rather than DIFFERS | 5 of 5, with the rounding case showing MATCH within tolerance and the word rounding |
| P4 | The forbidden-term scan: 0 of 27 accusation and legal terms in the visible text and 200 sampled statements, with a control sentence flagged | 0 hits, control flagged |
| P5 | Statement completeness: 200 of 200 statements carry the month, units, every line, the printed total, the page's total, the verdict, the date and the tool URL | 200 of 200 |
| P6 | Indian digit grouping on every money cell | 0 ungrouped |
| P7 | Layout at 320, 393, 430, 431 and 900 px with six slabs and eight other charges: every row and the verdict visible, no sideways scroll | 25 checks |
| P8 | Determinism, and an identical statement hash under three timezones | identical |
| P9 | The generator reproduces the served page byte for byte; the index gains its 34th card; the card count, reachability and nav checks re-run; the page carries exactly one suite footer | all four |
| P10 | The size gate is the transferred bytes with `Content-Encoding: gzip` from the relay, under 28,000. Raw and gzip -9 on disk are reported and gate nothing | transferred under 28,000 |
| P11 | packet-check green, every tracked entry mode 100644, no symlinks, tree listed before the bundle | all four |
| P12 | Field gap, on the fetched results above: 4 of 5 carry no statement artefact, 1 of 5 does, with the fetch caveat stated | 4 of 5 and 1 of 5 |

## Abandon conditions, decided now

1. If fewer than four of the six edge cases can be stated as arithmetic the reader can verify from
   numbers they typed, the page is not built and the finding is reported.
2. If P10 misses, the bar stays and the wire number is recorded.
3. If a fetched incumbent turns out to hand over a check statement once its JavaScript runs, the page
   is not built and the URL is reported.

## The test set

5,000 random bills: 1 to 6 slabs with edges up to 1,000 units, rates from 1.50 to 12.00 per unit,
units from 1 to 3,000 including values exactly on an edge and above the last one, fixed charges,
duty 0 to 20 percent on either base, 0 to 8 other charges, a share with the multiplier on, and a
share with pro-rata days. The oracle is Python `Fraction` written from the stated rules, not ported.
Plus the five verdict cases, the 27-term scan with its control, the layout case, the built-page
identity check, and the served measurement from the relay.

## Outcome

(To be appended after the served measurement. Every prediction reported PASS or MISS with its figure;
a miss does not move a bar.)
