# Pre-registration: the hospital bill letter

Written 12 December 2026, before `hbMessage()` exists and before the page carries a letter box.

## The budget, fixed before the writing

The page is 31,074 B raw and **7,661 B brotli** today, measured 12 December 2026 with brotli -q11, which is
the number that governs what a reader downloads. The budget is the standing 25 KB brotli ceiling, so the
letter has 17,947 B of brotli headroom - far more than a letter needs. **If the page lands over the ceiling,
the fix is fewer words in the letter, not a tighter compressor**: the letter has to stay readable to a clerk
at a billing counter. The nearest page to the ceiling is the recurring deposit one at 24,346 B, and that is
the number to watch, not this one.

## What the letter says, decided now

- **The charges match the printed total**: says so, and asks the hospital to confirm nothing is outstanding.
- **They differ by more than the bill's rounding**: states both figures and the gap, and asks which line,
  discount, tax base or deposit accounts for it - naming the candidates the page already names rather than
  alleging an error.
- **No total stated**: no letter. There is nothing to compare and the page already says so.

Rules: no law, no entitlement, no accusation; no page-relative phrase; no tool URL; every figure written out.

## Predictions

| # | Claim | Predicted value |
| --- | --- | --- |
| P1 | The figures in the letter are the statement's own strings | 100% |
| P2 | Every money figure in the letter is one the statement carries | 0 stray |
| P3 | No page-relative phrase | 0 hits |
| P4 | No law, entitlement or accusation word | 0 hits |
| P5 | Exactly one question, no tool URL | 100% |
| P6 | Both boxes filled, whole, at least 80 per cent of the viewport wide at 320 and 390 px | 0 failures |
| P7 | Brotli stays under 25 KB with the letter added | under 25 KB |
| P8 | 38 suites become 39, all passing; served bytes identical | 39 of 39 |
| P9 | Deterministic | identical |
| P10 | **Standing**: no number in the letter that is not on the statement below it | 0 stray numerals |

## Abandon conditions

1. If the letter needs the patient's name, the hospital's name or the bill number, none of which the page
   requires: the letter uses them only when the reader typed them, and otherwise identifies the bill by its
   figures. It is never padded with an invented identifier.
2. If the letter and the statement disagree in any measured case: abandon rather than tune.
3. If the letter alleges an overcharge: it states a difference and asks what accounts for it, or it is
   abandoned.

## Results, written after the run with the predictions left as they were

Measured 12 December 2026, suite `tests/hb-letter.mjs`, 39 of 39 suites passing.

| # | Predicted | Measured | Result |
| --- | --- | --- | --- |
| P1 | the figures in the letter are the statement's own strings | 786 of 786 | HIT |
| P2 | every money figure is one the statement carries | 786 of 786 clean | HIT |
| P3 | no page-relative phrase | 0 hits | HIT |
| P4 | no law, entitlement or accusation word | 0 hits | HIT |
| P5 | exactly one question, no tool URL | 786 of 786 | HIT |
| P6 | both boxes filled, whole, at least 80 per cent wide at 320 and 390 px | 0 failures after the boxes were made to grow | HIT |
| P7 | brotli under 25 KB with the letter added | 8,104 B brotli, from 7,661 B before the letter | HIT, 443 B of brotli for the whole letter |
| P8 | 38 suites become 39, served identical | 39 of 39, served read-back identical | HIT |
| P9 | deterministic | identical | HIT |
| P10 | no numeral in the letter that is not on the statement | 786 of 786 clean | HIT |

**A live defect found and fixed while writing the letter, and it was not in the letter.** The statement's
direction word was inverted. `differencePaise` is the printed total minus the charges, so a positive
difference means the charges are *below* the printed figure - and the statement said "above". On a bill where
the hospital printed more than the lines add to, the page told the reader the charges were above the printed
total. Both the statement and the letter now say "below" in that case, and the letter says the printed figure
is "above" mine, which is the same fact from the other side.

That defect had been on the live page and the existing suites passed: `hb-page.mjs` checks the verdict word
and the totals, not the direction word inside the sentence. It was found by writing the same fact a second
way, which is what a second artefact is for.

The budget line held: the letter cost 443 B of brotli, the page is at 8,104 B against a 25,600 B ceiling, and
no word was cut to make it fit.

One note on the screenshot: the demonstration script put the rate and the quantity into the wrong two fields,
so the rendered bill reads "₹2.00 × 1200". The letter agrees with the statement it sits above, which is the
property under test; the odd figure is the demo, not the page.

### Correction, same day: the demo fixture, not just the note

The screenshot's rate and quantity had gone into each other's fields, so the rendered bill read "₹2.00 × 1200".
Recording that was not enough: the screenshot is the artefact a person judges, and an artefact that needs an
explanation of why its numbers are absurd has already failed the read. The fixture is now a consultation at
₹1,200 with a quantity of 1, tax at 5% and a printed total of ₹1,380, so the letter reads "The charges come to
₹12,00.00, with tax of ₹60.00, leaving ₹12,60.00. The bill states ₹13,80.00, which is ₹1,20.00 above that
figure." - plausible numbers, and the direction word correct against them.
