# Pre-registration: leave without pay on a payslip

Written before any code for this tool exists. Nothing here is edited after measurement: if a prediction misses, the
miss stays in the table and the copy changes, not the prediction.

## The person, and what they do with it

Someone whose payslip shows a deduction for days without pay, who cannot tell whether the days or the daily rate are
right: they paste the statement into the email to payroll, or keep it as the record of what they asked.

## What the tool is, exactly

Inputs, all typed by the reader:

- the salary the deduction is worked out on, per month
- the days without pay, in days and half days
- the divisor the payslip uses for a day's pay (30, 26, or the month's own days)
- the deduction the payslip states, if it states one

Figures shown:

1. **The deduction** = salary × days without pay ÷ divisor, with one rounding at the end.
2. **The pay for the month after the deduction** = salary − deduction, which is arithmetic on the two figures above and
   nothing else. It is not a take-home figure and the page says so.
3. **The payslip's figure against it**, as MATCH, DIFFERS by an amount, or UNVERIFIED when none was typed.
4. **The divisor, printed on the statement**, because the same three days cost different amounts on a 30-day and a
   31-day divisor and the reader needs to see which one was applied.

## What it does not do

- It does not compute take-home pay. Income tax rates change by year, a static page cannot know when, and a figure
  built on last year's slabs is confidently wrong about the number a person most wants. The page stops at pay after the
  deduction.
- It does not recompute PF, ESI or professional tax. Those are statutory rates and they stay outside the answer; the
  payslip's own figures are what the reader types.
- It does not decide whether the days without pay were justified, or whether the leave was applied for.
- It does not read the payslip.

## Predictions

| # | Prediction | Inputs it was computed from | Measured by | Measured |
| --- | --- | --- | --- | --- |
| P1 | ₹6,000.00 deducted | salary 60,000/mo, 3 days, divisor 30 | lop-crosscheck case 1 | PASS - ₹6,000.00 |
| P2 | ₹5,806.45 on the same 3 days at divisor 31 | as P1, divisor 31 | lop-crosscheck case 2 | PASS - ₹5,806.45 |
| P3 | Pay after the deduction is ₹54,000.00 | as P1 | lop-crosscheck case 3 | PASS - ₹54,000.00 |
| P4 | A payslip stating ₹6,000.00 reads MATCH | as P1 with that figure typed | lop-crosscheck case 4 | PASS - MATCH |
| P5 | A payslip stating ₹5,500.00 reads DIFFERS by ₹500.00 | as P1 with that figure typed | lop-crosscheck case 5 | PASS - DIFFERS ₹500.00 |
| P6 | No payslip figure reads UNVERIFIED, not MATCH | as P1 with the figure empty | lop-crosscheck case 6 | PASS - UNVERIFIED |
| P7 | Zero days deducts nothing and says so | as P1, 0 days | lop-crosscheck case 7 | PASS - ₹0.00, pay unchanged |
| P8 | A half day is priced, not rounded to a whole one | as P1, 0.5 days | lop-crosscheck case 8 | PASS - ₹1,000.00, half a day carried |
| P9 | One rounding at the end | salary 41,666.67/mo, 1 day, divisor 26 | lop-crosscheck case 9 | PASS - ₹1,602.56 |
| P10 | 0 differences against an independent implementation | 5,000 random cases, Decimal arithmetic | lop-oracle.py | PASS - 5,007 cases, 0 differences |
| P11 | Page under 60,000 B, no sideways scroll at 320, 393 and 900 | built page | lop-page.mjs + frames | PASS - 21,121 B, no sideways scroll at 320, 393 or 900 |

## Abandon condition

If the oracle and the engine disagree on any case and the disagreement is not a stated definition (one rounding at the
end, the zero case, half days), the page does not ship.
