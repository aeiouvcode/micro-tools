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
