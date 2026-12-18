# Pre-registration: notice period recovery on a settlement

Written before any code for this tool exists. Nothing here is edited after measurement: if a prediction misses, the
miss stays in the table and the copy changes, not the prediction.

## The person, and what they do with it

Someone who resigned and did not work out the full notice, whose full and final settlement recovers salary in lieu of
notice, and who cannot tell whether the recovery is the right number of days at the right daily rate: they paste the
statement into the email back to payroll.

## What the tool is, exactly

Inputs, all typed by the reader:

- the salary the recovery is worked out on, per month
- the notice period the contract asks for, in days
- the notice actually served, in days
- the days in the month divisor the employer uses (typed: 30, 26, or whatever the letter states)
- the recovery the letter actually states, if it states one

Figures shown:

1. **Days short or in excess** = notice required − notice served. Positive means a shortfall, negative means more was
   served than the contract asked for.
2. **The recovery** = daily rate × days short, where the daily rate is the monthly salary divided by the divisor the
   reader typed. One rounding, at the end.
3. **Direction, stated in words rather than implied by a sign**: "recovered from you", "nothing to recover", or "you
   served more notice than the contract asks for, so there is nothing to recover and this page does not work out what
   the employer owes you for the excess".
4. **The letter's figure against it**, as MATCH, DIFFERS by an amount, or UNVERIFIED when none was typed.

The divisor is typed and printed on the statement. The notice period is typed and printed. Neither is derived from a
constant in this repository: a derived statutory figure that drifts with our own number would be a tautology rather
than a check.

## What it does not do

- It does not decide whether the notice period is enforceable, whether the employer waived it, or whether garden leave
  counts as served. Those are the contract's and the reader's question.
- It does not decide the divisor, or what counts as salary for this purpose beyond what the reader types.
- It does not work out what an employer owes for notice served beyond the contract, and says so rather than showing a
  negative recovery.
- It does not compute leave encashment, gratuity or tax, and it does not read the settlement letter.

## Predictions

| # | Prediction | Inputs it was computed from | Measured by | Measured |
| --- | --- | --- | --- | --- |
| P1 | Recovery ₹60,000.00, direction recovered from the reader | salary 60,000/mo, notice 60 days, served 30 days, divisor 30 | np-crosscheck case 1 | PASS - ₹60,000.00, direction RECOVER |
| P2 | Nothing to recover, and no figure shown | as P1, served 60 days | np-crosscheck case 2 | PASS - ₹0.00, direction NOTHING |
| P3 | Served 75 days: no recovery, excess 15 days stated, no money for the excess | as P1, served 75 days | np-crosscheck case 3 | PASS - excess 15 days, no money, refusal stated |
| P4 | The same salary and days at divisor 26 give ₹69,230.77, and the statement prints which divisor was used | as P1, divisor 26 | np-crosscheck case 4 | PASS - ₹69,230.77, divisor printed |
| P5 | A letter stating ₹60,000.00 reads MATCH | as P1 with that figure typed | np-crosscheck case 5 | PASS - MATCH |
| P6 | A letter stating ₹50,000.00 reads DIFFERS by ₹10,000.00 | as P1 with that figure typed | np-crosscheck case 6 | PASS - DIFFERS ₹10,000.00 |
| P7 | No letter figure reads UNVERIFIED, not MATCH | as P1 with the figure empty | np-crosscheck case 7 | PASS - UNVERIFIED |
| P8 | Recovery never exceeds the value of the full notice period | served 0 days, notice 60 days | np-crosscheck case 8 | PASS - ₹1,20,000.00, capped at the notice period |
| P9 | 0 differences against an independent implementation | 5,000 random cases, Decimal arithmetic | np-oracle.py | PASS - 5,007 cases, 0 differences |
| P10 | Page under 60,000 B, no sideways scroll at 320, 393 and 900 | built page | np-page.mjs + frames | PASS - 22,534 B, no sideways scroll at 320, 393 or 900 |

## Abandon condition

If the oracle and the engine disagree on any case and the disagreement is not a stated definition (one rounding at the
end, the cap at the full notice period, the direction at zero), the page does not ship.
