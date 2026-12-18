# Anchors: one case per page worked from outside the code

16 December 2026. `ORACLE-INDEPENDENCE.md` records the gap this closes: the crosschecks are two implementations by one author, so they catch coding slips and cannot catch a misread rule. An anchor is a case whose expected figure comes from outside the system, with the source quoted and the arithmetic shown.

Tiers, from `ORACLE-INDEPENDENCE.md`: 1 statute or tribunal, 2 regulator's published worked example, 3 third party's calculator or textbook, 4 my own second implementation (never reported as an anchor).

## rent-receipt-hra-check - anchored at tier 3

**Source.** salary-calculator.in, section 202 page, fetched 16 December 2026. Its worked example for a Level 10 officer on the old regime.

**The passage, as fetched.** Basic pay Rs 67,000 a month; dearness allowance at 63 per cent from 1 July 2026; house rent allowance Rs 20,100 a month, Rs 2,41,200 a year; rent paid Rs 25,000 a month. Their figures: "the house rent allowance exclusion at serial 11 is the least of the allowance received of Rs 2,41,200, rent paid less 10% of salary of Rs 1,68,948, and 50% of salary of Rs 6,55,260, giving Rs 1,68,948."

**The arithmetic, shown.** Salary for the rule is basic plus dearness allowance: Rs 67,000 + 63 per cent = Rs 1,09,210 a month, Rs 13,10,520 a year. Ten per cent is Rs 1,31,052. Rent is Rs 25,000 a month, Rs 3,00,000 a year; less the floor leaves Rs 1,68,948. The HRA limb is Rs 2,41,200; the cap at 50 per cent is Rs 6,55,260. The least of the three is **Rs 1,68,948**, and the rent limb is what limits it.

**The case the page must reproduce.** Basic Rs 1,09,210 a month, HRA Rs 20,100 a month, rent Rs 25,000 a month, 12 months, floor 10 per cent, the 50 per cent cap. The page gives Rs 1,68,948.00 and names the rent limb as limiting. Asserted in `tests/rh-crosscheck.mjs`.

**What this anchor does and does not prove.** It is another author's arithmetic on the same rule, which is exactly the fault class the crosscheck cannot reach: a different author's misreading is unlikely to coincide with mine. It is not authority. The page's status line says "checked against a published third-party example", not "independently verified".

## rent-receipt-hra-check, second anchor: the cap - tier 3

The first HRA anchor could not test the cap: the rent limb binds 30,000 to 40,000 rupees below it, so switching 40 for 50 moves the exemption by nothing. The cap is the one input a reader supplies and the one most likely to be wrong, so it needed its own anchor.

**Source.** dealplexus.com, "The 8-metro-city HRA rule under the Income-tax Act 2025", fetched 16 December 2026. Two employees with identical figures except the city: basic Rs 60,000 a month, HRA Rs 30,000 a month, rent Rs 33,000 a month.

**Their figures.** "For the employee in Mumbai ... actual HRA received, Rs. 3.6 lakh; rent paid minus 10 percent of basic salary, Rs. 3.36 lakh minus Rs. 72,000, which is Rs. 2.64 lakh; and 50 percent of basic salary, Rs. 3.6 lakh. The lowest of these three is Rs. 2.64 lakh." Then with the rent raised to Rs 33,000: "the metro employee's ceiling of Rs. 3.6 lakh does not bind, but the non-metro employee's ceiling of Rs. 2.88 lakh does ... the metro employee ... gets Rs. 3.24 lakh exempt. That Rs. 36,000 gap, purely from city classification."

**What the page reproduces.** On the 50 per cent cap: Rs 3,24,000, limited by the rent limb. On the 40 per cent cap: Rs 2,88,000, limited by the cap itself. The gap, Rs 36,000, is the cap and nothing else. All five asserted in `tests/rh-crosscheck.mjs`.

**Why this one matters more than the first.** It is the only case in the set where changing the city changes the answer, which is the selector's whole purpose. A page that got the cap wrong would have passed the first anchor.

## gratuity-check - anchored at tier 1, directly from the Code's own sentence

**Source.** Section 53 of the Code on Social Security 2020, fetched 16 December 2026. Explanation 3: "in the case of a monthly rated employee, the fifteen days' wages shall be calculated by dividing the monthly rate of wages last drawn by him by twenty-six and multiplying the quotient by fifteen."

**The arithmetic, shown.** Take a monthly rate of Rs 26,000: divided by 26 is Rs 1,000, times 15 is Rs 15,000 for one year of service. The page, given Rs 26,000 and one year, gives Rs 15,000.00.

**What this proves.** That the page's own formula is the one the Code's sentence states, with the Code's own divisor, on numbers chosen so the arithmetic can be checked in the head. It is weaker than a reported award: no tribunal has applied it to a real settlement here. It is stronger than the crosscheck, because the expected figure comes from the words of the provision rather than from my implementation of them.

## notice-period-recovery - no anchor found

Nothing outside the code states a figure for this one. A recovery for short notice is a contract term, not a statutory formula: there is no Act that fixes a divisor, and no regulator publishes worked examples of a private contract's notice clause. Any "anchor" would be my own arithmetic wearing a citation.

**What that means for the page.** Its arithmetic is verified against a second implementation and against hand-checked cases, and not against the world. The page's status line says so. This is the honest outcome for this page rather than a gap to paper over.

## loan-schedule-check - anchored at tier 3, and the anchor has an error in it

**Source.** ICICI Bank's page on the monthly reducing balance method, fetched 16 December 2026: "Let us assume that a borrower has taken a loan of Rs 50 lakh @8% for 20 years. The EMI amount would be Rs 41,822 ... In the first month, the interest would apply to the entire outstanding amount of Rs 50 lakh. So, the interest component in the EMI amount of Rs 41,822 will be Rs 33,333 while Rs 8,488 will be the principal component. In the following month, the interest would be applicable on Rs 4,958,178 (total outstanding - EMI paid). So, while the EMI amount would remain the same at Rs 41,822, the interest component will fall to Rs 33,276".

**What the page reproduces, from their inputs.** First month: interest Rs 33,333.33, principal Rs 8,488.67. Second month: interest Rs 33,276.74. All three agree with the bank's own figures to the rupee.

**What does not agree, and it is theirs.** Their second-month balance of Rs 49,58,178 takes the whole EMI off the loan; the principal part alone is what comes off, which leaves Rs 49,91,511.33. Their own second-month interest of Rs 33,276 is the interest on Rs 49,91,511, not on the balance they printed: Rs 49,58,178 at 8 per cent gives Rs 33,054.52. So the bank's intermediate balance is wrong and its interest figures are right, and the two cannot both come from the schedule they describe.

**Why this is recorded rather than quietly corrected.** An anchor is checked, not trusted. A page that took Rs 49,58,178 as the expected balance would have been anchored to an error; a page that reported the discrepancy as its own failure would have been wrong about which side was wrong. Both checks are in `tests/ls-crosscheck.mjs`: the figures the bank gets right must be reproduced, and the balance it gets wrong must not be.

**Tier.** 3. A bank's marketing page is another author's arithmetic, not a regulator's worked example and not a tribunal. Its first two rows are a genuine test of the monthly convention; nothing beyond that is claimed.

**This is the case that justifies the tier label.** The first tier-3 anchor found for this set contains an error: a real bank, publishing a worked example of its own product, prints a balance that cannot produce the interest printed beside it. "Another author's arithmetic, not authority" was written before that was known and it has now been demonstrated. A reader told only "checked against a published example" would reasonably have taken Rs 49,58,178 as the correct balance; a reader told the tier knows to check the arithmetic for themselves.

## The provisions, verbatim, as fetched

A section number is a citation a reader cannot check from the page. Everything below is the text that was actually read on 16 December 2026, with where it came from, so the next reader can compare the page's claim to the provision rather than to this file's summary.

### Rule 279, Income-tax Rules, 2026 - now at the primary source, 16 December 2026

**https://www.incometaxindia.gov.in/w/rule-279-1** - the Income Tax Department's own page for Rule 279, upload
date 08/01/2026, headed "Limits for the purposes of Schedule III [Table: Sl. No. 11] to the Act". Fetched 16
December 2026. The table it carries, verbatim in the row that matters:

> | 1. | Mumbai, Kolkata, Delhi, Chennai, Hyderabad, Pune, Ahmedabad and Bengaluru. | 50% |

The commencement date is from the notification that makes the rules, **G.S.R. 198(E), 20 March 2026**
(https://www.incometaxindia.gov.in/documents/d/guest/en-notified-it-rules-2026-20-03-2026-pdf, fetched 16
December 2026): "1. Short title and commencement.-(1) These rules may be called the Income-tax Rules, 2026.
(2) They shall come into force on the 1st April, 2026."

So the eight-city list and its 1 April 2026 commencement are both primary-sourced. The two independent
transcriptions below were right, and they are kept because agreement between them was what let the primary
page be found.

### Rule 279, Income-tax Rules, 2026 - fetched from taxbadi.com/rules/rule-279 and easyacts.in (two independent transcriptions agreeing word for word)

> (1) The amount, which is not to be included in the total income of an assessee in respect of the special allowance referred to in Schedule III [Table: Sl.No. 11] to the Act, shall be the least of the following:
> (a) the actual amount of such allowance received by the assessee in respect of the relevant period; or
> (b) the amount by which the expenditure actually incurred by the assessee in payment of rent in respect of residential accommodation occupied by him exceeds one-tenth of the amount of salary due to the assessee for the relevant period; or
> (c) in case of an assessee employed in the location mentioned in column B of the following Table, an amount equal to such percentage of salary, mentioned in column C thereof, due to the assessee in respect of the relevant period:-
> Table: Sl.No. 1, Location of residential accommodation: Mumbai, Kolkata, Delhi, Chennai, Hyderabad, Pune, Ahmedabad and Bengaluru. Percentage of salary: 50%. Sl.No. 2, Any other place. Percentage of salary: 40%.
> (2) In this rule,- (a) "relevant period" means the period during which the said accommodation was occupied by the assessee during the tax year; and (b) "salary" includes dearness allowance, if provided for under the terms of employment, but excludes all other allowances and perquisites.

Notification 22/2026, G.S.R. 198(E), dated 20 March 2026, confirmed at incometaxindia.gov.in (the notification page names the number, the date and the download of the notified rules).

### Schedule III, Table Sl. No. 11, Income-tax Act 2025 - fetched from merasamvidhaan.in, which reproduces the India Code text with its footnotes

> 11. Any special allowance from employer. | Any assessee. | (a) Such allowance is specifically granted to meet expenditure actually incurred on payment of rent (by whatever name called) in respect of residential accommodation occupied by the assessee; (b) such allowance is to such extent as may be prescribed having regard to the area or place in which such accommodation is situated and other relevant considerations; (c) the residential accommodation occupied by the assessee is not owned by him; and (d) the assessee has actually incurred expenditure on payment of rent (by whatever name called) in respect of the residential accommodation occupied by him.

### Section 53, Code on Social Security 2020, Explanation 3 - fetched from the Labour Codes Library, which prints the Gazette text

> Explanation 3.- For the purposes of this section, it is clarified that in the case of a monthly rated employee, the fifteen days' wages shall be calculated by dividing the monthly rate of wages last drawn by him by twenty-six and multiplying the quotient by fifteen.

The third proviso to section 53(2), quoted in GRATUITY-PRORATA-PRE-REGISTRATION.md, is in the same fetched text: "Provided also that in the case of an employee employed on fixed term employment or a deceased employee, the employer shall pay gratuity on pro rata basis."

### Section 202(2)(a)(i), Income-tax Act 2025 - described, not quoted

The clause removes Schedule III Table serials 5, 6, 7, 8, 11 and 17 from the default new regime, which is what makes serial 11 (house rent allowance) unavailable there. That is a description of the clause from salary-calculator.in's section 202 page, not the clause's own words, and it is labelled as a description here because it is one. Fetching the clause text itself is outstanding.

## Para 60, Employees' Provident Fund Scheme, 1952 (interest, and how it is computed)

- Text fetched 16 December 2026 at https://indiankanoon.org/doc/146511126/ (a legal database reproducing the Scheme;
  the EPFO's own scheme page at https://www.epfo.gov.in/employees-provident-funds-scheme/ carries the Central Board
  rules and stops before para 60, so it did not serve the text).
- Operative method, quoted in short: interest "on monthly running balance basis", on the opening balance for twelve
  months, on sums withdrawn only up to the month before withdrawal, and on sums credited after the year's start "from
  the first day of the month succeeding the month credit to the end of the current year", with the total rounded to the
  nearest whole rupee, fifty paise counting as the next higher rupee.
- Consequence for the passbook check: a month's contribution does not earn for the month it is credited in. A page that
  multiplies each month's closing balance by a twelfth of the rate overstates the interest and would tell a reader their
  passbook is short when it is right.
- Rate: EPFO Head Office letter No. INV-11/2/2021-INV/E-41960/2519 dated 1 July 2026, 8.25 per cent for 2025-26 under
  para 60(1), read 16 December 2026 in a reproduction at
  https://www.staffnews.in/2026/07/declaration-of-rate-of-interest-for-the-epf-2025-26.html; the order's own PDF has
  not been fetched from an EPFO host yet, and the page says so until it is.

### The letter number, quoted rather than reconstructed

Checked 16 December 2026 against the reproduction at
https://www.staffnews.in/2026/07/declaration-of-rate-of-interest-for-the-epf-2025-26.html by grepping the page, because
a citation on a page about traceable numbers must be the source's string and not a normalised one:

    No. INV-11/2/2021-INV/E-41960/2519
    Date: 01.07.2026
    (Authority: - Ministry of Labour and Employment letter no R-11018/0 1/2023-SS-II (e:146079) dated 17 06.2026.)

Three notes, all about not tidying a source:
- the letter number matches the page exactly, slash for slash;
- the date is printed **01.07.2026** in day-month-year order, so "1 July 2026" is the same date spelled out and the page
  now prints the source's own form beside it rather than instead of it;
- the authority letter's number prints as **R-11018/0 1/2023-SS-II**, with a space inside "0 1", and its date as
  **17 06.2026** with a space. An earlier note in this file normalised those to "R-11018/01/2023-SS-II" and
  "17.06.2026", which is the kind of quiet correction that makes a reader who checks it think the page invented a
  number. The reproduction's spacing is what is recorded here now.
