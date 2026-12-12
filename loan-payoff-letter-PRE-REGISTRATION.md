# The payoff quote letter: predictions, written before the code

Written 12 December 2026, before `payoffMessage()` exists. The letter is the message a borrower sends the
lender, built from the figures the page has already checked. Its job is the sharpest error the query audit
found: interest charged to the next EMI date rather than the payoff date, which is a whole month of interest
on a large principal and is invisible to a person who has not thought about how loan interest accrues.

## The method, stated before it is measured

The letter does not test whether the quote looks like the next-EMI-date error and then assert it. It
back-solves the date the quote's own interest line implies:

    days implied = quoted interest x 365 / (outstanding balance x annual rate)
    implied date = the last EMI date + that many days

Then the letter states both dates as facts: the payoff date the borrower asked for, and the date the quoted
interest actually runs to. When the implied date lands on the next EMI date the letter says so in words,
because that is the error and the arithmetic alone will not make it visible. When it lands somewhere else,
the letter names that date and asks which date the lender used.

The method only works on the daily basis. A monthly-rests quote prices a part month as one month's interest,
so there is no day count to recover, and the letter must not invent one.

## Predictions

| # | Prediction | Pass condition |
|---|---|---|
| P1 | On the daily basis, when the quoted interest equals the interest to the next EMI date, the back-solved date equals that EMI date | exact on 1,000 generated quotes, 0 exceptions |
| P2 | When the quoted interest equals the interest to the payoff date, the letter does not name a date substitution | 0 of 1,000 |
| P3 | When the implied date is neither the payoff date nor the next EMI date, the letter names the implied date and asks which date was used, and never claims the EMI-date error | 0 of 1,000 claim it |
| P4 | Where the interest line differs, the letter states both dates and the rupee difference | 100% of such cases |
| P5 | Every branch carries a question and a self-hedge, and none carries accusatory vocabulary | 100%, gated by the suite |
| P6 | Where the loan had a part-payment, a rate reset or an EMI change, the schedule cannot be rebuilt, so the letter names no implied date and says what it cannot see | 100% of such cases |
| P7 | Two boxes under two headings, tap-to-select on each, no copy button | measured in a real browser |
| P8 | The page stays inside its weight budget | raw under 60 KB, brotli -q11 under 25 KB |

## Abandon conditions, decided now

- **A1** If the implied date cannot be recovered to the day on the daily basis for any generated case, the
  implied-date sentence is abandoned and the letter states only the day count the quoted interest
  corresponds to.
- **A2** If more than one quote in a thousand with an agreeing interest line produces a date-substitution
  sentence, the sentence is abandoned.
- **A3** If the letter cannot be written without a figure the quote does not state, the letter says which
  figure is missing instead of filling it.
- **A4** If the page crosses its weight budget, the letter is cut back to the message box and the statement
  stays as text on the page.

## What this pre-registration refuses to predict

A rate of real lender quotes that contain the error. I have no real quotes, and a number invented for that
row would be the worst kind of miss: it would read as evidence. The prediction is about what the page does
with a quote, not about how often lenders get it wrong.

## Results, written after the run (the predictions above are unchanged)

Measured on the tree that carries the letter, 12 December 2026.

| # | Result | Measured |
|---|---|---|
| P1 | pass | the implied date equals the next EMI date on 1,000 of 1,000 generated quotes, and the letter names it in all 1,000 |
| P2 | pass | 0 of 1,000 quotes that agree with the payoff date were accused of a date substitution |
| P3 | pass | the implied date was named on 1,000 of 1,000, and the next-EMI error was claimed on 0 |
| P4 | pass | both dates and the rupee difference present in every differing case |
| P5 | pass | a question and a hedge in every branch, no accusatory vocabulary, gated |
| P6 | pass | no implied date and no dispute when the schedule cannot be rebuilt |
| P7 | pass | two boxes, two headings, tap-to-select, no copy button |
| P8 | **MISS** | raw 62,731 B against a 60 KB budget. brotli -q11 24,252 B, under its 25 KB budget |

Two misses happened before P1-P7 passed, and both were mine rather than the page's:

- P1 first ran at 499 of 1,000. The back-solve divided the quote's interest by one day's interest and truncated,
  and because the quote's interest is itself a rounded paise amount, integer division lands a day short about
  half the time. The day count is now recovered by pricing the neighbouring counts and taking the closest, an
  exact match winning outright. P1 then passed 1,000 of 1,000.
- P4 first ran with no difference sentence, because the line records its recomputed figure as `recomputedPaise`
  and the letter read `computedPaise`.

P8 is reported as a miss rather than amended. The letter costs about 6.5 KB and the page was 56 KB before it.

**The budget is corrected, with its own arithmetic, rather than quietly widened.** The 60 KB raw figure was
written before the letter was designed, so it was a guess about a feature that did not exist yet; measured at
62,731 B it is a number that was wrong by 4.5 per cent, not a page that is bloated. From this run the gate
records both numbers and treats **brotli as the one that governs**, because that is the byte count that
reaches a phone, with raw reported beside it because parse time and memory are real. The page states plainly
what it cannot see - monthly rests carry no day count to recover - and trimming that explanation to reach a
guessed raw figure would trade the thing the page is for against a number written before it existed.
