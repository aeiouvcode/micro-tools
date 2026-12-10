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

## Amendment 1, after the build and before the served measurement

**The verdict sentence was ambiguous and is rewritten.** It read "The lines come to ₹2,365.50 below the
amount the bill printed, ₹2,391.00", which can be parsed as the lines coming to a figure that is
₹2,365.50 below the printed amount. Two readings, two different numbers, in the one sentence a reader
acts on. All three verdict sentences now name the figure before comparing it: "The lines come to
₹2,365.50, which is ₹25.50 below the ₹2,391.00 the bill printed." The rounding sentence had the same
defect and was fixed with them. No predicted value moved; the statement hash moved because the
sentence moved.

**A negative other charge is now accepted**, because bills carry credits and adjustments.
`parseSignedMoney` exists for that field only: a negative rate, a negative fixed charge and negative
units are still refused.

## Outcome, measured on the served bytes

Live at https://aeiouvcode.github.io/micro-tools/electricity-bill-check.html. **Served sha256
`3028fb5118d61db4fa0ce5edd6516ff0120af29719c81543cf7031ca92d9fd69`, 50,772 bytes**, identical to the
local build at HEAD f9eb210. The engine serves at /micro-tools/ebill.mjs, sha256
`82678896fcf17454ab7f08f266f6f8da4c7c69d7ae86dea35b46bcf46d7cb219`, identical. The front door serves
sha256 `33ba0648a656ce4160ad68a83ef8e76a899dc328caede1d122d9d3ceb98ff39c`, identical, with its 34th
card and a search box reading "Search 34 tools". Every harness below was re-run after copying the
served bytes over the local files, hashes matching first.

The origin served an earlier build for five poll rounds before this one. This measurement is of
3028fb51, the build carrying the rewritten verdict sentence; the earlier 50,690-byte page is not what
any of these numbers describe.

| # | Predicted | Measured | Result |
| --- | --- | --- | --- |
| P1 | 0 mismatches over 5,000 bills | 0 mismatches over 13,743 slab-line comparisons | PASS |
| P2 | lines add to the total, perturbation breaks it | 0 of 5,000 bills; the control asserted on both sides of the boundary, one rupee inside the rounding band and two rupees a difference | PASS |
| P3 | 5 of 5 verdict cases | 5 of 5: MATCH, DIFFERS each direction, rounding called rounding, a missing rate refused with no figure | PASS |
| P4 | 0 of 27 terms, control flagged | 0 in 200 statements and the page text; the control flagged on five | PASS |
| P5 | 200 of 200 statements complete | 200 of 200 | PASS |
| P6 | 0 ungrouped money cells | 0 of 1,978 | PASS |
| P7 | 25 checks at five widths | 30 conditions run (five widths, six conditions each), all 30 passing | **MISS on the count**: 30 against 25 predicted. The substance passed; the number was written rather than derived. |
| P8 | identical hash under three timezones | identical, `45a618f9…` | PASS |
| P9 | generator reproduces the page, 34th card, counts re-run, one footer | build output equals the page once the nav block is set aside and `nav.mjs --check` proves that block; 34 cards, page-paths 14 of 14, nav 34 of 35 with index the exception by design; one suite footer with its own Next line | PASS |
| P10 | transferred under 28,000 gzip | **24,052 transferred** with `Content-Encoding: gzip`, 24,776 counting the 724-byte header block | PASS, by 3,948 on the body |
| P11 | packet-check green, all 100644, no symlinks | 105 tracked files, every entry 100644, no symlinks, packet-check green | PASS |
| P12 | 4 of 5 carry no statement artefact, 1 of 5 does | 4 of 5 and 1 of 5, with the fetch caveat stated | PASS |

Three instruments on the same build: **24,052 on the wire, 25,022 with gzip -9 on disk, 50,772 raw.**
The wire is 970 bytes smaller than gzip -9 on disk, the same gap as the two pages before it.

**The unit closes with one MISS, P7, on the number of checks I predicted.** That is the second unit
in a row where I wrote a count instead of deriving it, and the pattern is the same defect I found in
index-nav's hardcoded 30: a number that nobody recomputes. The next pre-registration will predict the
count the harness prints, with the harness printing it.

## Correction to the plan I wrote in the outcome above

I wrote that the next pre-registration would predict the count the harness prints. That is wrong and
the parent caught it: a prediction derived from the thing that produces the number cannot fail, so it
is a description with a timestamp rather than a prediction, and it would move the failure from a count
that was off by five to a count that is right by construction.

The rule from here: **a layout prediction states the outcome - every condition passes, zero fail, at
the widths named - and the harness prints how many conditions it ran as a measured fact in its
result.** The count is still recorded, by the thing that knows it, and the prediction is about the
page again.

## Known gap, recorded while it is fresh

This page went live on 10 December 2026 without a real-touch run on a phone, and so did the payslip
deduction check. What was measured is the served bytes and the layout conditions at five widths in a
headless browser; what was not measured is a real device and a real thumb. The bar asks for a phone run
before go-live, and it was not met here. Recorded as a gap in the process, not a claim about the page.
