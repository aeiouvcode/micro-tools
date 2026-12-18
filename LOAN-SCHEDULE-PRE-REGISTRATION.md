# Pre-registration: check a loan repayment schedule's interest

Written before the page exists, 13 December 2026. Nothing below is edited after measurement; if a
prediction misses, the miss stays in this table and the copy changes, not the prediction.

## The person, and what they do with it

Someone who has just been sent a repayment schedule by their bank - a home loan, a car loan, a personal
loan - and is about to claim the interest, or has simply noticed that the number on it does not look like
the one they expected. They cannot do 240 rows of reducing-balance arithmetic on a phone, and the bank's
figure is the only one they have.

What they do with the output: read one sentence that says whether the year's interest follows from their
own principal, rate and EMI, and forward a short paragraph to the bank naming both figures if it does not.

**Why this is not a utility.** The figure is arithmetic nobody does by hand, the error is plausible (a
schedule is generated once and rarely re-derived), and being wrong costs them money they would otherwise
claim. It is a document they were sent, which is what the front door is for.

## What the tool is, exactly

Inputs: the loan amount, the annual rate, the term in months, the EMI the schedule charges, and the
interest the schedule states for one year.

The page rebuilds the schedule from **the reader's own EMI**, not from an EMI it computes. That is
deliberate: it means the check tests the bank's schedule against itself and against the stated rate,
and an error in either the EMI or the interest shows up as a disagreement rather than being absorbed by
a recomputed payment.

- Each month's interest is the opening balance times the annual rate divided by twelve hundred.
- Each month's principal is the EMI less that interest.
- The closing balance is the opening balance less that principal, except in the last month, where the
  principal is whatever balance is left.
- A year's interest is the sum of the interest over that year's months, with the last year short if the
  term does not divide by twelve.
- The schedule is stated to close: if the EMI does not clear the loan within the term, the page says so
  and names the balance left, because a schedule that does not close is a wrong schedule whatever the
  interest adds to.

The tolerance is the house rule: a difference inside one rupee is the rounding of the schedule, and the
page says so in words rather than comparing silently.

## What it does not do

- It does not decide whether the rate is the one the reader agreed to, whether a floating rate was reset
  correctly, or whether a charge on the schedule is lawful. It states arithmetic.
- It does not read a PDF. The figures are typed.

## Predictions

Every number below was computed here in exact `fractions.Fraction` before the page was written.

Every prediction names what it was computed from. A figure quoted without its inputs cannot be attributed when
it misses: P1 and P2 below were computed from the exact EMI while the page rebuilds from the EMI the reader is
charged, and without an inputs column that took archaeology to establish.

| # | Prediction | Inputs it was computed from | Measured |
| --- | --- | --- | --- |
| P1 | 25,00,000 at 8.6% over 240 months with an EMI of 21,854.07: year 1 interest is 2,13,092.39, year 10 is 1,55,950.73, year 20 is 11,818.59 | exact Fraction EMI on 25,00,000 at 8.6% over 240 months, not the rounded EMI | **MISSED, in part.** Year 1 hit to the paisa. Year 10 came out 1,55,950.71 and year 20 11,818.53. The cause is mine, not the engine's: I computed the prediction from the exact EMI and the page deliberately rebuilds from the EMI the reader is charged, which is 21,854.07. A schedule built on a rounded EMI carries a few paise less interest over twenty years. The prediction should have said which EMI it assumed. |
| P2 | The same loan's total interest over the term is 27,44,976.53, which is the EMI times 240 less the principal to the paisa | the same exact EMI, 240 months | **MISSED, same cause.** With the schedule's EMI the total is 27,44,976.30. The identity holds exactly; the input EMI differs. |
| P3 | An EMI one rupee lower than the schedule's leaves a balance outstanding after 240 months, and the page says the schedule does not close rather than reporting a MATCH | EMI 21,853.07, one rupee below the schedule at 21,854.07 | **HELD, after the first engine failed it.** The first version gave the last month whatever balance was left, which closes every schedule by construction and reported MATCH on an EMI one rupee short. Fixed before any page was written: the EMI is applied in every month and the closing balance is whatever remains. One rupee lower now leaves 634.22 outstanding and reads does-not-close. |
| P4 | 8,00,000 at 9.25% over 60 months: year 1 interest 68,499.01, year 2 55,762.84 | exact Fraction EMI on 8,00,000 at 9.25% over 60 months | **HELD**, both to the paisa, and the total interest 2,02,235.10 against 2,02,235.12 predicted on the exact EMI - the same rounding as P1. |
| P5 | The page's engine and an independent `Fraction` oracle agree on 5,000 generated loans at every year boundary, to the paisa, with 0 differences | 5,000 generated loans, principal 50,000 to 2,00,00,000, rate 5 to 16 per cent, terms 12 to 360 months, seed 20261213 | **HELD.** 5,000 loans, 59,022 year boundaries, the closing balance, the final payment and the total interest all equal within a paisa. The oracle was written from the definitions, not ported. |
| P6 | A stated interest exactly one rupee away from the arithmetic reads MATCH with the tolerance stated in words; five rupees away reads DIFFERS naming both figures and the difference | 25,00,000 at 8.6% over 240 months, EMI 21,854.07, year 1 | **HELD.** 2,13,093.39 reads MATCH with the one-rupee sentence in the meta; 2,13,097.39 reads DIFFERS naming 2,13,097.39, 2,13,092.39 and 5.00 with its direction, and hands over a letter naming both. Asserted in tests/ls-page.mjs. |
| P7 | The page is under 90 KB, makes no request off its own origin, and renders at 320 px without sideways scroll | the page as built, at 320, 393 and 900 px | **HELD.** 35,326 B, zero requests off its own origin (no-external, 45 pages), and no sideways scroll at 320, 393 or 900. |
| P8 | A term that is not a whole number of years makes the last year short, and the page names the months it summed rather than dividing by twelve | a 60-month term asked for year 5 | **HELD in the engine**: a 60-month loan asked for year 5 reports 12 months, months 49 to 60. The page copy is not written yet. |

## Abandon condition

If the independent oracle cannot reproduce the engine on the 5,000 generated loans, the page is abandoned
rather than shipped with a narrower test. An oracle that disagrees is either a defect or a definition the
page has not stated, and both are worth more than a page.
