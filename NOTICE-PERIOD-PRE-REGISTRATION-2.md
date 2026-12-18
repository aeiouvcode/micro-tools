# Notice period, second pass: the divisor, the cap, months, and the reverse-solve

16 December 2026. The page already computes a recovery for the days short of notice, with the notice period and the divisor typed by the reader. The critic's worst axis for this page was the comparison: the page compares its figure with the letter's and says DIFFERS, and never tells the reader which of the two assumptions - the divisor or the day count - the employer used.

This pass adds four things. The predictions are written before the code.

## What changes

1. **Both divisors, and the spread in rupees.** The page computes the recovery on the divisor the reader types and on 30, and prints the difference as an amount. 30 is not a rule; it is the divisor payroll most often uses, and the page says so in those words.
2. **The cap, stated.** The recovery cannot exceed the salary for the whole notice period. The engine already caps it; the page will say so, because a reader looking at a large figure needs to know the ceiling exists before they need to test it.
3. **Notice stated in months.** A unit control beside the notice field: days or months, months converted at 30 days to the month. The conversion is stated on the page, because a calendar month is not always 30 days and the page should not let its own convention pass as a fact.
4. **The reverse-solve.** Given the letter's figure, name the divisor and the day count that would have produced it, and say when the letter is right. Two solves, because one equation with two unknowns has a family: for the day count the reader typed, the implied divisor is salary x days / letter; for the divisor the reader typed, the implied days is letter x divisor / salary. The page reports which of them comes out as a whole number at the reader's own figures, and says plainly when the letter's figure is what the reader's own figures give.

## Predictions

P1. Salary 60,000, notice 60 days, 30 served, divisor 30: 30 days short at 60,000/30 = 2,000 a day, recovery 60,000. At divisor 26 the same 30 days is 69,230.77. Spread 9,230.77, with the 26-divisor figure the higher one.

P2. Notice typed as 2 months reads as 60 days, and every figure is identical to P1.

P3. The cap sentence appears on the page whenever a recovery is shown, and states that the recovery cannot exceed the salary for the whole notice period.

P4. Reverse-solve at the P1 figures with a letter of 60,000: the implied divisor at 30 days short is 30 exactly, so the page says the letter's figure is what the reader's own figures give at a 30-day month. With a letter of 69,230.77 the implied divisor is 26, and the page names 26.

P5 (expected miss, stated in advance). The reverse-solve is not unique. A round letter figure can be reproduced by more than one divisor and day pair, and a page that prints one pair as "the" answer would be claiming more than the arithmetic supports. The page must say it is one pair that produces the figure, not proof of what the employer did. If the unit ends without that sentence, the reverse-solve is a confident guess wearing a citation.

P6. The statement carries the divisor, the day count, the cap sentence and the reverse-solve finding, so a pasted statement cannot be read as agreeing with the letter when the page did not.

## What is not claimed

That a recovery is lawful, or that 30 or 26 is the right divisor. The page states the conventions, computes both, and names which one the letter's figure implies.

## Results, measured after the build

P1 held. At 60,000 for 60 days notice with 30 served and a 26-day divisor, the figure is Rs 69,230.77 and the spread line reads: "On a 30-day month the same 30 days comes to Rs 60,000.00. The difference is Rs 9,230.77, and the 26-day figure is the higher one. Thirty is not a rule; it is the divisor payroll most often uses."

P2 held. Notice typed as 2 months reads as 60 days, the figure is identical to P1's 30-day case, and the 30-day-month convention appears beside the control only while months are in use.

P3 held. "The recovery cannot exceed the salary for the whole notice period, which on these figures is Rs 1,38,461.54 for 60 days."

P4 held, in both directions. With the letter at 60,000 and a 30-day divisor the page says "The letter is right on the figures you typed: 30 days at 30 days in the month gives Rs 60,000.00 to the paisa." With a 26-day divisor it says the figure is what a 30-day month gives if the 30 days are right, or 26 days at a 26-day month if the divisor is right.

P5 held, and it is the sentence that keeps the reverse-solve honest: "More than one pair of assumptions can produce the same figure, so this is one pair that fits it, not proof of what your employer did. Ask which of the two they applied."

P6 held. The statement carries the divisor, the spread, the cap and the reverse finding.

Two defects found while writing the suite, neither in the page:
- Two assertions I first wrote expected the wrong solve. At a 26-day divisor with a 60,000 letter, the implied divisor at 30 days is 30, not 26: the letter is what a 30-day month gives. The assertion was corrected to the arithmetic rather than the arithmetic to the assertion.
- A local named `statement` collided with one already in the suite, which the module loader caught before any check ran.

Green at 66553f1f via rebuild-page.mjs np: build byte-identical with two builds agreeing, build-agg byte-identical, nav, np-page 50 checks, np-crosscheck 25 checks over 5,007 oracle cases with 0 differences, money-format 14 of 14, phone gate 15 of 57 with nothing regressed.

## Miss recorded, 16 December: the example spoke in the second person

Predicted: that the example state carried no first person, checked by searching the statement payload for my, I and
me. It passed. Missed: the same check one pronoun over. The body read "so this much is recovered from you" under a
header saying the figures were not the reader's settlement - a recovery asserted against a reader who had typed
nothing. The critic found it (9.5 to 9.0 on notice alone, and it is why gratuity scored higher: its comparison
sentence is neutral).

Fixed by making the voice an argument of the one function that composes the sentence, so the example and the reader's
own figures cannot drift apart, and by adding suite 128, which reads the real clipboard payload and fails in both
directions. Recorded here rather than quietly fixed: the check that passed was too narrow, which is the same defect
as the check that does not exist.
