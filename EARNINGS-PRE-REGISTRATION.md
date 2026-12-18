# Pre-registration: earnings against the gross a payslip prints

Written before any code for this tool exists. Nothing here is edited after measurement: if a prediction misses, the
miss stays in the table and the copy changes, not the prediction.

## The person, and what they do with it

Someone whose payslip's earnings lines do not add up to the gross it prints - a basic, an allowance, some arrears - who
cannot tell which figure is wrong: they paste the statement into the email to payroll.

## What the tool is, exactly

Inputs, all typed by the reader: each earnings line with its label and amount, and the gross the payslip prints.

Figures shown:

1. **The total earnings** and **the gap** between it and the printed gross.
2. **The gross that would make the equation hold** = the total earnings, which is the one single-figure correction the
   equation supports because the gross stands alone on its side of it.
3. **A scenario per earnings line** - what that line would have to be if it alone carried the whole gap - never a
   correction.
4. **The count of lines that could carry the gap and those that could not**, which is arithmetic: a line would have to
   go negative to carry a gap larger than itself, so it is out.

## What it does not do

- It does not say which line is wrong, and with more than one line it says why it cannot narrow it.
- It does not recompute any statutory allowance or exemption: basic, HRA, allowances and arrears are typed as the
  payslip prints them.
- It does not compute deductions, the net, or take-home pay. This page closes the earnings side only.
- It does not decide whether an allowance is due, and it does not read the payslip.

## Predictions

| # | Prediction | Inputs it was computed from | Measured by | Measured |
| --- | --- | --- | --- | --- |
| P1 | Reconciles: 60,000 + 25,000 + 15,000 against a printed gross of 1,00,000 | three lines, gross 1,00,000 | eg-crosscheck case 1 | |
| P2 | A gap of 2,000 when the gross prints 1,02,000 | as P1, gross 1,02,000 | eg-crosscheck case 2 | |
| P3 | The gross correction is 1,00,000 for that gap | as P2 | eg-crosscheck case 3 | |
| P4 | Each line's scenario is its amount plus the gap | as P2 | eg-crosscheck case 4 | |
| P5 | A 1,500 line cannot carry a 2,000 gap once the gap turns negative against it | lines 60,000, 25,000, 1,500; gross 84,000 | eg-crosscheck case 5 | |
| P6 | Every line can carry a positive gap | as P2 | eg-crosscheck case 6 | |
| P7 | The engine returns no accused line | every case | eg-crosscheck case 7 | |
| P8 | 0 differences against an independent implementation | 5,000 random cases, Decimal arithmetic | eg-oracle.py | |
| P9 | Page under 60,000 B, no sideways scroll at 320, 393 and 900 | built page | eg-page.mjs + frames | |

## Abandon condition

If the oracle and the engine disagree on any case and the disagreement is not a stated definition (the sign of the
gap, the filter), the page does not ship.
