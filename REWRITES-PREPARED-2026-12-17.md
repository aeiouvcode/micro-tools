# Three title and opening-sentence rewrites, prepared and not applied

On the parent's instruction of 17 December 2026: prepare them, do not deploy them. A rewrite that ships nowhere
is a diff waiting for the owner's return, and a ranking change cannot be measured without the page being live.
Each entry below is the exact text to put in the template that writes the page, with the reasoning, so the change
is mechanical when the hold lifts and there is a before-and-after to measure against.

The rewrites are keyed to the query a person types. The current titles describe the tool accurately and answer a
question nobody types; the proposed ones lead with the typed phrase and keep the accuracy in the sentence after it.

## 1. Payslip check - `salary-slip-check.html`, written by `tests/build-slip.mjs`

- **Now:** title "Salary slip check: standard deduction, PF and TDS on your own slip"; h1 "Salary slip check";
  the opening line is a list of three checks.
- **Proposed title:** "Is my salary slip correct? Check PF, professional tax and TDS"
- **Proposed h1:** "Is your salary slip correct?"
- **Proposed opening sentence:** "Put your payslip's figures in and this page checks them the way a payroll
  clerk would: the PF rate, professional tax for your state, the standard deduction and the tax your regime
  implies, with each line marked as matching or differing by a stated amount."
- **Why:** the ranking pages on this query are titled around "payslip checker" and "is your salary slip
  correct", which is the question form. "Salary slip check" as a noun phrase describes the artefact; the
  question form is what gets typed. Nothing in the claim changes.

## 2. Notice-period recovery - `notice-period-recovery.html`, written by `tests/build-np.mjs`

- **Now:** title "Notice period recovery: is the deduction on your settlement right?"; h1 "Notice period
  recovery"; the opening line explains the calculation.
- **Proposed title:** "Notice pay recovery calculator: is the deduction on your settlement right?"
- **Proposed h1:** "Notice pay recovery, checked against your settlement"
- **Proposed opening sentence:** "Type the days you were short, the notice the contract asks for and the salary
  the letter uses, and this page works out what the recovery should be on the letter's own divisor - then says
  whether the figure it gives is a recovery from you or nothing at all."
- **Why:** the ranking pages are titled "notice period recovery calculator" and "notice pay buyout calculator";
  the word "calculator" is in the query. The current title is better English and worse for the query. The
  phrase "checked against your settlement" keeps the thing that makes this page different from all five of
  them, which is that it starts from the letter rather than from an assumed salary.

## 3. Loan payoff quote - `loan-payoff-quote-check.html`, written by `tests/build-lq.mjs`

- **Now:** title "Loan payoff quote check: does the lender's foreclosure figure add up?"; h1 "Loan payoff quote
  check"; the opening line explains the marking scheme.
- **Proposed title:** "Loan payoff amount: is the figure your bank quoted right?"
- **Proposed h1:** "Is the payoff amount your bank quoted right?"
- **Proposed opening sentence:** "Type the payoff figure your bank or lender sent, and the loan's own terms, and
  this page marks each line of the quote as matching the arithmetic, differing by a stated amount, or not
  checkable from what the quote gives you."
- **Why:** on the parent's read - which I accept - this is the weakest of the three bets, because no Indian
  competitor ranks at all and in a money query that is more often absence of demand than an untapped gap. The
  rewrite is prepared anyway because it is nearly free and it is the only way to test the read: if the page
  starts ranking after the hold lifts, the competitor-density argument was wrong about this query.

## What this is not

Not a claim that any of these will rank. The evidence behind the order is competitor density on the first page,
which is evidence of demand and of how well it is being served, not of how many people search. A volume source
would settle it and none is reachable from here: Keyword Planner needs an account, and the public suggest
endpoints answer in JSON, which the fetch tool refuses as an unexpected content type. That is a limit of this
lane, not a finding about the queries.

## One design decision that travels with the payslip rewrite

The professional-tax check must be **per state**: a state with a sourced PT schedule gets a real answer, and a
state without one gets a clear "this page cannot check professional tax for your state" rather than a blanket
disclaimer over every state. A blanket disclaimer would make the page useless where it could be right, and a
guessed rate would make it wrong where it cannot be. That is the same call the in-hand page already makes, and
it is the work item behind the payslip rewrite rather than a footnote to it.
