# Pre-registration: leave balance reconciliation on a payslip

Written before any code for this tool exists. Nothing here is edited after measurement: if a prediction misses, the
miss stays in the table and the copy changes, not the prediction.

## The person, and what they do with it

Someone whose payslip shows a leave balance that does not look right - a day short, or a day too many - who cannot tell
which of the four figures is wrong: they paste the statement into the email to payroll.

## What the tool is, exactly

Inputs, all typed by the reader, in days and half days:

- the opening balance the payslip or the HR system shows
- the leave credited in the period
- the leave taken in the period
- the closing balance the payslip states

Figures shown:

1. **The closing balance the other three figures imply** = opening + credited − taken.
2. **Whether the set reconciles**, and if it does not, **the gap**, as a number of days.
3. **Four candidate corrections**, one per figure: what the opening would have to be, what the credited would have to
   be, what the taken would have to be, and what the closing would have to be for the other three to hold.

The page does **not** say which figure is wrong. One equation over four typed numbers cannot identify the culprit: any
one of them could be the one that is wrong, and the arithmetic cannot choose. What it can do is show the reader the
four corrections, because the reader has the payslip in front of them and knows which figure looks wrong to them. That
knowledge is theirs, not the page's.

## What it does not do

- It does not decide which figure is wrong, and it says so in those words.
- It does not decide the leave policy, the entitlement, or whether leave may be carried forward.
- It does not convert leave into money: that is leave encashment, a different page.
- It does not read the payslip.

## Predictions

| # | Prediction | Inputs it was computed from | Measured by | Measured |
| --- | --- | --- | --- | --- |
| P1 | Reconciles when 12 + 1.5 − 4 = 9.5 and the payslip says 9.5 | opening 12, credited 1.5, taken 4, closing 9.5 | lb-crosscheck case 1 | PASS - reconciles, implied closing 9.5 |
| P2 | A gap of 1.0 day when the payslip says 10.5 instead of 9.5 | as P1, closing 10.5 | lb-crosscheck case 2 | PASS - gap 1 day |
| P3 | The four corrections are 11.0, 2.5, 3.0 and 9.5 for that gap | as P2 | lb-crosscheck case 3 | MISS - the opening correction is 13, not the 11 this row named; see the note below |
| P4 | Half days are carried exactly, not rounded | opening 0.5, credited 0.5, taken 0, closing 1.0 | lb-crosscheck case 4 | PASS - half days reconcile exactly |
| P5 | A negative correction is shown as negative rather than floored at zero | opening 0, credited 0, taken 2, closing 1 | lb-crosscheck case 5 | PASS - -1 and -2 shown as negative |
| P6 | The page never names a culprit: the engine returns four corrections and no accused figure | every case | lb-crosscheck case 6 | PASS - four corrections, no accused figure |
| P7 | 0 differences against an independent implementation | 5,000 random cases, Decimal arithmetic | lb-oracle.py | PASS - 5,005 cases, 0 differences |
| P8 | Page under 60,000 B, no sideways scroll at 320, 393 and 900 | built page | lb-page.mjs + frames | not yet measured - page not built |

## Abandon condition

If the oracle and the engine disagree on any case and the disagreement is not a stated definition (the arithmetic of
one equation, tenths of a day, a negative correction), the page does not ship.

### P3 missed, and the miss stays here

P3 predicted that with a closing one day too high, the four corrections would be 11.0, 2.5, 3.0 and 9.5. The opening
correction is 13.0: 10.5 − 1.5 + 4. I wrote 11.0 by arithmetic done in my head on the wrong pair of figures, which is
the same failure as the gratuity tie and the loan schedule predictions - a row whose value I asserted instead of
computing. The corrected figure is asserted in the suite, and the assertion says in its own label that it differs from
the prediction, so the record cannot quietly become the corrected number.
