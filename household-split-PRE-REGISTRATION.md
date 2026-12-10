# Pre-registration: household split statement

Written before any code for this page, and committed before the first measurement. Nothing below is
edited after the first measurement except an appended outcome section.

## Why this page, and why now

The shortlist of 10 December ranked this second, behind the settlement statement, because the field is
busier than the money-check pages. It comes next anyway, and the field pass below is what justifies it:
the job is asked in public, the arithmetic has one edge case every incumbent gets wrong, and nobody in
the fetched results hands over a statement.

The page is a new file, `household-split.html`, built the same way as the settlement page: one static
file, no backend, no accounts, phone-first.

## The field, measured today, with the caveat stated

Six results fetched for "roommate moved out mid month how to split bills prorate rent utilities
calculator" and "split household bills when someone joins or leaves mid month statement".

| Result | Text bytes | download | pdf | print | "statement" | takes join/leave dates |
| --- | --- | --- | --- | --- | --- | --- |
| theproratecalculator.com | 11,516 | 0 | 0 | 0 | 0 | no |
| divvi.tech | 1,525 | 0 | 0 | 0 | 0 | 1 mention, JS-rendered |
| klusek.app | 12,458 | 0 | 0 | 0 | 0 | 2 mentions |
| tools.tnaado.ca | 2,991 | 0 | 0 | 0 | 0 | 9 mentions, the only page with the dates as inputs |
| upkeeppapers.com | 4,672 | 3 | 11 | 7 | 0 | 1 mention, a template library rather than a computed artefact |
| rentcaddie.com | 6,234 | 0 | 0 | 2 | 0 | no |

Counts are occurrences of the word in the fetched page text. Two things follow. **None of the six
produces a statement**, which is the artefact this lane sells. And only one takes the join and leave
dates, which are the whole arithmetic.

The caveat, stated rather than assumed away: divvi.tech returned 1,525 bytes of text and is
JavaScript-rendered, so its calculator is invisible to a fetch and is not counted as absent.

## The rule the page computes with, in one sentence

Each shared bill is split in proportion to person-days inside the month: a person present for the whole
month counts every day of it, a person who joined on the 15th counts the 15th to the last day
inclusive, and a person who left on the 10th counts the 1st to the 10th inclusive.

## The edge case this page exists for, and what the incumbents do with it

Rounded shares do not add back to the bill. Three people splitting ₹1,000 over unequal days produce
three figures that sum to ₹999.99 or ₹1,000.02. Most calculators absorb the difference into one
person's share without saying so, which is exactly the kind of quiet adjustment that turns into an
argument in a group chat.

**This page names the drift.** Every bill shows the total, the sum of the rounded shares, and the
drift, and the household total does the same. No person's share is silently adjusted. Where the drift
is not zero the statement says so in one sentence, in the same words whatever its size.

## Inputs

- Household label, month, currency.
- Shared bills: a name and an amount each, up to eight, plus the rent as its own line.
- People: a name each, up to eight, with an optional join date and an optional leave date inside the
  month. No dates means present all month.

## What the page refuses, with no figure on any line

- No people, or a person with no name, or two people with the same name.
- A date outside the month, or a leave date before a join date.
- A person with zero days in the month.
- A bill with no name, or a negative amount.
- Any month or amount that does not parse.

## Predictions

| # | Claim | Predicted value |
| --- | --- | --- |
| P1 | Every person's share equals an independent Python `Fraction` oracle at paise precision, over 5,000 random households | 0 mismatches |
| P2 | The identity holds: the rounded shares plus the named drift equal the bill exactly, for every bill and for the household total, in 5,000 of 5,000 | 100%, and a ₹1.01 perturbation of one share makes it fail |
| P3 | The drift is named, never absorbed: across the 5,000, the number of bills where a share was adjusted without the drift being stated is 0 | 0, with the share of bills that have a non-zero drift reported as a figure |
| P4 | Verdict reachability on the rendered page: a whole-month household, a mid-month leaver, a mid-month joiner, two leavers, and six refusals that show no rupee figure | 10 of 10 |
| P5 | The forbidden-term scan: 0 of 27 terms in the visible text and in 200 sampled statements, control sentence flagged. This is a social tool, so the set includes the accusation words the claim mode needed | 0 hits, control flagged |
| P6 | Statement completeness: 200 of 200 per-person statements carry the household, the month, every bill line, that person's days, their share, the drift sentence when it applies, the date produced and the tool URL | 200 of 200 |
| P7 | Indian digit grouping on every money cell, including every row and the drift line | 0 plain-thousands cells |
| P8 | Layout at 320, 393, 430, 431 and 900 px with 8 people and 8 bills: every row, the per-person cards and the copy button render, no sideways scroll | 25 checks |
| P9 | Determinism, and identical statement hash under TZ=UTC, Asia/Calcutta and America/Los_Angeles, with the produced date being the reader's local date | identical |
| P10 | The generator reproduces the served page byte for byte, the index gains its 33rd card and the card count and reachability are re-run, and the page carries exactly one suite footer with its own Next line | all four |
| P11 | The size gate is the transferred bytes with `Content-Encoding: gzip`, reported by the relay, under 28,000 for a new page. Raw and gzip -9 on disk are reported and gate nothing | transferred under 28,000 |
| P12 | packet-check green immediately before the bundle, every tracked entry mode 100644, no symlinks | all three |
| P13 | Competitor gap, on the fetched results above: 0 of 6 produce a statement, 1 of 6 takes the join and leave dates | 0 of 6 and 1 of 6, with the JS-rendered caveat stated |

## The one constant this page will read from two places

The drift rule and the sentence that explains it read the same constant, so a change to the rule cannot
leave the sentence saying something else. A guard perturbs the constant and must see both the computed
drift and the sentence move together.

## Abandon conditions, decided now

1. If P2 cannot be held exactly, because a rounding rule cannot both round each share and add to the
   bill, the page states the drift and ships, and the MISS is recorded with the residue figure. It does
   not silently adjust a share to make the column add.
2. If P11 misses, the bar stays and the wire number is recorded.
3. If the page needs more than 40 KB of script to stay readable at 320 px with 8 people and 8 bills, the
   table becomes a list of people rather than a grid, decided before the layout harness runs.
4. If the field turns out to be served better than the fetch shows, because a JavaScript-rendered
   incumbent does hand over a statement, the page is not built and the finding is reported with the
   URL. That is why the caveat is written down rather than waved through.

## The test set

- 5,000 random households: 2 to 8 people, join and leave dates across all month lengths including
  February in a leap year, 1 to 8 bills, amounts from ₹100 to ₹2,00,000, and a share of households
  where every person is present all month.
- The oracle is Python with `fractions.Fraction`, written from the stated rule, not ported from the
  JavaScript.
- The 10 constructed verdict cases, the drift cases, the 27-term scan with its control, the 8-and-8
  layout case, the built-page identity check, and the served measurement from the relay.

## Outcome

(To be appended after the served-bytes measurement. Predictions are reported as PASS or MISS with the
actual figure; a miss is not a bar that moves.)
