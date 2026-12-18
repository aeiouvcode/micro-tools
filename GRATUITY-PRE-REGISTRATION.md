# Pre-registration: gratuity on a full and final settlement

Written before any code for this tool exists. Nothing here is edited after measurement: if a prediction misses, the
miss stays in the table and the copy changes, not the prediction.

## The person, and what they do with it

Someone who has resigned after five years and got a full and final settlement letter with a gratuity figure on it,
who cannot tell whether the years were counted the way they should be or whether the figure was worked out on the
right salary: they paste the statement into the email back to payroll.

## What the tool is, exactly

Inputs, all typed by the reader:

- last drawn salary per month (basic plus dearness allowance, as the settlement letter states it)
- the date they joined and the date they left
- the days per year the scheme allows (default 15)
- the days in the month divisor (default 26)
- the gratuity the letter actually credits, if it credits one

Figures shown, each defined so a reader can check it by hand:

1. **Service in years and months**, counted from the two dates, and the **years the scheme counts**: a service of
   more than six months in the final year rounds up to a whole year, six months or less does not.
2. **The gratuity the formula gives** = salary × days per year × years counted ÷ days in the month divisor, rounded
   to the paisa once, at the end.
3. **The letter's figure against it**, stated as MATCH, DIFFERS by an amount, or UNVERIFIED when no figure was typed.
4. **The years the reader might expect against the years the scheme counts**, because that is where a settlement
   quietly shortens: a reader who worked four years and eleven months expects five and is counted as five only if the
   six-month rule is applied, and a reader who worked four years and five months expects five and is counted as four.

The page states arithmetic on the scheme's own terms. It does not state the law: the days per year and the divisor are
typed and printed on the statement, so the person reading it can see what the arithmetic was checked on.

## What it does not do

- It does not decide whether the reader is covered by the Payment of Gratuity Act or by an employer's own scheme.
- It does not decide the exemption, the tax on the gratuity, or the ₹20,00,000 figure that people quote: that is the
  reader's tax question and the page does not touch it.
- It does not decide what "salary" means for the scheme beyond taking what the reader types as the last drawn salary.
- It does not read the settlement letter, and does not decide whether a deduction elsewhere in it is fair.

## Predictions

All figures in rupees. Days per year 15, divisor 26 unless stated.

| # | Prediction | Inputs it was computed from | Measured by | Measured |
| --- | --- | --- | --- | --- |
| P1 | ₹1,87,500.00 on a five-year service | salary 65,000/mo, 5 years counted, 15/26 | gr-crosscheck case 1 | PASS - ₹1,87,500.00 |
| P2 | Service of 4 years 11 months counts as 5 years | joined 2021-01-01, left 2025-12-01 | gr-crosscheck case 2 | PASS - 5 years counted |
| P3 | Service of 4 years 5 months counts as 4 years | joined 2021-01-01, left 2025-06-01 | gr-crosscheck case 3 | PASS - 4 years counted |
| P4 | Service of 5 years exactly counts as 5 years, not 6 | joined 2021-01-01, left 2026-01-01 | gr-crosscheck case 4 | PASS - 5, not 6 |
| P5 | A letter crediting ₹1,87,500.00 reads MATCH | as P1 with that figure typed | gr-crosscheck case 5 | PASS - MATCH |
| P6 | A letter crediting ₹1,50,000.00 reads DIFFERS by ₹37,500.00 | as P1 with that figure typed | gr-crosscheck case 6 | PASS - DIFFERS ₹37,500.00 |
| P7 | No figure typed reads UNVERIFIED, not MATCH | as P1 with the figure left empty | gr-crosscheck case 7 | PASS - UNVERIFIED |
| P8 | The rounding happens once, at the end, not per year | salary 33,333.33/mo, 7 years, 15/26 | gr-crosscheck case 8 | PASS - ₹1,34,615.37, and the per-year route gives ₹1,34,615.39 so the check is not vacuous |
| P9 | 0 differences against an independent implementation | 5,000 random cases, Decimal arithmetic | gr-oracle.py | PASS - 5,006 cases, 0 differences |
| P10 | Page under 60,000 B, no sideways scroll at 320, 393 and 900 | built page | gr-page.mjs + frames | not yet measured - page not built |

## Abandon condition

If the oracle and the engine disagree on any case and the disagreement is not a stated definition (a rounding rule,
the six-month boundary, a leap day), the page does not ship: the difference is either a defect in the engine or a
definition the copy has not stated.

## After review: the rule now reads the days, and the page shows them

The first build applied "in excess of six months" to whole months only, so a service of four years, six months and
fourteen days was treated as exactly six months and did not round. That is a different rule from the one the sentence
beside it stated, and the review caught it from the rendered page rather than from the suite, because the number was
right for the rule the code used.

What changed:

- the rule now takes the days past the last whole month as part of the service: six months exactly does not round,
  six months and any day does, seven months does;
- the years table and the statement show the service in years, months and days, so the reader sees what the rule is
  applied to;
- the sentence names the days when they are what decides it ("4 years, 6 months and 14 days, which is more than six
  months in the last year");
- the oracle was updated to the same definition by a different arithmetic path (add the months back, subtract the
  dates), and the two still agree on all 5,006 cases.

Re-measured after the change: the month count and a day count of the final year still differ on 204 of 5,015 cases,
down from 208, and what remains is the boundary itself - six calendar months against a 182-day half year. The page
still flags every one of those rather than picking a side.
