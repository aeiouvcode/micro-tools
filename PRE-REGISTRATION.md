# Pre-registration: move-out settlement statement

Written 10 Dec 2026, before `settlement.mjs` exists and before any page code. Nothing below is edited after measurement; if a prediction misses, the miss stays in the table and the copy changes, not the prediction.

## What the tool is

A tenant is leaving. The tool turns the numbers of that exit into one statement the tenant can forward to the landlord: the final part month's rent, any notice-period shortfall, the deposit, and itemised deductions, ending in a single net figure with a direction.

The explainer is not the product. The reader's own numbers and the artefact are.

## What "done" means

Graded side by side against the best online alternative, on the same questions, at the same viewport. The bar is the same as the last tool: **overall 9.5 or better with no axis below 9.** Authority stays at 3 and is tracked as a distribution metric, not a gate; it cannot be scored by a new property and gating on it would make the gate unsatisfiable.

| Axis | What a 9 or better requires |
| --- | --- |
| Arithmetic correctness | 0 mismatches against an independent implementation, 0 statements that fail to add up |
| Coverage of the exit | part month, notice shortfall, deposit, deductions, credits, all in one net |
| The artefact | a statement that is readable in WhatsApp, carries the tool URL, and can be forwarded without the page |
| Input handling and errors | every invalid path gets its own inline message and clears the statement |
| Mobile layout at 320 and 390 | nothing clips, no sideways scroll, amounts never collide |
| Weight and requests | one file, one request, no other origin, under 60 KB raw |
| Privacy | nothing typed leaves the page; no storage; no third party |
| Explaining the arithmetic | every line shows its own derivation, in the page and in the forwarded text |
| Output you can use | one button, plain text, ready to paste |
| Accessibility | 0 unnamed controls, headings in order, contrast measured on every pair used |
| Authority and provenance | 3, tracked, not gated |

## Abandon conditions, decided now

1. **If the statement cannot be made to add up.** If the displayed lines do not sum to the displayed net in every measured case, the itemised-statement design is wrong and the tool does not ship a statement that does not add up. It is abandoned rather than tuned.
2. **If the best online alternative already does it.** If a live tool already produces a forwardable, itemised statement from the reader's own numbers, there is no gap and the build is abandoned.
3. **If an independent oracle cannot reproduce the arithmetic.** Abandon rather than ship arithmetic only one implementation agrees with.

## The model, fixed before code

Inputs, all typed by the reader, no defaults:

- currency (₹, $, €, £), monthly rent, last day of stay, and the rent already paid for that final month (which may be 0 or the full month).
- the convention the lease uses: actual days in the month, a banker's 30-day month, or annualised 365. The reader picks it; the page states that the lease decides and that nothing here decides it for them.
- optional notice: the notice the agreement requires in days, and the date notice was given.
- the deposit paid.
- two lists: deductions (label and amount) and credits (label and amount).

Derived:

- **Final part month.** From the 1st of the month containing the last day of stay to that last day, charged by the chosen convention, capped at one month's rent. Reuses the proration engine proven on the previous tool.
- **Notice shortfall.** Days served = last day of stay − notice given + 1. Short days = required − served, floored at 0. Amount = short days at the daily rate of the chosen convention, using the month of the last day for actual days, capped at one month's rent.
- **Net.** `deposit + credits − deductions − partMonthRent + rentPaid − noticeShortfall`. Positive means the tenant receives; negative means the tenant pays.

## The rounding policy, decided now and measured

A statement has to add up in front of a landlord. So each line is rounded half away from zero to the paisa and **the net is the sum of the displayed lines**. The exact fraction for every line is kept and the exact net is shown beside it, with the difference named when it is not zero. This is the opposite choice to the previous tool, where one rounding at the end was right because there were no lines to add. Here there are, and a statement whose columns do not add is worse than one that rounds each line.

That trade is measured, not assumed: P2 counts how often the sum of rounded lines differs from the rounded exact net.

## Predictions

| # | Claim | Predicted value |
| --- | --- | --- |
| P1 | The displayed lines sum to the displayed net, over 20,000 random settlements | 100%, 0 exceptions |
| P2 | Sum of rounded lines vs rounded exact net, over the same 20,000 | differs in under 30% of cases, by at most a few paise |
| P3 | Part-month rent equals the proration engine from the previous tool, same inputs, 20,000 cases | 0 differences |
| P4 | Every line reproduces from an independent Python `Fraction` implementation, 20,000 settlements | 0 mismatches |
| P5 | Notice shortfall is 0 when served days ≥ required, and never negative | 0 violations |
| P6 | No line exceeds one month's rent | 0 violations over 20,000 |
| P7 | Every invalid path (empty rent, letters, last day before month start, negative deposit, non-numeric deduction) gives its own inline message and clears the statement | all paths, measured on the page |
| P8 | One file, raw / gzip -9 / brotli -q11 | raw under 60 KB, brotli under 25 KB, 1 request, 0 other origins |
| P9 | The copied statement contains the tool URL, every line label, the net, and nothing the reader did not type or derive | 100% of the cases checked |
| P10 | Date arithmetic is UTC-only: identical results under TZ=UTC, Asia/Calcutta and America/Los_Angeles | identical |
| P11 | Determinism: the same inputs produce the same statement text twice | identical |
| P12 | Accessibility: unnamed controls, heading order, contrast on every pair used | 0 unnamed, in order, all pairs ≥ 4.5:1 |

## The test set

- 20,000 random settlements: rent 1,000 to 5,00,000, random final month across 2023-2026, random last day, rent paid in {0, part, full}, deposit 0 to 10 rents, 0 to 4 deductions, 0 to 2 credits, notice required in {0, 15, 30, 60, 90} with notice given 0 to 120 days before the last day, all three conventions.
- The oracle is Python, written from the definitions above rather than ported from the JavaScript, using `fractions.Fraction` and integer arithmetic only.
- Property tests as named above, plus the page driven through its own DOM for the input and copy paths.

## What would make this tool a failure, beyond the abandon conditions

- A net that reads as a demand for money the arithmetic does not support, in either direction.
- A statement that needs the page to be understood, so forwarding it loses its meaning.
- A jurisdiction claim. The tool does no law: it says plainly that the agreement and the state's rent law decide what is owed, and that this page only does the arithmetic on what the reader enters.

## Added 12 December 2026, after measurement: what the build moves on its own

This is a fact about the pipeline, not a prediction, so the table above is untouched. It is recorded
here because the next pre-registration copies this one, and a prediction that does not know it will
keep missing the same way.

A page edit is never one file. Running `node tests/nav.mjs` regenerates, on every page it stamps:

- `tests/updated.json`, which carries the footer's "Updated" date. Any page edit moves it, so a
  prediction that counts the files a change touches must count this one.
- the `<footer class="suite">` block, which holds the related links, the tool count and that date.
- `<p class="suite-rates">`, generated from `rates.json` rather than typed onto a page, so a change
  to a rate's `verified` date or `instrument` changes the page's served bytes without the page being
  edited at all.

And a figure from an external instrument now has an expiry: `rates.json` gives every entry a
`recheck_days` budget (a year by default, 150 days for the tax entries because a new Finance Act is
assented each February or March) and `tests/rates-drift.mjs` fails on any entry older than its
budget, naming the source to re-read. A verification with no expiry is the same as no verification,
only slower.
