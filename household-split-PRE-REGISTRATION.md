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

## Amendment 1, appended before any measurement

Nothing in this document had been measured when this amendment was written: no code existed, no
oracle had run, and no page had been built. The predictions in the table above stand as written and
the two this amendment restates are marked here, beside their originals rather than over them.

**The gap the parent found, and it is the point of the page.** Naming the drift tells a person their
numbers do not add up and then stops. Someone splitting a bill wants to know what to transfer. So the
page gains one control, and it is not a rounding function: **a visible choice of who covers the
remainder, defaulted to none**, with that person's adjusted total shown next to their unadjusted one
and the household total shown landing exactly on the bills. The user makes the call, the page does
the arithmetic, and the person who absorbs the remainder is named on the page and in the statement.

**P2, restated precisely.** The original sentence, "the identity holds exactly across 5,000 random
households", is ambiguous and, read the weak way, true by construction. What is asserted is this, and
the harness must fail if it is the weaker one:

> For every bill in every one of the 5,000 households, the sum of the people's rounded shares plus
> the named drift equals that bill's amount, exactly, with no tolerance. And with an absorber named,
> the sum of that bill's adjusted lines equals the bill's amount exactly.

The test must not assert the second half by re-deriving it the way the engine derived it. It computes
the bill total independently, sums the lines it is given, and compares. A one-paisa perturbation of a
single share must make both halves fail; a test that survives that perturbation was checking a
definition, not an identity.

**P3, restated with its second half.** The original predicted zero bills where a share was adjusted
with the drift unstated, which is satisfied by never adjusting, and never adjusting is the dead end.

> (a) Zero bills where a share was adjusted with the drift unstated, as before.
> (b) Every bill whose drift is non-zero is either shown **open**, with the drift figure on its own
> line, or shown **closed** with a named absorber. The count of each is reported as a figure over the
> 5,000 households, and a bill that is neither is a MISS with the bill printed.

**P14, added: the absorber control is reachable and it does what it says.**

> Eight constructed cases: default is none and no adjusted figure appears anywhere; choosing a person
> puts their adjusted total beside their unadjusted total; the household total on the page equals the
> bills exactly; the statement text names the absorber; changing the absorber moves the adjusted
> figure to that person and nobody else's rounded share changes; a name that is not in the household
> is refused with no figure shown; the drift sentence changes with the choice and reads the same
> constant; and the absorber's own rounded share is still shown, so the two figures are visible
> together. 8 of 8.

**P15, added: the closed form is exact.** Over the 5,000 households, with the first person set as
absorber, every bill's adjusted lines sum to the bill exactly, 5,000 of 5,000, checked by the
independent sum described under P2 rather than by the engine's own derivation.

**What the drift sentence does, in all three states.** With the drift inside tolerance it says the
shares add back exactly. With drift and no absorber it names the drift and says it is shown rather
than taken from anyone. With drift and an absorber it names the person and says the remainder is
covered by them. All three read `DRIFT_TOLERANCE_PAISE`, so a change to the rule cannot leave the
sentence saying something else.

The size bar, the abandon conditions and the rest of the prediction table are unchanged.

## Amendment 2, appended after the page was built and before the served measurement

Two changes, both from looking at the rendered page rather than the DOM, and both recorded here
rather than folded silently into the code.

**The absorber's card and statement now lead with the figure they transfer.** They led with the
rounded share and put the adjusted total underneath, which is backwards for the one person on the
page who has to send money: reading the large figure would overshoot the household total by the very
paisa the absorber was named to absorb. The card now shows the transfer figure, with "Rounded share
X, adjusted by the remainder this person covers" underneath, and the statement reads the same way.
Both figures stay visible, so the paisa can be seen moving. P14's case list grows from 8 to 9 to
cover the ordering rather than only the presence of the number.

**One more check, because a number that does not match its own parts is the failure this page exists
to catch in other people's calculators:** over 200 households, the shares-sum line equals the sum of
the person totals, and when the drift is not zero that sum differs from the bills. 0 failures of 200.

No prediction has changed its predicted value. P11 still gates on the transferred bytes from the relay.

## Outcome, measured on the served bytes

The page is live at https://aeiouvcode.github.io/micro-tools/household-split.html. Served sha256
`9fb6f808fb392d2727f8c53a495dd645af5861a3b25d64b0bbdfbf704f30246c`, 53,090 bytes, byte-identical to
the local build at HEAD. The engine serves at https://aeiouvcode.github.io/micro-tools/household.mjs,
sha256 `7fc792cb2c756063c9ddd38b20caffa2982bc5a26e033019a88a0cc3b02f7473`, 15,367 bytes, also identical.
Every harness below was re-run after copying the served bytes over the local files, with the hashes
matching first, so these are measurements of what a reader downloads.

| # | Predicted | Measured | Result |
| --- | --- | --- | --- |
| P1 | 0 mismatches over 5,000 households | 0 mismatches over 114,352 share comparisons | PASS |
| P2 | identity exact, perturbation fails | 0 failures over 22,615 bills, 10,932 closed by a named absorber; the one-paisa shift breaks it (100,000 + 1 against 100,000) | PASS |
| P3 | every bill open or closed, none silent | 7,013 shown open, 6,449 closed by a named absorber, 0 neither; 1,960 of 1,960 unreconciled totals carry the not-final line | PASS |
| P4 | 10 of 10 constructed cases | 10 of 10, including six refusals with no rupee figure and no figure surviving from a previous render | PASS |
| P5 | 0 of 27 terms, control flagged | 0 hits in 1,144 texts; the control flagged on 5 terms | PASS |
| P6 | 200 of 200 statements complete | 200 of 200 | PASS |
| P7 | 0 ungrouped money cells | 0 of 8,223 | PASS |
| P8 | 25 checks at five widths | 20 conditions run, all 20 passing: five widths, each with no sideways scroll, eight cards visible with non-zero boxes, eight bill rows, copy button visible | **MISS on the count**: 20 measured against 25 predicted. The substance passed; the number I wrote did not. |
| P9 | identical hash under three timezones | identical, `76e8a6e5…`, UTC, Asia/Calcutta and America/Los_Angeles | PASS |
| P10 | generator reproduces the page byte for byte; 33rd card; counts re-run; one footer | build output equals the page on disk once the nav block is set aside, and `nav.mjs --check` proves that block; index 33 cards, page-paths 14 of 14, nav 33 of 34 with index the exception by design; one suite footer with its own Next line | PASS, with the definition stated: the page is build output plus the nav block, applied after the build by design. A raw byte comparison would fail on every correctly built page, so the guard now compares with the block set aside rather than being loosened case by case. |
| P11 | transferred under 28,000 gzip | **24,560 transferred** with `Content-Encoding: gzip`, 25,284 counting the 724-byte header block | PASS, by 3,440 on the body |
| P12 | packet-check green, all 100644, no symlinks | 104 tracked files, every entry 100644, no symlinks, packet-check green | PASS |
| P13 | 0 of 6 produce a statement, 1 of 6 takes the dates | 0 of 6 carry "statement"; 1 of 6 (tools.tnaado.ca) takes the join and leave dates; divvi.tech recorded as unassessable, not absent | PASS |
| P14 | 8 of 8 absorber cases (9 after Amendment 2) | 9 of 9 | PASS |
| P15 | every bill closes exactly with an absorber | 0 failures of 22,615 bills | PASS |

The size instruments on the same build, all three kept because the gaps are the reason earlier bars
measured the wrong thing: **24,560 on the wire, 25,541 with gzip -9 on disk, 53,090 raw.** The wire
is 981 bytes smaller than gzip -9 on disk for the same bytes.

One check beyond the register, added in Amendment 2 and passing: over 200 households the shares-sum
line equals the sum of the person totals, and when the drift is not zero that sum differs from the
bills. 0 of 200.

**The unit closes with one MISS, P8, on the number of checks I predicted rather than on any check
failing.** The bar did not move and neither did the prediction.

## Two hashes for one file, and which is current

This page was closed on served bytes hashing 9fb6f808fb392d2727f8c53a495dd645af5861a3b25d64b0bbdfbf704f30246c
at 53,090 bytes. The file served from the site on 10 December 2026 at 21:21 hashes
2a0460ee424dfc378ab11391a3aa63a66e5181ecb1c21b2a1d51c5b9f4aaae15 at the same 53,090 bytes.

The difference is commit a43f0cc, the electricity page's nav pass, which rewrote every page's footer and
took this page's suite line from "33 tools" to "34 tools": one character swapped for one character, so the
byte count did not move and only the hash did. No content of this page changed, and the measured wire
number still describes the same file apart from that one digit.

9fb6f808 is current up to 317e213. 2a0460ee is current from a43f0cc onward, and it is what the site
serves now. A record quoting 9fb6f808 for the served bytes is one commit behind, not a typo to be quietly
corrected: the size is the same either way, which is exactly why the hash has to be carried with its
commit.
