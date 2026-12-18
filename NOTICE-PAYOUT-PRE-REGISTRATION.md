# Pre-registration: notice pay owed to the employee

Written before any code for this tool exists. Nothing here is edited after measurement: if a prediction misses, the
miss stays in the table and the copy changes, not the prediction.

## The person, and what they do with it

Someone whose employment ended with notice the employer did not work out - a termination with immediate effect, or a
resignation where the employer released them early - who is owed pay for the notice period that was not served and
cannot tell what it comes to: they paste the statement into the email to payroll.

## What the tool is, exactly

Inputs, all typed by the reader:

- the salary the notice pay is worked out on, per month
- the notice period the contract asks for, in days
- the days actually served, in days and half days
- the divisor the letter uses for a day's pay
- the notice pay the letter credits, if it credits one

Figures shown:

1. **Days owed** = notice required − days served, and never below zero.
2. **The notice pay** = salary × days owed ÷ divisor, with one rounding at the end.
3. **The direction, in words**: "owed to you", "nothing is due", or "you served more notice than the contract asks
   for, so there is no notice pay: the extra days are ordinary salary and this page does not price them".
4. **The letter's figure against it**, as MATCH, DIFFERS by an amount, or UNVERIFIED.

The divisor is typed and printed. Nothing statutory is derived, and no tax is computed.

## What it does not do

- It does not compute take-home pay, or the tax on a termination payment. Whether a payment is taxable depends on the
  scheme and the reason for termination, and that is the reader's tax question.
- It does not decide whether the termination was lawful, whether notice could be paid in lieu, or whether garden leave
  counts as served.
- It does not price days served beyond the notice period: those are ordinary salary for days worked, which is a
  different question.
- It does not read the letter.

## Predictions

| # | Prediction | Inputs it was computed from | Measured by | Measured |
| --- | --- | --- | --- | --- |
| P1 | ₹60,000.00 owed on 30 days unserved | salary 60,000/mo, notice 60 days, served 30, divisor 30 | npo-crosscheck case 1 | PASS - ₹60,000.00 |
| P2 | ₹69,230.77 on the same days at divisor 26 | as P1, divisor 26 | npo-crosscheck case 2 | PASS - ₹69,230.77 |
| P3 | Nothing due when the full notice was served | as P1, served 60 | npo-crosscheck case 3 | PASS - ₹0.00, nothing due |
| P4 | Served 75 days: no notice pay, and the excess stated as 15 days | as P1, served 75 | npo-crosscheck case 4 | PASS - excess 15 days, not priced |
| P5 | A letter crediting ₹60,000.00 reads MATCH | as P1 with that figure typed | npo-crosscheck case 5 | PASS - MATCH |
| P6 | A letter crediting ₹55,000.00 reads DIFFERS by ₹5,000.00 | as P1 with that figure typed | npo-crosscheck case 6 | PASS - DIFFERS ₹5,000.00 |
| P7 | No letter figure reads UNVERIFIED, not MATCH | as P1 with the figure empty | npo-crosscheck case 7 | PASS - UNVERIFIED |
| P8 | A half day served reduces the days owed by half | as P1, served 30.5 | npo-crosscheck case 8 | PASS - ₹59,000.00 |
| P9 | 0 differences against an independent implementation | 5,000 random cases, Decimal arithmetic | npo-oracle.py | PASS - 5,007 cases, 0 differences |
| P10 | Page under 60,000 B, no sideways scroll at 320, 393 and 900 | built page | npo-page.mjs + frames | PASS - 23,059 B, no sideways scroll at 320, 393 or 900 |

## Abandon condition

If the oracle and the engine disagree on any case and the disagreement is not a stated definition (one rounding at the
end, the floor at zero, the direction at zero), the page does not ship.

## The defect the first build had, caught by the suite before the page existed

The engine reused the divisor validator for the notice period, and that validator refuses anything above 31 days. A
contract asking for sixty days therefore produced no answer at all: the crosscheck's first case returned null and the
assertion failed on a null rather than on a wrong figure. The validator now takes 0 to 366 days, with a comment saying
why a bound written for divisors silently refuses a notice period. The page did not exist when this was caught, which is
the order the lane wants: the oracle and the named cases before the page.
