# Pre-registration: the credit card letter

Written 12 December 2026, before `ccStatementText()` and `ccMessage()` exist and before the page carries
either box.

## What this unit adds

The credit card page computes interest under two day-count conventions and says what it cannot know: the
divisor (365 or 360) and the order a part payment settles. It has no artefact the reader can send. This
unit adds both boxes as one unit, as on the move-out and electricity pages: the letter to the issuer above,
the statement below, both growing to their content.

## What the letter says, decided now

- **A statement total was given and one reading matches it**: the letter states the reading that matches,
  the interest it computes, and asks the issuer to confirm the divisor and the allocation order so the
  next statement can be checked the same way.
- **A statement total was given and neither reading matches it**: the letter states both figures and asks
  which convention produces the issuer's figure - naming the two the page knows (365, 360) and the
  allocation order - rather than asserting an overcharge.
- **No statement total was given**: the letter states the interest computed under each reading and asks
  for the interest charged and the method behind it.

Rules: no law, no entitlement, no accusation; no page-relative phrase; no tool URL; both figures written
out in full.

## Predictions

| # | Claim | Predicted value |
| --- | --- | --- |
| P1 | The figures in the letter are the statement's own strings, character for character | 100% |
| P2 | Every money figure in the letter is one the statement carries | 0 stray |
| P3 | No page-relative phrase in any letter | 0 hits |
| P4 | No law, entitlement or accusation word | 0 hits |
| P5 | Exactly one question, no tool URL | 100% |
| P6 | Both boxes whole at 320 and 390 px, filled from the engine rather than typed | 0 overflows |
| P7 | Brotli governs; under 25 KB | under 25 KB |
| P8 | 36 suites become 37, all passing; served bytes identical | 37 of 37 |
| P9 | Deterministic | identical |
| P10 | **Standing**: no number in the letter that is not on the statement below it | 0 stray numerals |

## Abandon conditions

1. **If the letter needs the card number or the issuer's name.** The page collects neither. If the letter
   cannot identify the statement by its date alone, it is abandoned rather than padded with invented
   identifiers.
2. **If the letter and the statement disagree in any measured case.** Abandon the unit rather than tune it.
3. **If the letter asserts an overcharge.** The page states arithmetic; the issuer states the method. A
   letter that implies a wrong charge rather than an undisclosed convention is abandoned.

## Results, written after the run with the predictions left as they were

Measured 12 December 2026, suite `tests/cc-letter.mjs`, 37 of 37 suites passing.

| # | Predicted | Measured | Result |
| --- | --- | --- | --- |
| P1 | the figures in the letter are the statement's own strings | 1,600 of 1,600 | HIT |
| P2 | every money figure is one the statement carries | 1,600 of 1,600 clean | HIT |
| P3 | no page-relative phrase | 0 hits | HIT |
| P4 | no law, entitlement or accusation word | 0 hits | HIT |
| P5 | exactly one question, no tool URL | 1,600 of 1,600 | HIT |
| P6 | both boxes whole at 320 and 390 px, filled from the engine | 0 overflows, letter 478 chars and statement 279 chars from the page's own inputs | HIT after two fixes, see below |
| P7 | brotli under 25 KB | raw 48,621 B, brotli 12,659 B | HIT |
| P8 | 36 suites become 37, served identical | 37 of 37, served read-back identical | HIT |
| P9 | deterministic | identical | HIT |
| P10 | no numeral in the letter that is not on the statement | 1,600 of 1,600 clean | HIT after the matcher was corrected |

Three defects the measurement found, all of which the engine-level checks passed straight through:

1. **The numeral matcher again.** `\d[\d,]*(?:\.\d+)?` read "2026-03-05," as a token ending in a comma, so P10
   failed on every statement for a reason that had nothing to do with the letter. It is now
   `\d+(?:,\d+)*(?:\.\d+)?`, which cannot take a separator that is not followed by a digit. The same matcher was
   corrected in the move-out and electricity suites, which carried the same over-broad pattern.
2. **The boxes grew while hidden.** The page reveals its output section after computing, and `grow()` ran while
   the section was still `display:none`, where `scrollHeight` is zero: both boxes came out six pixels tall
   holding a full letter. The growth now happens after the section is revealed. This is the visual-verification
   rule doing its job - the DOM said "no overflow" because the box was empty and the section was hidden.
3. **The boxes were narrow.** The page had no `textarea` width rule, so a textarea took the browser's default
   column count and wrapped the letter at about twenty characters on a phone. The screenshot showed it; the
   overflow check could not, because a narrow box with the right height does not overflow. Both boxes now span
   the column, and the suite asserts a width of at least 80 per cent of the viewport rather than trusting the
   height alone.

The first two are the same class as everything else today: a check whose input was not the thing it meant.
The third is why the rendered image is read rather than the DOM numbers.
