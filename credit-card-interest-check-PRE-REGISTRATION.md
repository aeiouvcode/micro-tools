# Pre-registration: credit card interest check

Written before any code. Nothing here is edited after the first measurement except to append.

## The rule, and where it comes from

Every statement below is quoted from the Reserve Bank of India's own text, fetched 11 December 2026.

1. **Interest runs from the date of the transaction, not the statement date.** RBI, *FAQs on the
   Master Direction - Credit Card and Debit Card - Issuance and Conduct Directions, 2022*, Query 6:
   "In case a cardholder does not clear the total amount due within the payment due date, interest
   free credit period will be lost, and interest may be levied from the date of transaction on the
   outstanding amount (adjusted for payments/refunds/reversed transactions as and when credited) and
   not on the total amount due." Late payment charges are levied "only on the outstanding amount
   ... after the payment due date and not on the total amount due."
   <https://www.rbi.org.in/commonman/Upload/English/FAQs/PDFs/FAQMDCreditCardandDebitCard.pdf>

2. **The interest-free period is suspended by any unpaid balance from the previous bill.** Master
   Direction 2022 (RBI/2022-23/92, DoR.AUT.REC.No.27/24.01.041/2022-23, updated 7 March 2024),
   para 9(b)(iii): the MITC shall explain "that the 'interest-free credit period' is suspended if any
   balance of the previous month's bill is outstanding."
   <https://rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12300>

3. **The statement must show how the amount interest is charged on was arrived at.** Para 9(b)(i):
   "The manner in which the outstanding unpaid amount has been arrived at for calculation of interest
   shall also be specifically shown with prominence in all the billing statements."

4. **Unpaid taxes, levies and charges are never capitalised.** Para 9(b)(ii): "The unpaid
   charges/levies/taxes shall not be capitalized for charging/compounding of interest." FAQ Query 7
   repeats it and dates it: "card-issuers shall not capitalize unpaid taxes/levies/charges that have
   been billed from October 01, 2022."

5. **The rate is an annualised percentage rate, disclosed with its method.** Para 9(b)(i): card
   issuers "shall quote Annualized Percentage Rates (APR) on credit cards for different situations
   ... The method of calculation of APR shall be given with clear examples."

6. **A worked example from RBI's own Annex.** Outstanding ₹10,000 at 2% per month, not cleared by the
   due date: "it would require payment of interest of ₹200 (2% of 10,000) along with tax and other
   charges of ₹50 (indicative figure) totalling to ₹250 in addition to the outstanding."

## What the public rule does not settle, and what the page must therefore say

- **The day-count divisor.** RBI states APR and says the method must be disclosed, but does not
  prescribe whether a card issuer divides by 365 or 360, nor whether it applies APR/365 per day or a
  monthly rate scaled by days/30. Issuers differ. The page shows the answer under both conventions and
  says that the issuer's own MITC decides which applies.
- **The allocation order of a partial payment.** RBI says the outstanding is "adjusted for
  payments ... as and when credited" but not which transactions a part payment settles first. The page
  shows the range that order produces: oldest first against pro-rata against the largest first.
- **Promotional or EMI-converted balances** carry their own rates and are out of scope; the page says
  so and refuses to fold them in.
- **GST on the interest.** Interest attracts GST, and the rate is not part of the interest rule; the
  page reports interest before tax and says tax is additional.
- **Cash advances** accrue from the transaction date with no interest-free period at all and usually a
  fee; the page treats them as a separate row rather than pretending the retail rule covers them.

## What the tool computes

Inputs: statement date, payment due date, APR, and a list of rows (date, amount, kind) where kind is a
purchase, a payment, a refund, or a fee/tax/charge that must not be capitalised. All of it stays in the
page; nothing is sent anywhere.

Method: for each purchase, interest runs from its own date to the statement date, on the balance that
was actually outstanding on each day of that span, with payments and refunds reducing the balance from
the day they are credited. The daily rate is the APR divided by the year length; the page computes both
the 365-day and the 360-day reading and names which one it is showing. Fees, taxes and charges are
excluded from the base, per para 9(b)(ii), and the page says that it did so.

Output, in the shape this lane has settled on: one line per transaction with its own interest, the
convention it used, and a verdict per line, and a headline that **reduces over the lines** - worst
first: differs > cannot-check > match - never over a single summary figure.

The verdict on a line is `differs` when the interest the statement charges for that line disagrees with
the arithmetic under both conventions; `cannot-check` when the two conventions straddle the statement's
figure, because then the issuer's divisor is the open question and not the arithmetic; `match` when the
figure agrees under the convention named.

## Predictions, recorded before the code

Behaviour, each of which I will measure on the served page:

- **P1** The Annex case reproduces: ₹10,000 outstanding for a full 30-day cycle at 2% per month gives
  ₹200.00 under the monthly reading. If the page cannot reproduce RBI's own worked example, the tool is
  wrong and does not ship.
- **P2** A cycle with no carried balance and a single purchase paid in full before the due date yields
  zero interest, and the page says so rather than showing an empty table.
- **P3** A part payment produces a figure that depends on allocation order, and the page shows the
  spread rather than one number. The spread must be non-zero for a case with two purchases and a part
  payment, or the page is silently assuming an order.
- **P4** A fee or tax row entered by the reader is excluded from the interest base, and the page states
  the exclusion on the line itself. Entering the same amount as a purchase must produce a strictly
  larger interest figure, and that difference is the test that the exclusion is real.
- **P5** The headline reduces over the lines: a statement figure that disagrees on exactly one line
  must produce a headline naming that line, not a reassuring summary. This is the lane's recurring
  defect and the sweep will check it.
- **P6** No NaN, no Infinity, no silent zero: empty, zero, negative, non-numeric and reversed dates all
  produce an inline refusal that names the field.
- **P7** The eight-mutant suite catches the eight defects it names, including a mutant that computes on
  the total amount due instead of the outstanding, one that counts days from the statement date, and one
  that capitalises the tax row.
- **P8** The page passes `tests/phone-first.mjs --check` and the judgement-class sweep reports it PASS
  (headline fed by a rows aggregate) before it goes live.

Size: not predicted. I have not counted this code and a byte figure would be a guess dressed as a
measurement. The measured size will be reported against the bar when it exists.

## What would make me abandon it

If the served page cannot reproduce P1 - RBI's own example - or if P3 shows a zero spread, the
arithmetic is not settled enough to ship and the fallback is EPF/PPF interest for a published year,
where the rate is fixed annually and the arithmetic is checkable.
