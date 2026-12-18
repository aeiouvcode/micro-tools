# Pre-registration: rent receipts and the HRA claim

Written before any code for this tool exists. Nothing here is edited after measurement: if a prediction misses,
the miss stays in the table and the copy changes, not the prediction.

## The person, and what they do with it

A salaried tenant whose landlord will not give rent receipts for the whole year, who has to send their finance
team an HRA claim and does not know which of the three limbs is the one limiting it: they paste the statement
into the email to finance and attach the receipts they have.

## What the tool is, exactly

Inputs, all typed by the reader:

- basic salary per month
- HRA received per month
- rent paid per month
- months in the year the claim covers
- whether the city is a metro for this purpose
- the floor percentage of basic that the reader's employer subtracts (default 10)
- the cap percentage of basic the reader's employer applies (default 50 metro, 40 non-metro)
- the rent receipts they actually hold, as monthly amounts

Figures shown, each defined so a reader can check it by hand:

1. **HRA received for the year** = monthly HRA × months.
2. **Rent less the floor** = annual rent − (floor% of annual basic), and never below zero.
3. **The cap** = cap% of annual basic.
4. **The exemption** = the least of those three, and the page names which limb produced it. When two limbs tie,
   it names both, because a tie means either one is the answer and the reader should see that.
5. **Receipt coverage**: the total of the receipts held against the annual rent. When the receipts are short,
   the shortfall is stated as an amount, because the claim then rests on rent no receipt evidences.

The page states arithmetic. It does not state the law: the two percentages are the reader's to confirm for their
own year and employer, and the page prints them on the statement so the person reading it can see what the
arithmetic was checked on.

## What it does not do

- It does not decide whether the reader is entitled to the exemption, or which regime they are in.
- It does not decide the floor or cap percentages, or whether the reader's city counts as a metro. Those are
  typed, printed, and left to the reader and their employer.
- It does not compute tax, or the tax saved by the exemption.
- It does not produce receipts, and does not say a claim without receipts will be accepted.
- It does not model a landlord's PAN requirement, which is the employer's form to state, not this page's.

## Predictions

All figures in rupees. Percentages as typed: floor 10%, cap 50% metro / 40% non-metro unless stated.

| # | Prediction | Inputs it was computed from | Measured by | Measured |
| --- | --- | --- | --- | --- |
| P1 | Exemption ₹1,56,000, limited by rent less the floor | basic 50,000/mo, HRA 20,000/mo, rent 18,000/mo, 12 months, metro | rh-crosscheck case 1 | PASS - ₹1,56,000, limiting rentLessFloor |
| P2 | Exemption ₹1,56,000, same limb, under the 40% cap | as P1, non-metro (cap 40% → ₹2,40,000) | rh-crosscheck case 2 | PASS - ₹1,56,000, limiting rentLessFloor |
| P3 | Exemption ₹84,000, limited by rent less the floor | as P1, rent 12,000/mo (₹1,44,000 − ₹60,000) | rh-crosscheck case 3 | PASS - ₹84,000 |
| P4 | Exemption ₹96,000, limited by HRA received | as P1, HRA 8,000/mo | rh-crosscheck case 4 | PASS - ₹96,000, limiting hra |
| P5 | Exemption ₹12,000, not zero | as P1, rent 6,000/mo (₹72,000 − ₹60,000) | rh-crosscheck case 5 | PASS - ₹12,000, not zero |
| P6 | Exemption exactly ₹0 and the page says 0 | as P1, rent 5,000/mo (= the floor, so the limb is 0) | rh-crosscheck case 6 | PASS - ₹0.00, limiting rentLessFloor |
| P7 | Shortfall named as ₹36,000, receipts ₹1,80,000 against rent ₹2,16,000 | as P1 with 12 receipts of 15,000 | rh-crosscheck case 7 | PASS - ₹36,000 shortfall |
| P8 | A tie names both limbs | basic 50,000/mo, HRA 18,000/mo, rent 18,000/mo, metro (HRA = rent−floor = ₹1,80,000) | rh-crosscheck case 8 | MISS - see note below |
| P9 | Monthly figures × months equal the annual computation exactly, no drift | 5,000 random cases, months 12 | rh-crosscheck property pass | PASS - 5,000 cases, no drift |
| P10 | 0 differences against an independent implementation | 5,000 random cases, Decimal arithmetic, ROUND_HALF_UP, monthly sums | rh-oracle.py | PASS - 5,008 cases, 0 differences |
| P11 | Page under 60,000 B, no sideways scroll at 320, 393 and 900 | built page | rh-page.mjs + frames | not yet measured - page not built |

### P8 missed, and the miss stays here

P8 predicted a tie at HRA ₹18,000/mo against rent ₹18,000/mo with a 10% floor. It is not a tie: the HRA limb is
₹2,16,000 and the rent-less-floor limb is ₹1,56,000, so the rent limb limits alone. The prediction named inputs
that do not produce the thing it predicted.

A real tie needs the HRA received to equal rent less the floor, which at these figures is HRA ₹13,000/mo against
rent ₹18,000/mo: both limbs are ₹1,56,000, and the engine names both, `hra,rentLessFloor`. That case is asserted
in rh-crosscheck.mjs and is covered by the oracle sweep, but it is a corrected case, not the pre-registered one,
and the difference is the finding: I named a tie without computing either limb first, which is the same error
shape as the loan schedule predictions that did not name their inputs.

## Abandon condition

If the oracle and the engine disagree on any case and the disagreement is not a stated definition (a rounding
rule, a floor at zero, a tie), the page does not ship: the difference is either a defect in the engine or a
definition the copy has not stated, and both are worth more than the page.

## 16 December 2026: the citation and the list, checked against fetched text

Main supplied the position; this is the lane's own check of it, because a citation inherited from a message is a claim, not a source.

Verified by fetching:
- **Rule 279, Income-tax Rules 2026** (Notification 22/2026, G.S.R. 198(E), dated 20 March 2026): exemption is the least of the allowance received, the rent paid less one tenth of salary, and a percentage of salary; the percentage is 50% for a house in "Mumbai, Kolkata, Delhi, Chennai, Hyderabad, Pune, Ahmedabad and Bengaluru" and 40% for any other place; "relevant period" is the period of occupation in the tax year; salary "includes dearness allowance, if provided for under the terms of employment, but excludes all other allowances and perquisites". Read from two independent transcriptions that agree word for word.
- **Schedule III Table Sl. No. 11** (the Act's own text, [see section 11]): "Any special allowance from employer", conditions including that the accommodation occupied "is not owned by him" and that the assessee "has actually incurred expenditure on payment of rent".
- **Section 202(2)(a)(i)**: the default new regime removes Schedule III Table serials 5, 6, 7, 8, 11 and 17, so serial 11 (HRA) is unavailable on the default regime.

Changed on the page, text only, no arithmetic:
1. The regime is stated as a fact near the top: the exemption is not available under the default new regime, section 202(2)(a)(i), and you get it only by opting out to the old regime.
2. The cap control no longer says "a metro city". The option now reads "50% of basic - if your city is on the list below" and the note under it names all eight cities with the rule and the Act, and states that for FY 2025-26 and earlier the 50% list was only Delhi, Mumbai, Kolkata and Chennai.
3. Two conditions added to the limits list: the accommodation must not be owned by you, and the rent must actually have been paid.
4. The salary definition is named: rule 279(2)(b), basic plus dearness allowance where the terms provide, excluding other allowances and perquisites, with the note that the 1961 rule pointed at the Fourth Schedule definition instead, so a carried-over figure may rest on a wider base.

Misses, recorded rather than quietly fixed:
- M1. The first version put all eight city names inside the option text. At 412px the control truncated it to "…Chennai, H", which reads as a broken field. The option now points at the list and the note carries the names. The truncated screenshot is not kept; the measurement is: select width 380px, 16px text.
- M2. Changing the statement wording broke two assertions in rh-page.mjs that matched the old strings ("metro city", "non-metro city"). The suite failed and stopped the rebuild. The assertions were updated to the new wording, and the lesson is that a wording change in a statement is a change to the suite's contract, not a cosmetic edit.
