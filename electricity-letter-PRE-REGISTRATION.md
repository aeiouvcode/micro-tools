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
