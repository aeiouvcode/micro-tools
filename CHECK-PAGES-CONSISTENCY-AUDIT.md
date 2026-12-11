# Internal-consistency audit of the check pages

Started 12 December 2026. One question per page, the shape the critic set: **does the page's own
arithmetic agree with the figures printed on it, and when it does not, does the page say so in one
sentence naming both numbers?**

Method: drive the page with a statement whose parts deliberately contradict its printed total, and
read what the page says. A page passes only if it names both figures. A page that silently shows both
and says nothing fails, however right its arithmetic is.

| Page | Measured | Result |
| --- | --- | --- |
| credit-card-interest-check | yes | **was failing**, fixed 12 Dec: the stated total is now summed against its own lines, and the disagreement is the headline |
| payslip-deduction-check | yes | passes: net pay printed 27,000 against gross 30,000 less 1,800 reads "DIFFERS … ₹1,200.00 above the ₹27,000.00 the payslip printed", and names Net pay |
| electricity-bill-check | static read only | appears to pass: the page states "The lines add to …, the amount the bill printed" |
| loan-payoff-quote-check | not yet measured | has a component-sum check in the source; needs the probe |
| recurring-deposit-maturity-check | not yet measured | has a component-sum check in the source; needs the probe |
| deposit-maturity-check | yes | passes: principal plus interest less tax is summed against the credit, and the sum line says so |
| full-and-final-settlement | not yet measured | no component-sum comparison found in the source: candidate for the defect |
| move-out-settlement | not yet measured | no component-sum comparison found in the source: candidate for the defect |
| emi-prepayment | not yet measured | no component-sum comparison found in the source: candidate for the defect |

The three candidates at the bottom are where the same defect is most likely, because they total
printed components without comparing the total against the parts. They are measured before they are
called defects: a static read is a lead, not a finding.

## Why this matters more than another page

A money page that shows two figures from one statement which disagree, and says nothing, teaches the
reader that the numbers are decoration. It is also the single cheapest thing to get right: one
comparison and one sentence, in the same place the page already builds its verdict.
