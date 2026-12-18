# Pre-registration: pay for a part month on a payslip

Written before any code for this tool exists. Nothing here is edited after measurement: if a prediction misses, the
miss stays in the table and the copy changes, not the prediction.

## The person, and what they do with it

Someone who joined in the middle of a month - or left in one - whose first or last payslip pays a part month, and who
cannot tell whether the days and the daily rate are right: they paste the statement into the email to payroll.

## What the tool is, exactly

Inputs, all typed by the reader:

- the monthly salary
- the days in that calendar month, as the payslip's month has them (28 to 31)
- the days paid, from the payslip
- the divisor the payslip uses for a day's pay (30, the calendar month's days, or 26)
- the part-month pay the payslip states, if it states one

Figures shown:

1. **The part-month pay** = salary × days paid ÷ divisor, with one rounding at the end.
2. **The same month pro-rated on its own calendar days**, computed beside it, because a payslip that pays a part month
   on a 30-day divisor and a month that has 31 days disagree and the reader should see both.
3. **The payslip's figure against the first**, as MATCH, DIFFERS by an amount, or UNVERIFIED.
4. **The divisor, printed on the statement.**

## What it does not do

- It does not compute take-home pay, or any tax, PF, ESI or professional tax.
- It does not decide whether the days paid are the right days: it takes the payslip's own figure for those.
- It does not decide whether a joining or leaving date was correctly applied, and it does not read the payslip.
- It does not treat the two readings as one: where they differ it shows both and says which one the payslip matched.

## Predictions

| # | Prediction | Inputs it was computed from | Measured by | Measured |
| --- | --- | --- | --- | --- |
| P1 | ₹36,000.00 for 18 of 30 days at 60,000 a month | salary 60,000, days paid 18, divisor 30, month 30 days | pm-crosscheck case 1 | PASS - ₹36,000.00 |
| P2 | The calendar-day reading on a 31-day month differs from the 30-day one and both are shown | salary 60,000, 18 days paid, divisor 30, month 31 days | pm-crosscheck case 2 | PASS - ₹36,000.00 against ₹34,838.71, both shown |
| P3 | ₹34,838.71 for 18 of 31 days at the calendar divisor | salary 60,000, 18 days paid, divisor 31, month 31 | pm-crosscheck case 3 | PASS - ₹34,838.71 |
| P4 | A payslip stating ₹36,000.00 reads MATCH | as P1 with that figure | pm-crosscheck case 4 | PASS - MATCH |
| P5 | A payslip stating ₹35,000.00 reads DIFFERS by ₹1,000.00 | as P1 with that figure | pm-crosscheck case 5 | PASS - DIFFERS ₹1,000.00 |
| P6 | No payslip figure reads UNVERIFIED, not MATCH | as P1 with the figure empty | pm-crosscheck case 6 | PASS - UNVERIFIED |
| P7 | Zero days paid pays nothing and says so | as P1, 0 days | pm-crosscheck case 7 | PASS - ₹0.00 |
| P8 | More days paid than the month holds is refused | as P1, 35 days | pm-crosscheck case 8 | PASS - refused (null, and the check asserts a valid case returns an answer) |
| P9 | One rounding at the end | salary 41,666.67, 7 days, divisor 26 | pm-crosscheck case 9 | PASS - ₹11,217.95 |
| P10 | 0 differences against an independent implementation | 5,000 random cases, Decimal arithmetic | pm-oracle.py | PASS - 5,007 cases, 0 differences |
| P11 | Page under 60,000 B, no sideways scroll at 320, 393 and 900 | built page | pm-page.mjs + frames | not yet measured - page not built |

## Abandon condition

If the oracle and the engine disagree on any case and the disagreement is not a stated definition (one rounding at the
end, the two readings, the zero case), the page does not ship.

## The lesson from the notice-pay defect, applied here before it could recur

The notice-pay engine's first build returned null for a sixty-day notice period because two different quantities shared
one validator. The assertion failed on a null rather than on a wrong figure, which is how it was caught - and a
crosscheck that treated "no answer" as "nothing to check" would have passed it through to the page.

This tool's crosscheck therefore asserts both directions of that distinction: that the case which must be refused
returns null (P8), and that a valid case returns an answer rather than null. A bound that is too tight and a bound that
is too loose both fail, and neither can hide behind an absent value.
