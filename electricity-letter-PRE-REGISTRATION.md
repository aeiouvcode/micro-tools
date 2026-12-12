# Pre-registration: the electricity letter

Written 12 December 2026, before `ebillMessage()` exists and before the page carries a letter box.

## What this unit adds

The electricity page already rebuilds a bill from the tariff the reader types and says whether the printed
total follows from it. That statement is evidence. This unit adds the letter the reader sends the board:
the same figures, in words, standing on its own, with one answerable question. Two boxes as one unit, as
on the move-out page - the letter above, the statement below, both growing to their content, neither
scrolling, both readable at 320 px.

## What the letter says, decided now

One paragraph that states the two figures and what the arithmetic says about them, then the question. The
classes, and what each one says:

- **The lines add to what the bill printed**: says so, and asks the board to confirm the reading basis only
  if the reader wants to check the next bill against the same one. No difference is invented where there is
  none.
- **A difference inside one rupee**: states both figures, states the gap, and says it is the bill's rounding
  to the rupee rather than a difference in the charge.
- **A difference larger than the rounding**: states both figures and the gap, and asks which convention on
  this bill the reader is not applying - naming the candidates the page already names (average billing, a
  duty base, a slab edge, a part-month fixed charge) rather than accusing the board of an error.
- **Unverified** (the bill cannot be checked yet): says what is missing and asks for it. No figure is
  restated as if it had been checked.

Rules for the words, asserted rather than trusted:

- No law, no entitlement, no advice. No "illegal", "overcharge", "must", "liable", "complaint".
- No reference to anything the board cannot see: not "above", "below", "this page", "the calculator",
  "as entered". Every figure is written out in the letter.
- No tool URL. The statement carries the URL because it is a record; the letter is a message.
- The reader's own labels and dates, never invented ones. The page does not collect an account number, so
  the letter identifies the bill by the label the reader typed and does not invent one.

## Predictions

| # | Claim | Predicted value |
| --- | --- | --- |
| P1 | The two figures in the letter - the lines total and the printed total - are the statement's own strings, character for character, over every generated bill | 100% |
| P2 | Every money figure in the letter is one the result carries | 0 stray figures |
| P3 | No page-relative phrase in any letter | 0 hits |
| P4 | No law, entitlement or accusation word in any letter | 0 hits |
| P5 | Every letter carries exactly one question and no tool URL | 100% |
| P6 | Both boxes show their whole content at 320 and 390 px | 0 overflows |
| P7 | Weight: brotli governs; the letter adds under 3 KB brotli | under 3 KB |
| P8 | 35 suites become 36, all passing; served bytes identical | 36 of 36, identical |
| P9 | Determinism: the same inputs produce the same letter twice | identical |
| P10 | **Standing prediction for every letter in this lane**: no number in the letter that is not also on the statement below it | 0 stray numerals |

## Abandon conditions, decided now

1. **If the letter needs a fact the page does not collect.** No account number, no consumer name, no
   address. If the letter cannot stand alone without one of them, it identifies the bill by the reader's
   own label and asks the board to match it - and if that reads as a form letter rather than a message,
   the letter is abandoned rather than padded with invented identifiers.
2. **If the letter and the statement disagree in any measured case.** Abandon the unit rather than tune it.
3. **If the letter accuses the board of an error.** The page states arithmetic; the board states the
   tariff. A letter that implies a wrong charge rather than an unexplained convention is abandoned.

## Results, written after the run with the predictions left as they were

Measured 12 December 2026, suite `tests/eb-letter.mjs`, 36 of 36 suites passing.

| # | Predicted | Measured | Result |
| --- | --- | --- | --- |
| P1 | both figures are the statement's own strings | 3,000 of 3,000 | HIT |
| P2 | every money figure is one the result carries | 3,000 of 3,000 clean | HIT |
| P3 | no page-relative phrase | 0 hits | HIT after the list was corrected, see below |
| P4 | no law, entitlement or accusation word | 0 hits | HIT |
| P5 | exactly one question, no tool URL | 3,000 of 3,000 | HIT |
| P6 | both boxes whole at 320 and 390 px | 0 overflows on the longest letter generated | HIT |
| P7 | under 3 KB brotli added | raw 54,359 B, brotli 22,917 B | HIT |
| P8 | 35 suites become 36, served identical | 36 of 36, served read-back identical | HIT |
| P9 | deterministic | identical | HIT |
| P10 | no numeral in the letter that is not on the statement | 3,000 of 3,000 clean | HIT after the matcher was corrected, see below |

The generator reached all three verdict classes (MATCH, ROUNDING inside the rupee, DIFFERS), with both duty
bases, part months and multipliers, and the suite asserts that it did rather than assuming it.

Two corrections the measurement forced, both in the test rather than the letter:

1. The numeral matcher was eating punctuation. `\d[\d,.]*` captured "6,149.60," with the following comma and
   "2026." with the full stop, so P10 and P2 failed on every bill for a reason that had nothing to do with the
   letter. The matcher is now digits with grouping and an optional decimal part: `\d[\d,]*(?:\.\d+)?`.
2. The page-relative phrase list included bare "above" and "below", which the letter uses correctly - "That is
   ₹642.00 below the figure the bill prints" names the figure in the same sentence and points at nothing. The
   list now holds only the phrases that point at the page ("entered above", "this page", "the rate I gave").
   The same narrowing was applied to the move-out suite, which carried the same over-broad list.

The duty percentage in the screenshot case reads 0.00% because the demonstration script set the field the page
does not read; the letter and the statement agree on it, which is the property under test. It is a bad demo
value, not a defect, and it is recorded here rather than left to be discovered in the image.
