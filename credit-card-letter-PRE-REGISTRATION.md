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
