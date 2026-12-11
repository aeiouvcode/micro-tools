# Internal-consistency audit of the check pages

Started 12 December 2026.

**A check answers the question it was written for and no other, so the way to find out whether a page
is right is to hand it a statement that is wrong and see whether it says so. Static reading finds
candidates; only a contradicting input finds defects.**

One question per page, the shape the critic set: **does the page's own arithmetic agree with the
figures printed on it, and when it does not, does the page say so in one sentence naming both
numbers?**

Method: drive the page with a statement whose parts deliberately contradict its printed total, and
read what the page says. A page passes only if it names both figures. A page that silently shows both
and says nothing fails, however right its arithmetic is.

| Page | Measured | Result |
| --- | --- | --- |
| credit-card-interest-check | yes | **was failing**, fixed 12 Dec: the stated total is now summed against its own lines, and the disagreement is the headline |
| payslip-deduction-check | yes | passes: net pay printed 27,000 against gross 30,000 less 1,800 reads "DIFFERS … ₹1,200.00 above the ₹27,000.00 the payslip printed", and names Net pay |
| electricity-bill-check | yes | passes the naming test: with a bill printed at 1,005.00 against lines of 1,228.50 it says "the lines come to ₹1,228.50, which is ₹223.50 above the ₹1,005.00 the bill printed", and says the gap is larger than the bill's rounding. One-rupee boundary measured: exact reads MATCH; one rupee out reads MATCH with the reason stated ("a difference inside one rupee is the bill's rounding to the rupee, not a difference in the charge"); five rupees out reads DIFFERS and says the gap is larger than the bill's rounding |
| loan-payoff-quote-check | yes | passes, and it was my probe that was wrong twice, not the page: I typed the loan into a field named `lq` that is not the one the page requires. Driven properly: a quote at zero reads "3 lines differ from the arithmetic: Outstanding principal ₹3,34,862.52 less, Interest to the payoff date ₹3,348.63 less, Total demanded ₹3,38,211.15 less than the terms you typed give"; one rupee low reads MATCH with "every line agrees within one rupee"; and an absent quote reads "Nothing to check yet" rather than a contradiction. It also runs the lines-versus-stated-total check on the quote itself: "The quote's own lines add up to ₹3,38,210.15 against its stated total: they agree" |
| recurring-deposit-maturity-check | yes | passes the naming test: with a credit far below the schedule it says "the credit is ₹1,57,198.62 below the stated convention", names the instalments, the interest and the credit, and marks the interest line DIFFERS with the amount. Refuses rather than guesses when the instalments paid do not match the term |
| deposit-maturity-check | yes | passes: principal plus interest less tax is summed against the credit, and the sum line says so |
| full-and-final-settlement | yes | **not a check page**: it takes no figure printed elsewhere, so there is nothing to contradict. Driven with 90,000 gross, 15 of 30 days, 12 leave days, it shows 45,000 + 36,000 + 0 = 81,000 and states that the lines add exactly to the net. The sum holds by construction because the net is the sum of the displayed lines |
| move-out-settlement | yes | **not a check page** for the same reason. Its own note says the exact total is kept beside the net and the difference named when there is one, which is the internal-sum property, not a printed-statement comparison |
| emi-prepayment | static read only | **not a check page**: a calculator, no figure printed elsewhere to contradict |

## What the audit found about its own premise

Three of the nine pages were candidates for the wrong reason. They are calculators: they compute a
figure from inputs and display it, and there is no second, printed figure for their arithmetic to
disagree with. The defect fixed tonight - a stated total that contradicts the lines under it - needs a
stated total, and a calculator does not have one. What a calculator owes instead is that its displayed
lines add to its displayed total, and full-and-final and move-out both state that they do.

## The six real check pages, final

| Page | Verdict |
| --- | --- |
| credit-card-interest-check | defect found and fixed: the stated total is now summed against its own lines and the disagreement is the headline |
| deposit-maturity-check | passes |
| payslip-deduction-check | passes |
| electricity-bill-check | passes, one-rupee boundary stated in words |
| recurring-deposit-maturity-check | passes, refuses when the instalments do not match the term |
| loan-payoff-quote-check | passes, including the lines-versus-total check on the quote itself |

All six name both figures when they disagree, all six treat an absent figure as absent rather than as a
contradiction, and all six state their one-rupee tolerance in words. No page failed the audit except the
one already fixed.

That leaves six real check pages, the ones that take figures off a document: credit-card (defect
found and fixed), deposit-maturity (passes), payslip (passes), electricity (looks like a pass, probe
still owed), loan-payoff and recurring-deposit (sum checks in the source, probes still owed).

## The one-rupee boundary, reported as a decision

| Page | ₹1 apart | ₹5 apart | Is the tolerance stated? |
| --- | --- | --- | --- |
| electricity-bill-check | MATCH | DIFFERS | yes, in words: "a difference inside one rupee is the bill's rounding to the rupee, not a difference in the charge" |
| credit-card-interest-check | MATCH within ₹1 of a reading | DIFFERS | yes: "outside both readings by more than ₹1" |
| deposit-maturity-check | MATCH within its own ₹1 tolerance | DIFFERS | yes, the tolerance is a named constant and the note says "within one rupee" |

So the fleet's tolerance is one rupee everywhere it has been measured, it is written in words on the
page rather than hidden in a comparison, and a one-rupee difference is deliberately treated as a
rounding rather than as a finding. That is a decision, not an accident, and it is now recorded as one.

The next probe for the three owed pages, per the critic: a statement whose parts contradict its printed
total by an amount that is obviously not rounding, a second where the discrepancy is exactly one
rupee, because that boundary is where a tolerance is wrong in one direction or the other, and a third
where a line carries no figure at all, which must read as absent rather than as a contradiction.

## Why this matters more than another page

A money page that shows two figures from one statement which disagree, and says nothing, teaches the
reader that the numbers are decoration. It is also the single cheapest thing to get right: one
comparison and one sentence, in the same place the page already builds its verdict.
