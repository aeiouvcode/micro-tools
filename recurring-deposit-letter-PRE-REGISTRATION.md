# Pre-registration: the recurring deposit letter

Written 12 December 2026, before `rdMessage()` exists and before the page carries a letter box.

## What this unit adds

The recurring deposit page rebuilds a maturity value instalment by instalment under one stated rule and
puts it beside the figure the passbook shows. It has a statement. It has no letter. This unit adds the
letter to the branch, with the two boxes as one unit as on the other pages.

## What the letter says, decided now

- **Refused**: no letter. A message that says "I cannot work this out" is not something anyone sends; the
  page already names the missing fact.
- **The credited value agrees with the stated convention**: the letter says so and asks the bank to confirm
  the convention and day count so the next deposit can be checked the same way.
- **The credited value agrees with simple interest instead**: the letter states both figures and says the
  difference is a different convention rather than a different answer, and asks which applies.
- **Neither**: the letter states both figures and the gap, and asks which convention and day count produced
  the credited figure.

Rules: no law, no entitlement, no accusation; no page-relative phrase; no tool URL; every figure written out.

## Predictions

| # | Claim | Predicted value |
| --- | --- | --- |
| P1 | The figures in the letter are the statement's own strings | 100% |
| P2 | Every money figure in the letter is one the statement carries | 0 stray |
| P3 | No page-relative phrase | 0 hits |
| P4 | No law, entitlement or accusation word | 0 hits |
| P5 | Exactly one question, no tool URL | 100% |
| P6 | Both boxes whole at 320 and 390 px, filled from the engine, at least 80 per cent of the viewport wide | 0 failures |
| P7 | Brotli governs; under 25 KB | under 25 KB |
| P8 | 37 suites become 38, all passing; served bytes identical | 38 of 38 |
| P9 | Deterministic | identical |
| P10 | **Standing**: no number in the letter that is not on the statement below it | 0 stray numerals |

## Abandon conditions

1. If the letter needs the account number, which the page does not collect: the letter identifies the deposit
   by its terms and dates, or it is abandoned rather than padded.
2. If the letter and the statement disagree in any measured case: abandon rather than tune.
3. If the letter asserts that the bank is wrong: it states a convention difference and asks, or it is
   abandoned.

## Results, written after the run with the predictions left as they were

Measured 12 December 2026, suite `tests/rd-letter.mjs`, 38 of 38 suites passing.

| # | Predicted | Measured | Result |
| --- | --- | --- | --- |
| P1 | the figures in the letter are the statement's own strings | 1,200 of 1,200 | HIT after the check itself was fixed, see below |
| P2 | every money figure is one the statement carries | 1,200 of 1,200 clean | HIT |
| P3 | no page-relative phrase | 0 hits | HIT |
| P4 | no law, entitlement or accusation word | 0 hits | HIT |
| P5 | exactly one question, no tool URL | 1,200 of 1,200 | HIT |
| P6 | both boxes filled, whole, at least 80 per cent wide at 320 and 390 px | 0 failures; 690 characters, 358 px wide at 390 | HIT after the page's own refusals were satisfied |
| P7 | brotli under 25 KB | raw 63,973 B, brotli 24,346 B | HIT |
| P8 | 37 suites become 38, served identical | 38 of 38, served read-back identical | HIT |
| P9 | deterministic | identical | HIT |
| P10 | no numeral in the letter that is not on the statement | 1,200 of 1,200 clean | HIT |

Three things the measurement found, none of them in the letter:

1. **The P1 check compared paise against formatted rupees.** It asked whether the statement contained
   `String(statedPaise)`, which is "20762510", while the statement prints "₹2,07,625.10". Every case failed,
   including the correct ones. The check now formats the figure first. A universal failure is a defect in the
   check, not in the artefact - the same tell as the four numeral-matcher corrections.
2. **The page refuses to compute without a named rate of tax at source**, so the letter box stayed empty in the
   browser harness. That refusal is right - the page does not assume a tax rate - and the test now satisfies it
   by choosing a rate rather than working around it. The suite had been asserting a box was "whole" while it
   was empty, which is the same degenerate pass the credit card page taught: an empty box does not overflow.
3. **`rd-page.mjs` asserted the copy button copies the statement.** That was true before this unit and is not
   the intent now: the letter is what leaves the page. The assertion was split rather than deleted - the
   clipboard carries the letter and no URL, and the statement in its own box still carries the URL, every
   label and the verdict - so the record stays covered by a test.
