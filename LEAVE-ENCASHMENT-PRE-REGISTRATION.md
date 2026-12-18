# Pre-registration: leave encashment on a settlement

Written before any code for this tool exists. Nothing here is edited after measurement: if a prediction misses, the
miss stays in the table and the copy changes, not the prediction.

## The person, and what they do with it

Someone who resigned with unused leave, whose settlement encashes some of it, and who cannot tell whether the days
encashed are the days they had or whether the daily rate is the one their salary implies: they paste the statement
into the email back to payroll.

## What the tool is, exactly

Inputs, all typed by the reader:

- the leave balance in days, as the reader's own record or the letter states it
- the days the letter encashes
- the salary the encashment is worked out on, per month
- the days in the month divisor the letter uses
- the most days the policy allows to be encashed, if it caps them
- the amount the letter credits, if it credits one

Figures shown:

1. **Days encashable** = the balance, capped by the policy maximum when the reader types one.
2. **Days beyond the cap**, stated as a number when the balance is larger than the cap, because those are days the
   reader keeps rather than days they lose silently.
3. **The encashment** = days encashed × (salary ÷ divisor), with one rounding at the end.
4. **The letter's figure against it**, as MATCH, DIFFERS by an amount, or UNVERIFIED when none was typed.

The divisor, the salary basis and the cap are typed and printed on the statement. None is derived here.

## What it does not do

- It does not decide whether leave is encashable at all, or what the policy says beyond the cap the reader types.
- It does not decide the tax treatment of encashment. Whether it is taxed depends on why the employment ended, and
  that is the reader's tax question: this page does not touch it.
- It does not decide what counts as salary for encashment beyond what the reader types.
- It does not compute gratuity, notice recovery or the final net, and it does not read the settlement letter.

## Predictions

| # | Prediction | Inputs it was computed from | Measured by | Measured |
| --- | --- | --- | --- | --- |
| P1 | ₹33,333.33 on 20 days | salary 50,000/mo, 20 days, divisor 30, no cap | le-crosscheck case 1 | PASS - ₹33,333.33 |
| P2 | ₹38,461.54 on the same 20 days at divisor 26 | as P1, divisor 26 | le-crosscheck case 2 | PASS - ₹38,461.54 |
| P3 | A cap of 15 days on a balance of 30 encashes 15 days and states 15 days beyond the cap | as P1, balance 30, cap 15 | le-crosscheck case 3 | PASS - 15 encashable, 15 beyond the cap, ₹25,000.00 |
| P4 | ₹0.00 and nothing encashed on a zero balance | as P1, balance 0 | le-crosscheck case 4 | PASS - ₹0.00 |
| P5 | A letter crediting ₹33,333.33 reads MATCH | as P1 with that figure typed | le-crosscheck case 5 | PASS - MATCH |
| P6 | A letter crediting ₹30,000.00 reads DIFFERS by ₹3,333.33 | as P1 with that figure typed | le-crosscheck case 6 | PASS - DIFFERS ₹3,333.33 |
| P7 | No letter figure reads UNVERIFIED, not MATCH | as P1 with the figure empty | le-crosscheck case 7 | PASS - UNVERIFIED |
| P8 | One rounding at the end, not per day | salary 41,666.67/mo, 7 days, divisor 30 | le-crosscheck case 8 | PASS - ₹9,722.22, one rounding at the end |
| P9 | 0 differences against an independent implementation | 5,000 random cases, Decimal arithmetic | le-oracle.py | PASS - 5,007 cases, 0 differences |
| P10 | Page under 60,000 B, no sideways scroll at 320, 393 and 900 | built page | le-page.mjs + frames | PASS - 23,530 B, no sideways scroll at 320, 393 or 900 |

## Abandon condition

If the oracle and the engine disagree on any case and the disagreement is not a stated definition (one rounding at the
end, the cap, the zero case), the page does not ship.
