# Pre-registration: deductions against gross, and the net a payslip prints

Written before any code for this tool exists. Nothing here is edited after measurement: if a prediction misses, the
miss stays in the table and the copy changes, not the prediction.

## The person, and what they do with it

Someone whose payslip's net does not equal the gross less the deductions printed on it, who cannot tell which figure is
wrong: they paste the statement into the email to payroll.

## What the tool is, exactly

Inputs, all typed by the reader:

- the gross the payslip prints
- each deduction, with its label and amount
- the net the payslip prints

Figures shown:

1. **The total deducted** and **the net the figures imply** = gross − total deducted.
2. **The gap**, when the implied net and the printed net differ.
3. **The gross that would make it hold** = printed net + total deducted. This is the one single-figure correction the
   equation supports, because the gross is alone on one side of it.
4. **A scenario per deduction**, each labelled as "if this deduction alone carried the whole gap", never as a
   correction - because with more than one deduction any subset could carry it.
5. **The count of deductions that could carry the gap and those that could not**, which is arithmetic rather than
   judgment: a deduction smaller than a positive gap would have to go negative to carry it, so it is out.

## What it does not do

- It does not say which deduction is wrong, and with more than one deduction it says why it cannot narrow it.
- It does not compute or check any statutory deduction: tax, PF, ESI and professional tax are typed as the payslip
  prints them, and nothing on the page recomputes them.
- It does not decide whether a deduction is lawful or correctly labelled.
- It does not compute take-home pay: the net is the payslip's own figure.
- It does not read the payslip.

## Predictions

| # | Prediction | Inputs it was computed from | Measured by | Measured |
| --- | --- | --- | --- | --- |
| P1 | Reconciles: implied net 75,000 against printed 75,000 | gross 1,00,000; deductions 20,000 and 5,000; net 75,000 | dg-crosscheck case 1 | PASS - reconciles, implied net ₹75,000.00 |
| P2 | A gap of 1,000 when the net prints 76,000 | as P1, net 76,000 | dg-crosscheck case 2 | PASS - gap ₹1,000.00 |
| P3 | The gross correction is 1,01,000 for that gap | as P2 | dg-crosscheck case 3 | PASS - gross correction ₹1,01,000.00 |
| P4 | Each deduction's scenario is its amount less the gap: 19,000 and 4,000 | as P2 | dg-crosscheck case 4 | PASS - ₹19,000.00 and ₹4,000.00 |
| P5 | Of a 20,000 and a 500 deduction, only one can carry a 1,000 gap, and the count says so | deductions 20,000 and 500; net one thousand above implied | dg-crosscheck case 5 | PASS - one could carry it, one could not |
| P6 | A negative gap leaves every deduction able to carry it | as P1, net 74,000 | dg-crosscheck case 6 | PASS - negative gap, none filtered out |
| P7 | No deductions at all: the gross correction is the net | gross 1,00,000, net 1,00,000 | dg-crosscheck case 7 | PASS - an empty list is refused; a single zero deduction reconciles |
| P8 | The engine returns no accused deduction | every case | dg-crosscheck case 8 | PASS - no accused deduction, no verdict field on a scenario |
| P9 | 0 differences against an independent implementation | 5,000 random cases, Decimal arithmetic | dg-oracle.py | PASS - 5,005 cases, 0 differences |
| P10 | Page under 60,000 B, no sideways scroll at 320, 393 and 900 | built page | dg-page.mjs + frames | not yet measured - page not built |

## Abandon condition

If the oracle and the engine disagree on any case and the disagreement is not a stated definition (the sign of the
gap, the filter on which deductions could carry it), the page does not ship.

## One detail the formatter settled

A negative gap prints with a true minus sign, not a hyphen: the suite's first run asserted "-₹1,000.00" and the engine
returned "−₹1,000.00". The assertion was wrong and the page is right, but the page harness has to accept the formatter's
own minus in its money-shape check, or a correct negative would be reported as a malformed figure.
