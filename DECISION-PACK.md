# The money tools: what he is being asked to decide

One section per tool on the front door. Each carries the promise the page makes, the numbers measured on it, the checks that cover it, and the one thing it deliberately does not do. The last section states what the traffic is worth, as a range with its basis, not a forecast.

## What is live right now, measured 16 December 2026 at 12:14 IST

Fetched from https://aeiouvcode.github.io/micro-tools/ rather than read off the tree:

| path | live |
| --- | --- |
| hra-exemption.html | 200, and still the four-metro page |
| rent-receipt-hra-check.html | 404 |
| gratuity-check.html | 404 |
| loan-schedule-check.html | 404 |
| notice-period-recovery.html | 404 |
| ssc-fit.html | 404 |
| index.html | 200, and it still lists "HRA exemption calculator" |

**The live site gives a reader in Hyderabad, Pune, Ahmedabad or Bengaluru 40 per cent where rule 279 gives
50 per cent**, so they claim less than they are entitled to and pay more tax than they owe. That is a live
money page giving superseded advice to real readers. It cannot be fixed without a deploy, and the deploy is on
hold pending his answer. The current state is not correct; it is only not made worse.

## The deploy order when the hold lifts

1. The four set pages - gratuity-check, notice-period-recovery, rent-receipt-hra-check, loan-schedule-check -
   and ssc-fit, together.
2. Fetch rent-receipt-hra-check.html at its live path and require 200.
3. hra-exemption.html's tombstone last, and only after step 2 passes. It must never publish pointing at a path
   that does not resolve: that leaves the reader worse off than the page it replaced.
4. Then the front door's HRA card, which now points at nothing on the hub and should offer the working page.

If step 1 does not happen, steps 2 to 4 do not either, and the live site keeps the out-of-date page. That is
the safe order, and it is the order the repository's own DELIVERY.md rule requires: a retired URL may not
point at a page that is not live.

## What you are being asked to decide

Eleven pages, not twenty-one.

Ten of the tools below are already served on the public site and already sit as cards in the row headed "The documents people are sent": credit card interest, FD maturity, payslip PF/ESI, electricity bill, loan payoff quote, RD maturity, full and final settlement, move-out settlement, CSV reconciliation, hospital bill. I checked this by fetching the served hub and diffing its 42 links against the repository: they are not waiting behind a gate, they are up.

Eleven built pages are not served: the loan schedule check (section 11), the rent receipt and HRA claim (section 12), the gratuity check (section 13), the leave encashment check (section 14), the settlement aggregator that sits on top of three of them (section 15), the leave-without-pay check on the payslip side (section 16), the notice pay owed to the employee (section 17), the part-month pay check (section 18), the leave balance reconciliation (section 19) the deductions-against-gross reconciliation (section 20) and the earnings-against-gross reconciliation (section 21). So the question is not whether ten pages should go up. It is whether any of these eight should join a row that is already up, and the answer needs only sections 11 to 21 plus the earnings section at the end.

All eleven held pages are card-shaped, not utility-shaped: each takes a document someone was sent and gives back a statement to forward, which is what the row is for. None is linked from the hub.

The rest of the pack exists so that the same question can be answered about any of the ten later, without opening ten pages.

Measured on the tree at the part-month commit (lane `lane-2026-12-13-loan-schedule`), test runner at 111 suites.

---

## 1. Credit card statement interest check

**Promise:** recompute the interest on a card statement from the transaction dates, under both day-count readings, and show which lines disagree.

**Takes:** the statement's transaction dates, amounts, the rate it states, and payments.
**Gives:** interest recomputed under 365-day and 360-day divisors, each line marked MATCH, DIFFERS by a stated amount, or UNVERIFIED, plus a statement to send.

**Does not do:** decide which divisor the issuer used. RBI requires the method to be disclosed and does not fix it, so the page shows both. It also excludes fees, taxes and charges from the interest base, as the Master Direction requires, so it will disagree with a statement that capitalised them. That disagreement is the finding.

**Measured:** page 49,118 B. Covered by 7 suites: build-cc, cc-page, cc-letter, cc-mutants, money-format, index-cards, plus the shared runner.

---

## 2. Fixed deposit maturity check

**Promise:** type the terms on a deposit receipt and the amount the bank credited; each line comes back MATCH, DIFFERS by a stated amount, or UNVERIFIED, with a statement for the branch.

**Takes:** principal, rate, term, compounding, the credited amount, and optionally the tax deducted.
**Gives:** the maturity figure under the conventions the receipt can mean, and a marked comparison.

**Does not do:** assume a tax rate, or model his tax position, PAN status or total interest for the year. On 5,000 random deposits the two rounding conventions differed by at most 8 paise, so a bank that rounds only at maturity is not described as a shortfall.

**Measured:** page 66,068 B. 16 suites reference it, including dm-crosscheck, dm-layout, dm-page, dm-letter and rates-drift.

---

## 3. Payslip PF and ESI check

**Promise:** recheck a payslip's PF and ESI on the rates, ceilings and rounding rules typed in; each line MATCH, DIFFERS, or UNVERIFIED, with a statement that shows its own basis.

**Takes:** gross, basic, the establishment's rates and ceilings, and the deductions the payslip printed.
**Gives:** each deduction recomputed and marked, with the basis printed on the statement.

**Does not do:** decide which rate or ceiling applies to him, and cannot see an exempted PF trust, a voluntary contribution above the ceiling, or a part-month payslip. The statement prints the rates used, because rates change by notification.

**Measured:** page 84,983 B (the largest of the ten). 9 suites, including ps-ceiling, ps-message, ps-page, ps-example and rates-drift.

---

## 4. Electricity bill check

**Promise:** recheck a bill line by line: telescope the slabs, add fixed and other charges, apply duty on the base the bill states, and mark each line.

**Takes:** slab rates and units, fixed charges, duty rate and the duty base, and the bill's printed total.
**Gives:** the telescoped slab arithmetic and a marked comparison against the bill.

**Does not do:** decide the tariff. The slabs and the duty base are the board's; the page does the arithmetic on what he types.

**Measured:** page 54,975 B. 6 suites: build-eb, eb-page, eb-letter, states, nav, index-cards.

---

## 5. Loan payoff quote check

**Promise:** type the payoff figure the lender sent and the loan's own terms; every line marked, with a statement to send back.

**Takes:** outstanding principal, rate, EMI, the date of the quote, and the charges the lender lists.
**Gives:** the payoff recomputed to the quote date, and the differences stated as amounts.

**Does not do:** know whether a charge is permissible, refundable or negotiable, and does not say.

**Measured:** page 62,755 B. 10 suites, including lq-crosscheck, lq-layout, lq-page, lq-letter.

---

## 6. Recurring deposit maturity check

**Promise:** type the instalments and terms on an RD passbook and the amount credited at maturity; each line marked, with a statement for the branch.

**Takes:** instalment, rate, term, instalments actually paid, first instalment date, TDS if stated.
**Gives:** the maturity figure under the passbook's conventions and a marked comparison.

**Does not do:** assume a tax rate, model his tax position, or say whether anything is due to him.

**Measured:** page 64,789 B. 9 suites, including rd-layout, rd-page, rd-letter, rates-drift.

---

## 7. Full and final settlement statement

**Promise:** turn a resignation into one statement to forward: salary to the last working day, leave encashment, notice recovery, bonus and gratuity, less TDS and recoveries, ending in one net figure.

**Takes:** dates, salary, leave balance, notice terms, bonus and gratuity, recoveries.
**Gives:** one statement, each line showing its own arithmetic.

**Does not do:** work out TDS, or the tax exemption on gratuity or leave encashment. That is his employer's or accountant's question. The day count is held at one month's salary when it would exceed a month, and the page says that is an input check, not a legal cap.

**Measured:** page 60,291 B. 8 suites, including ff-crosscheck, ff-layout, ff-page.

---

## 8. Move-out settlement statement

**Promise:** turn a move-out into one statement to forward: the final part month, notice the agreement asks for that was not served, the deposit and itemised deductions, ending in one net figure.

**Takes:** rent, dates, notice served, deposit, deductions.
**Gives:** one statement with each line's arithmetic shown.

**Does not do:** the law. The lease and the state's rent law decide what is actually due, including whether a deduction is fair.

**Measured:** page 64,355 B. 21 suites reference it, the most of the ten, because it shares the statement machinery: mo-letter, claim-page, claim-crosscheck, statement-wording, layout, copy-path, copy-real.

---

## 9. CSV money reconciliation

**Promise:** compare two keyed money exports locally: exact decimal totals, missing rows, duplicates, and a comparison CSV.

**Takes:** two CSVs with a key column and an amount column.
**Gives:** rows missing on each side, rows that differ and by how much, duplicates, and a downloadable comparison file.

**Does not do:** general-purpose spreadsheet import. It reconciles money by key, not arbitrary sheets.

**Measured:** page 16,468 B, the smallest of the ten and the only one that carries no statement letter. 4 suites.

---

## 10. Hospital bill check

**Promise:** check a hospital bill's own arithmetic: every charge as quantity times rate, the subtotal, tax on the base the bill states, any discount, any deposit, and the balance against the total the bill prints.

**Takes:** each charge, the tax rate and base, discount, deposit, and the total printed.
**Gives:** each charge checked, the totals reconciled, and where they disagree, both figures and the difference named.

**Does not do:** read the bill. Nothing is uploaded and nothing is scanned. Whether GST applies to a service, at what rate and on what base, is set by the hospital and the law that applies to it. The page states arithmetic; the hospital states the tariff.

**Measured:** page 50,348 B. Crosschecked on 5,000 generated bills. 10 suites, including hb-page, hb-crosscheck, hb-gates, hb-letter, gate-ledger and render-diff.

---

## 11. Loan schedule check (built, held, not live)

**Promise:** rebuild a lender's amortisation schedule from the loan's own terms and mark each year against the schedule the lender sent.

**Takes:** principal, rate, term, the EMI the lender charges, and the lender's schedule rows.
**Gives:** the rebuilt schedule, and each year marked MATCH, DIFFERS by a stated amount, or UNVERIFIED, with the one-rupee case stated explicitly: an EMI one rupee short leaves ₹634.22 outstanding at 240 months, which is a real difference, not rounding.

**Does not do:** decide the lender's rounding, prepayment order or day-count. It shows what its own basis produces and marks the difference.

**Measured:** page 35,326 B, no sideways scroll at 320, 393 or 900. Year-1 interest on ₹25,00,000 at 8.6% over 240 months: ₹2,13,092.39 exact. Oracle over 5,000 loans and 59,022 year boundaries: 0 differences.

---

## 12. Rent receipt and HRA claim check (built, held, not live)

**Promise:** work out the HRA exemption as the least of the three limbs, say which limb limits the claim, and check the rent being claimed against the receipts actually held.

**Takes:** basic salary, HRA received and rent paid per month, the months covered, the floor percentage the employer subtracts, which cap applies (50% metro, 40% elsewhere, chosen explicitly and never inferred from a city name), and what the receipts add up to.
**Gives:** the three limbs with the limiting one marked, the exemption, a receipt-coverage line stated as an amount (short by, matching, or more than the rent claimed), and a statement to paste into the email to finance that prints the floor and cap it was checked on.

**Does not do:** make a receipt exist. It computes the claim the rules allow, and says so in those words. It also does not decide the percentages, the metro status, entitlement, regime, or the tax saved, and does not model a landlord's PAN requirement.

**Measured:** page 25,111 B. Year on the pre-registered case (₹50,000 basic, ₹20,000 HRA, ₹18,000 rent, 12 months, 10% floor, metro): exemption ₹1,56,000.00, limited by the rent limb; receipts of ₹1,80,000 against rent of ₹2,16,000 state a ₹36,000.00 shortfall. 35 checks and 5,008 oracle cases against an independent Decimal implementation, 0 differences. 26 page checks driving it as a reader does, no sideways scroll at 320, 393 or 900. Two builds agree byte for byte.

**One prediction missed and stays in the record:** a tie was predicted at HRA ₹18,000 against rent ₹18,000 and there is no tie there; the real tie is HRA ₹13,000, asserted as a corrected case.

**Gate not yet run:** the full 89-suite runner has not been run end to end since these three suites were added (it exceeds the shell window here). The three new suites each pass individually.

---

## 13. Gratuity on a settlement check (built, held, not live)

**Promise:** count the service from the two dates, apply the six-month rule, work the figure out once, and compare it with what the settlement letter credits.

**Takes:** the last drawn salary per month, the date joined, the last working day, the days' wages per year the scheme allows (15), the days in the month divisor (26), and the figure the letter credits.
**Gives:** the service in years, months and days; the years the scheme counts with the reason stated; the gratuity worked out with one rounding at the end; and MATCH, DIFFERS by an amount, or UNVERIFIED against the letter, with a statement to paste into the email to payroll.

**Does not do:** decide whether the reader is covered by the Act or an employer's scheme, what "salary" means beyond what is typed, or the exemption and tax (the 20 lakh figure people quote is not this page's). It does not read the letter, and it does not treat an absent figure as agreement.

**Measured:** page 27,464 B. On ₹65,000 a month, 1 January 2021 to 15 July 2025 (4 years, 6 months, 14 days), the scheme counts 5 years and the gratuity is ₹1,87,500.00. 41 crosscheck checks, 5,006 oracle cases against an independent Decimal implementation, 0 differences. 34 page checks, no sideways scroll at 320, 393 or 900. Two builds agree byte for byte.

**A defect the review caught and the suite could not:** the first build rounded on whole months alone, so six months and fourteen days was treated as exactly six and did not round - the engine was right for the rule it used and wrong for the rule the page stated. The rule now takes the days, the row shows them, and a check pins the specific case.

**An open question the page states rather than resolves:** the month count and a day count of the final year differ on 204 of 5,015 cases, and what remains is the boundary itself (six calendar months against a 182-day half year). The page shows the month-count figure and asks payroll which count they applied.

---

## 14. Leave encashment check (built, held, not live)

**Promise:** work out what the unused leave on a settlement is worth: the days that may be encashed, any the policy leaves behind, and the daily rate on the divisor the letter uses.

**Takes:** the leave balance, the days the letter encashes, the salary the encashment is worked out on, the divisor, the policy's cap if it sets one, and the figure the letter credits.
**Gives:** the days that may be encashed, the days a cap leaves behind, the amount with one rounding at the end, and MATCH, DIFFERS or UNVERIFIED against the letter, with a statement for payroll.

**Does not do:** decide whether leave is encashable, or what the policy says beyond the cap typed. It does not touch the tax treatment, which depends on why the employment ended. It does not compute gratuity, notice or the net.

**Measured:** page 23,530 B. 20 crosscheck checks, 5,007 oracle cases against an independent Decimal implementation, 0 differences. 27 page checks, no sideways scroll at 320, 393 or 900. Two builds agree.

**Two details that came from the person rather than the arithmetic:** half days are carried as half days (12.5 days on 50,000 at divisor 30 is 20,833.33, not 13 days' worth), and the days a cap leaves behind are stated as a number, because a reader told only the amount cannot see that some of their days went unpaid.

---

## 15. Settlement aggregator (built, held, not live)

**Promise:** one form for the whole settlement letter - gratuity, notice in either direction, and leave encashment worked out together on the salary, the dates and the divisor the letter uses.

**Takes:** salary, divisor and the two dates once; then each line's own inputs.
**Gives:** four figures, each produced by the page that owns it, each printing the divisor it used, each linking to the focused page for a reader with only one question.

**Does not do:** any arithmetic of its own, and it does not add the figures up. The net on a letter is the employer's arithmetic, including leave, recoveries, reimbursements and tax this page does not see - and that sentence is on the page, in a block above the figures, because the failure mode of an aggregator is a reader treating its sum as the net, and a limitation written in a document is read by nobody who is looking at a number.

**The trap this page had to survive, worth knowing because it only appears when three correct things are combined:** all three engines define `toPaise` and `toDays`, and their `toDays` disagree - gratuity's refuses 0, notice's accepts it. A flat inline of the three would have had the last definition silently win for all three, so two of the three lines would have been computing under the third engine's rules while every value assertion passed. Each engine is therefore inlined into its own namespace object, and the build refuses a page that carries any of them flat.

**The equality property, with its denominator, and the proof that it can fail:** a check fills the aggregator with three input sets, feeds the same inputs to gratuity-check, notice-period-recovery, notice-payout and leave-encashment, and requires every pair of figures to be equal. It prints its population on every run - "compared 24 figures across 4 engines over 3 input sets" - because "every figure matches" over three calls is not the same claim as over twenty-four, and a reader cannot tell which they are looking at without the count.

Proved twice, by breaking two different things. Forcing the aggregator's notice line onto a 30-day divisor - the quiet normalisation the property exists to catch - failed on set 2 with 33,750.35 against 29,250.30. And adding one rupee to the gratuity engine in a scratch build failed exactly the three gratuity comparisons and nothing else (1,50,001.00 against 1,50,000.00, and so on for the other two sets), then passed again once restored. A check that had compared the aggregator with itself would have passed through both.

**The defect no per-figure check could see, and what closed it:** the page used to show notice recovery and notice pay as two cards side by side. On the worked example both came to ₹60,000.00 - correctly, because they are the same clause read in opposite directions, 30 days short of 60 against 30 days of 60 not served - so the page printed one amount twice with opposite meanings and nothing to say which one the reader's letter carried. Every figure was right; the defect lived between two figures, which is exactly the shape a comparison against each engine cannot catch.

The fix is a state, not a sentence: one card, one direction chosen above it, the inactive line not rendered at all, both fields whose meaning flips relabelled for the direction on screen, and the days served entered once instead of twice. Both fields, not one: the letter field was relabelled first and the days field was left reading "Notice actually served" in the direction where the reader is entering the notice the employer gave - the same defect half-fixed, and a reminder that a relabel is only done when every field whose meaning flips has flipped with it. The sentence under the figure flips its vocabulary too, and that was the third piece: the notice-pay engine said the days "were not served" under a field reading "Notice the employer gave" - two vocabularies for one quantity inside one card, and the employee's word used in the direction where the employer is the one who failed to give notice. The engine now says "were not given", which changes the notice-pay page and the aggregator together because both render that sentence from one function. The assertion is per direction and conditional: where something is owed the sentence must say "not given" and must not say "served"; where nothing is owed because the days were served, "were served" is the right sentence and the check requires it.

Six assertions hold it: the inactive line is hidden in each direction, only three lines are on screen rather than four, the notice amount appears exactly once in the page text, and each flipping field's label is asserted per direction. Those are the named ones. What enforces the rule is a sweep rather than a list: every piece of text in the card whose meaning flips with the direction is collected as a whole and checked per direction - the owed card may carry no recovery wording anywhere, the recovery card may carry no owed wording anywhere, with the choice block excluded because it names both directions by design - and the exclusion carries its own assertion, because an exclusion without one is a region that can grow silently: the block must hold exactly two directions in a fixed order, exactly two labels, a legend that asks the question, nothing else, and no direction wording outside those two labels once they are subtracted. A third option or a hint line added later now fails rather than sitting inside the blind spot. A list of places invites the fourth place being missed, which is exactly what happened here: the label, the other label and the sentence were named, and the notice-pay page's refusal line was the fourth.

Proved by mutation five times: restoring both lines failed 7 of 50 checks, including "in the owed direction the amount also appears once (2)"; dropping the served-field relabel failed 2 of 53, naming the exact label it found instead of the one it wanted; putting the word "served" back in the owed sentence failed 4 of 61, naming the sentence in full for both non-zero sets and leaving the zero case alone, which is the correct reading; pointing the owed card's link line at the recovery page failed 3 of 67 with the offending sentence quoted back; and adding a hint line inside the choice block failed 2 of 72, quoting the stray line back - which is the exclusion proving it can see into itself. A clone is not laid out, so the sweep drops hidden nodes explicitly - the first version read the line the reader cannot see, which is its own small lesson.

**Measured:** page 44,558 B, two builds agree, 72 page checks, 24 figures across 4 engines in both directions over 3 input sets, no sideways scroll at 320, 393 or 900.

---

## 16. Leave without pay check (built, held, not live)

**Promise:** check the deduction for days without pay on a payslip: the days, the divisor the payslip uses, and what is left of the month's salary afterwards.

**Takes:** the salary the deduction is worked out on, the days without pay (half days included), the divisor the payslip uses for a day's pay, and the deduction the payslip states.
**Gives:** the deduction with one rounding at the end, the pay left for the month, the divisor printed on the statement, and MATCH, DIFFERS or UNVERIFIED against the payslip, with a statement to send payroll.

**Does not do, and this is the page's whole reason for existing:** it does not compute take-home pay. Tax rates change by year, a static page cannot know when, and a figure built on last year's slabs is confidently wrong about the number a person most wants. It does not recompute PF, ESI or professional tax either; those are statutory rates and stay outside the answer. It does not decide whether the days without pay were justified.

**Measured:** page 21,121 B. 19 crosscheck checks, 5,007 oracle cases against an independent Decimal implementation, 0 differences. 27 page checks, no sideways scroll at 320, 393 or 900. Two builds agree.

**Two guards beyond the arithmetic:** more days without pay than the month holds is refused rather than priced (forty days on a 30-day divisor is a typo, and pricing it produces a confident wrong number about money), and the deduction can never exceed the salary with pay after it never negative, both asserted.

**The first page built under the new boundary**, and it is the shape the rest of the payslip row will take: everything runs on the numbers the document itself states, and the one rate it uses is typed and printed.

---

## 17. Notice pay owed check (built, held, not live)

**Promise:** work out the pay for a notice period that was not served - a termination with immediate effect, or a release before the notice ran out.

**Takes:** the salary, the notice period the contract asks for, the days served (half days included), the divisor the letter uses, and the notice pay the letter credits.
**Gives:** the days not served, the pay for them with one rounding at the end, the divisor printed on the statement, and MATCH, DIFFERS or UNVERIFIED against the letter.

**Does not do:** decide whether the termination was lawful, whether notice could be paid in lieu, or whether garden leave counts as served. It does not price days served beyond the notice period (ordinary salary, a different question), and it does not decide the tax on a termination payment.

**The direction is a word on both sides of zero:** owed to you, nothing due, or more served than asked. This is the mirror of section 12's recovery page, and the two answer the same question from both ends of the employment - which is why they are two pages rather than one with a signed figure.

**Measured:** page 23,059 B. 19 crosscheck checks, 5,007 oracle cases, 0 differences. 29 page checks, no sideways scroll at 320, 393 or 900. Two builds agree.

**A defect caught before the page existed:** the engine reused the divisor validator for the notice period, and that validator refuses anything above 31 days, so a sixty-day notice produced no answer at all. The crosscheck's first case returned null and the assertion failed on a null rather than a wrong figure. The bound is now a notice period's, with a comment saying why a divisor's bound silently refuses it.

---

## 18. Part-month pay check (built, held, not live)

**Promise:** check the first or last payslip of a job: the days paid, the divisor the payslip uses, and the same month pro-rated on its own calendar days beside it.

**Takes:** the monthly salary, the days paid, the days in that calendar month, the divisor the payslip uses, and the part-month pay the payslip states.
**Gives:** the pay on the payslip's divisor and the pay on the calendar's own days, both shown; which reading the payslip's figure matches; and a statement to send payroll.

**Does not do:** compute take-home pay or any tax, PF, ESI or professional tax. It does not decide whether the days paid are the right days, and it does not read the payslip.

**The two-reading rule applied to money:** 18 days of a 31-day month on 60,000 is 36,000 on a 30-day divisor and 34,838.71 on the calendar. Neither is wrong in the abstract; what is wrong is not being able to see which one was used. A payslip matching the calendar reading rather than the divisor's is named as that, not reported as a plain difference.

**Measured:** page 21,332 B. 20 crosscheck checks, 5,007 oracle cases, 0 differences. 30 page checks, no sideways scroll at 320, 393 or 900. Two builds agree.

**The first page whose harness was built to the new rule, and it caught itself:** the money scan reads the page for rupee-shaped strings, and a value that prints as a bare number has no rupee mark, so it vanishes from the scan and the scan passes - "zero findings" printing the same as "scanned nothing". The harness therefore also counts the SLOTS that must hold money and requires each to be shaped like money, prints its population every run (30 field fills, 40 money strings, 5 moved lines, 3 widths), and proves the mutation moved at least one rendered line. Broken deliberately, the slot check fails on the bare number; restored, it passes.

---

## 19. Leave balance reconciliation (built, held, not live)

**Promise:** reconcile the leave balance on a payslip - opening plus credited minus taken against the closing the payslip states.

**Takes:** four typed day counts, in days and half days.
**Gives:** the closing the other three imply, whether the set reconciles, the gap when it does not, and four candidate corrections - what each figure would have to be for the other three to hold - plus a statement for payroll.

**Does not do, and this is the page's stance rather than a gap:** it does not say which figure is wrong. One equation over four numbers cannot identify the culprit; any one of them could be the error. The page shows the four corrections and the reader, who has the payslip, recognises which one looks wrong. That is the same stance as part-month pay's two readings, applied to four figures instead of two.

**The refusal is a tested property, not a convention:** the engine returns an `accusedFigure` field that is always null, and a check asserts it stays null and that exactly four corrections come back with nothing ranking them. A later change that starts guessing fails a check rather than quietly shipping a verdict.

**Measured:** page 21,142 B. 19 crosscheck checks, 5,005 oracle cases, 0 differences. 39 page checks, no sideways scroll at 320, 393 or 900. Two builds agree.

**A prediction missed and stays in the record:** P3 said the opening correction would be 11.0 when 10.5 − 1.5 + 4 is 13.0 - arithmetic asserted rather than computed, the third instance of that failure in this row tonight.

---

## 20. Deductions against gross (built, held, not live)

**Promise:** reconcile a payslip - the gross it prints, less every deduction on it, against the net it prints.

**Takes:** the gross, each deduction with its label and amount, and the net.
**Gives:** the total deducted, the implied net, the gap; the gross that would make the equation hold; and, per deduction, a scenario - what that deduction would have to be if it alone carried the whole gap - with the ones that cannot carry it filtered out by arithmetic and counted.

**Does not do:** recompute any statutory deduction (tax, PF, ESI and professional tax are the payslip's own figures), compute take-home pay, decide which deduction is wrong, or decide whether a deduction is lawful.

**The honest shape when there are several deductions:** the equation supports exactly one single-figure correction, the gross, because the gross stands alone on its side. Everything else is a scenario, labelled as one, because any deduction or group of them could carry the gap. The filter is arithmetic, not judgment: a deduction smaller than the gap would have to go negative, so it is out, and the count is stated - "1 of the 2 cannot carry it at all, because the gap is larger than that deduction".

**Measured:** page 26,068 B. 26 crosscheck checks, 5,005 oracle cases, 0 differences. 63 page checks, no sideways scroll at 320, 393 or 900. Two builds agree.

**Two harness lessons recorded here rather than in a commit message:** the money check imports the formatter the page ships and compares each rendered figure with `formatMoney(engineValue)` rather than with a regex of its own, so a formatter change fails in one place instead of an arithmetic test failing for a typographic reason; and an engine assertion now checks the sign as a number, with the formatter's own negative output asserted once, where the formatter is the subject.

---

## 21. Earnings against gross (built, held, not live)

**Promise:** add up the earnings lines on a payslip against the gross it prints.

**Takes:** each earnings line with its label and amount, and the printed gross.
**Gives:** the total earnings, the gap, the gross that would make the lines right, and a scenario per line with the ones that cannot carry the gap filtered out and counted.

**Does not do:** recompute any statutory allowance or exemption, compute deductions, the net or take-home pay, decide whether an allowance is due, or read the payslip.

**Why it exists beside section 20:** the two pages are the same equation with the sign reversed, and together they close the payslip's own arithmetic at both ends - the lines that make the gross, and the deductions that take it down to the net. A reader whose payslip does not add up needs to know which end is wrong before anything else is worth checking.

**Measured:** page 24,816 B. 19 crosscheck checks, 5,004 oracle cases, 0 differences. 56 page checks, no sideways scroll at 320, 393 or 900. Two builds agree. The page harness compares every rendered figure against `formatMoney(engineValue)` rather than a regex of its own, so the formatter is tested in one place.

---

## What it would earn

**The range:** at Indian personal-finance ad rates, ₹250 to ₹830 per 1,000 pageviews. That is ₹250–₹830 a month at 1,000 monthly pageviews, ₹2,500–₹8,300 at 10,000, ₹25,000–₹83,000 at 100,000.

**The basis:** upGrowth's India AdSense benchmark for the finance and insurance niche, published September 2026, stated by them as estimates rather than Google figures. Cross-check: PubSignal's 2026 personal-finance modelling range is $28–$85 RPM for US traffic, and Indian traffic is well below that, so the rupee figures are the right order and the top of the range is the optimistic end.

**What the range is not:** a forecast, and not yet a measurement. The site has no traffic history to divide by, so there is no revenue figure to report. The range assumes AdSense approval, which the site does not yet have, and it assumes traffic that does not yet exist. The first honest number comes from Search Console after the first month of traffic.

**What would move it:** finance traffic earns 5x entertainment traffic on identical volume, which is the argument for the document-check tools over the general calculators. Affiliate and lead revenue in Indian personal finance typically outruns display several times over, but that is a different business with its own disclosure obligations, and nothing in this lane touches it.
