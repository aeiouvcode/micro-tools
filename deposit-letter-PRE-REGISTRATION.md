# The deposit receipt letter: predictions, written before the code

Written 12 December 2026, before `depositMessage()` exists. This is the second of the pair the audit named as
the three cards nothing else can follow: a matured deposit receipt checked against what the bank actually
credited. The payoff quote got the same treatment first; this is the same artefact on the other document.

## The method, stated before it is measured

The receipt states a principal, a rate and a term. The bank credited an amount. The page already rebuilds the
maturity from the receipt's own terms and marks each line. The letter adds the one thing a person cannot do
in their head: it reads the credit **backwards** to the annual rate the credit implies.

    rate implied = 4 x ((credited / principal) ^ (1 / quarters) - 1)

That inverse has one ambiguity the letter must not paper over: a credit is net of tax at source when tax was
deducted, so the same amount implies a lower rate after tax than before it. The letter therefore computes the
implied rate twice, once treating the credit as before tax and once as after tax at the rate the reader gave,
and states the range. It never picks one and calls it the bank's rate.

When the receipt's terms cannot produce a figure at all - closed before maturity, a rate change during the
term, the deposit used as security - there is no implied rate and no dispute: the letter says what it cannot
see and asks for the statement that would settle it.

## Predictions

| # | Prediction | Pass condition |
|---|---|---|
| P1 | Where the credit equals the maturity rebuilt from the receipt's own terms, the implied rate recovers the receipt's rate | within 0.01 percentage points on 1,000 generated deposits, 0 exceptions |
| P2 | Where the credit equals the rebuilt maturity, the letter disputes nothing | 0 of 1,000 |
| P3 | Where the credit is short by tax at the stated rate, the letter names the tax as the reason rather than a rate difference | 0 of 1,000 misattributed |
| P4 | Where the credit differs from the rebuilt maturity by more than the tolerance, the letter states the credited figure, the rebuilt figure and the rupee difference | 100% of such cases |
| P5 | Every branch carries a question and a self-hedge, and none carries accusatory vocabulary | 100%, gated by the suite |
| P6 | Where the terms cannot produce a figure, the letter names no implied rate and disputes nothing | 100% of such cases |
| P7 | Two boxes under two headings, tap-to-select on each, no copy button | measured in a real browser |
| P8 | Weight: brotli governs, raw reported beside it | brotli -q11 under 25 KB, raw under 64 KB |

P8 is written the way the payoff letter's budget was corrected after its own miss: brotli is the number that
reaches a phone and is the governing one; raw is reported because parse time and memory are real.

## Abandon conditions, decided now

- **A1** If the implied rate cannot be recovered within 0.01 percentage points on the generated deposits, the
  implied-rate sentence is abandoned and the letter states only the two figures and the difference.
- **A2** If more than one deposit in a thousand whose credit is correct produces a dispute, the implied-rate
  sentence is abandoned.
- **A3** If the letter cannot be written without a figure the receipt does not state, it says which figure is
  missing rather than filling it.
- **A4** If the page crosses the brotli budget, the letter is cut back to the message box.

## What this pre-registration refuses to predict

The share of real bank receipts that are wrong. I have no real receipts, and a rate invented for that row
would read as evidence. The prediction is about what the page does with a receipt, not about how often banks
get it wrong.

## Results, written after the run (the predictions above are unchanged)

Measured on the tree that carries the letter, 12 December 2026.

| # | Result | Measured |
|---|---|---|
| P1 | pass | the gross credit recovers the receipt's rate within 0.01 percentage points on 1,000 of 1,000 generated deposits |
| P2 | pass | a credit that matches the receipt disputes nothing, 0 of 1,000 |
| P3 | pass | a credit short by tax at source is named as tax on 1,000 of 1,000, and blamed on the rate on 0 |
| P4 | pass | the credited figure, the rebuilt figure, the rupee difference and both rate readings in every differing case |
| P5 | pass | a question and a hedge in every branch, no accusatory vocabulary, gated |
| P6 | pass | terms that cannot produce a figure produce no implied rate and no dispute |
| P7 | pass | two boxes, two headings, tap-to-select, no copy button |
| P8 | pass, fragile | brotli -q11 24,850 B under its 25 KB budget; raw 65,527 B against 65,536 B, which is three bytes of headroom |

Three misses happened before P1-P7 passed, all of them mine rather than the page's:

- The P3 assertion demanded the exact string "10.00% of the interest" and failed 389 letters that were correct,
  because the share the letter prints is derived from a figure rounded to the paisa and moves a hundredth either
  way. The assertion is numeric now: a share within a tenth of a point of ten.
- The page gate read the clipboard through a copy button this page no longer has. It now measures what it can:
  both boxes carry their artefact and a tap selects the whole of each.
- The statement box was invisible on load, because the stylesheet hides an empty `.stmt` and a textarea is always
  `:empty`. The page gate caught it as a click that could not land.

The raw budget is the fragile number here. Three bytes of headroom means the next sentence added to this page
fails P8, and the honest fix at that point is to raise the raw ceiling with its own arithmetic rather than to
trim what the page says.
