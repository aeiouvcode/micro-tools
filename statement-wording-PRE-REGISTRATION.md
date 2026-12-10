# Pre-registration: the settlement statement's wording

Written before any code for this unit, and committed before the first measurement. Nothing below is
edited after the first measurement except an appended outcome section.

## Why this unit exists

The claim mode shipped with one pre-existing word left in the default statement, `shortfall`, in the
notice line. It stayed because P7 of that unit required the default statement byte-identical, and that
prediction exists to protect readers who never turn the mode on. The parent's ruling: byte identity is
a reason to predict a new wording before changing it, not a reason to freeze the word. This unit is
that prediction.

This is also the page most likely to be read by someone already in an argument with their landlord, so
the words matter more than the arithmetic here, and the arithmetic is already measured.

## The two lessons this unit is built on, taken from the last one

**A value correct where it was measured and wrong where it shipped is the defect shape.** The gzip -9
figure was not the number that crossed the wire. The footer was present in the step that wrote it and
absent from the generator that rebuilt the page. Neither was an arithmetic error.

So, in this unit:

1. **The size gate is the transferred bytes with the encoding header, which only the server reports.**
   Raw length and gzip -9 on disk are reported for the record and gate nothing. The bar is 27,500
   transferred bytes, the same bar, measured properly this time.
2. **A decided value lives in one constant that both the build and the measurement read.** The claim
   verdict says "within one rupee" while the tolerance is `CLAIM_TOLERANCE_PAISE = 100n`. The sentence
   will read the constant, so changing the tolerance cannot leave the sentence lying, and a guard
   proves it by changing the constant and watching the sentence and the boundary move together.

## What changes in the wording

Only the sentences that carry a forbidden term, and nothing else. Named before measurement, so the
diff can be checked against this list rather than read afterwards:

| Where | Now | Becomes |
| --- | --- | --- |
| Statement, notice line | `Notice: N days served of M required, so no shortfall is charged.` | `Notice: N days served of M required, so no notice charge is added.` |
| Claim verdict, stated match | `...matches the stated convention on these terms, within one rupee.` | the same sentence with the tolerance read from `CLAIM_TOLERANCE_PAISE`, so it says "within ₹1.00" or whatever that constant holds |
| Meta description | `...any notice shortfall...` | `...any notice the agreement asks for that was not served...`, to match the visible sub-line changed in the last unit |

No other sentence changes. In particular the direction sentence, the meaning sentence, the heading,
the direction lines and every line label stay exactly as they are.

## Predictions

| # | Claim | Predicted value |
| --- | --- | --- |
| P1 | The default statement carries none of the 27 terms, over 5,000 random leases | 0 hits |
| P2 | Every statement that carried no forbidden term before is byte-identical after, and every statement that carried one differs only in that sentence | 100% in both sets, with the counts named |
| P3 | The tolerance sentence reads the constant: setting `CLAIM_TOLERANCE_PAISE` to 200n makes the sentence say two rupees and moves the boundary to ₹2.00, proved by a guard that must fire | both move together; the guard fires at ₹2.01 and not at ₹2.00 |
| P4 | The built page differs from the shipped page only on the lines listed above | at most 6 changed lines, each one of them named in this document |
| P5 | The size gate on the transferred bytes is 27,500, reported by the relay; raw and gzip -9 are reported and gate nothing | transferred under 27,500 |
| P6 | Layout at 320, 393, 430, 431 and 900 px with 8 deductions, 8 credits and the claim card showing | 25 checks, no sideways scroll |
| P7 | The generator reproduces the page byte for byte, the index stays at 32 cards, and this page carries exactly one suite footer with its own Next line | all four |
| P8 | The whole page, visible text and statement together, carries none of the 27 terms; the control sentence is flagged | 0 hits, control flagged |
| P9 | Identical statement hash under TZ=UTC, Asia/Calcutta and America/Los_Angeles | identical |
| P10 | The statement still carries every line label, the tool URL, the produced date and the claim block's five parts | 200 of 200 |
| P11 | The claim verdict is still identical at a ₹1.01 and a ₹1,00,000 difference once the amount is stripped | identical |
| P12 | packet-check green immediately before the bundle, every tracked entry mode 100644, no symlinks | all three |

## Every guard, and the perturbation that makes it fire

- **Tolerance-constant guard:** change `CLAIM_TOLERANCE_PAISE` to 200n; the sentence must say two
  rupees and the boundary must move to ₹2.00. Restoring 100n restores both. A guard that only reads
  the sentence would pass while the boundary stayed put, so both are asserted.
- **Byte-identity guard, scoped:** the comparison is against the shipped statement, and it must show
  a difference exactly on the statements that carried a forbidden term. A guard that only checks "no
  term" would pass on a statement that had been rewritten wholesale.
- **Diff guard:** the built page against the shipped page, with the changed lines counted and each
  one matched to this document. A change outside the list fails.
- **Forbidden scan:** 27 terms, with the control sentence.
- **Tree guard:** packet-check before the bundle.

## Abandon conditions, decided now

1. If P2 cannot be held, because a wording change ripples into sentences not listed above, the change
   is abandoned and the term stays, with the reason recorded. A wording change that quietly rewrites
   more than it says it does is worse than the word.
2. If the transferred size goes over 27,500, the bar stays and the MISS is recorded with the wire
   number, which only the relay can give.
3. If the tolerance constant turns out to be used anywhere else that the sentence cannot reach, the
   constant moves into one place first and the sentence follows; the guard is not weakened to fit.

## The test set

- The 5,000-lease oracle set already in the repository, reused rather than regenerated, so the
  statements compared are the same statements measured last unit.
- The ₹1.01 / ₹1,00,000 pair, the tolerance-boundary pair at the new constant, the 8-and-8 layout
  case, the 27-term scan with its control, and the built-page diff against the shipped bytes.
- The served measurement, from the relay: transferred bytes with the encoding header, and the footer
  count on served bytes.

## Outcome

(To be appended after the served-bytes measurement. Predictions are reported as PASS or MISS with the
actual figure; a miss is not a bar that moves.)

## Outcome

Measured on the built page and in Node against the engine and the page as they shipped at 447fee0. One
prediction missed on its count and is recorded as a miss.

| # | Result | Measured |
| --- | --- | --- |
| P1 | PASS | 0 of the 27 terms in the default statement over 5,000 leases |
| P2 | PASS | 4,976 of 4,976 statements that carried no forbidden term are byte-identical, and 0 statements changed outside the named sentence. 24 of 24 statements that did carry one differ only in the notice sentence. The affected set is not empty, which is asserted so the comparison had something to catch |
| P3 | PASS | The sentence reads the constant: with `CLAIM_TOLERANCE_PAISE` at 200n it says "within ₹2.00" and the boundary moves to ₹2.00, with ₹2.01 no longer matching. The shipped constant is asserted back at 100n afterwards |
| P4 | MISS on the count | 9 changed lines against a predicted 6. Every one of the nine belongs to a named change, which is the guard's real question and it passed: 1 meta description pair, 1 notice sentence pair, 1 new `TOLERANCE_WORDS` constant, and the two-branch verdict sentence as 2 pairs. The prediction was under-specified about a one-line change that needs a supporting constant, and the count stays where it was written rather than being widened to fit |
| P6 | PASS | 25 layout checks at five widths with 8 deductions, 8 credits and the claim card showing, no sideways scroll |
| P7 | PASS | The generator reproduces the page byte for byte, build then nav then build again keeps exactly one footer block, the index stays at 32 cards, and this page carries its own Next line |
| P8 | PASS | 0 of the 27 terms in the statement and in the page's visible text together, with the control sentence flagged |
| P9 | PASS | Identical statement hash under TZ=UTC, Asia/Calcutta and America/Los_Angeles (59366859...) |
| P10 | PASS | 200 of 200 statements carry the URL, the produced date, the arrival date, every line label, the paid-back figure, the conventions tried with the stated one marked, and none of the 27 terms |
| P11 | PASS | The verdict is identical at ₹1.01 and ₹1,00,000 once the amount is stripped |
| P12 | PASS | packet-check green immediately before the bundle, every tracked entry mode 100644, no symlinks |
| P5 | PENDING THE RELAY | Raw 61,681 and gzip -9 on disk 27,823 are reported and gate nothing. The gate is the transferred bytes with `Content-Encoding: gzip` against 27,500, which only the server can report |

### What the miss means, and what it does not

The diff guard's purpose is to catch a change nobody named. It caught none: all nine lines map to the
three named changes, one of which needed a supporting constant to read the tolerance. The count of six
was my guess at how many lines that would take, and it was wrong by three. Recording it as a miss
keeps the guard honest, because a guard whose limit is quietly raised whenever it trips is a formality.

## P5 closes on the wire, and the unit with it

Reported by the relay on the served bytes, both instruments given rather than the friendlier one:

- **Transferred 26,675 bytes** with `Content-Encoding: gzip`, against the 27,500 bar. It passes by 825
  bytes on the body, and by 400 even counting the HTTP/2 header block at 27,100.
- **P5 PASSES.** The unit closes with exactly one MISS, P4, the changed-line count.
- **The wording cost 39 bytes on the wire**, 26,636 to 26,675.
- **gzip -9 on disk reads 27,798 while the wire reads 26,675**, a gap of 1,123 bytes on the same build.
  That gap is why the earlier bars were measuring the wrong thing, and it is now measured twice, on
  two different builds, from two directions.

The bar was never softened and neither figure was re-measured with a friendlier instrument.
