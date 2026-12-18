# Pre-registration: the interest credited to a provident fund passbook

Written 16 December 2026, before any code exists. Nothing in the table is edited after measurement: a prediction that
misses keeps its row, and the copy changes rather than the prediction.

## The person, and what they do with it

A subscriber opens the member passbook in July, sees one interest figure credited for the year, and cannot tell
whether it is right; they copy the page's statement into an email to their HR or to EPFiGMS when it is not.

## What the tool is, exactly

Inputs, all typed by the reader from the passbook in front of them:

- the month-end balance for each of the twelve months of the year, as the passbook shows them;
- the interest actually credited for that year, which is the figure being checked;
- the rate, prefilled with the rate EPFO declared for 2025-26 and labelled with its source, editable because the
  reader may be checking a different year.

Figures it shows, and what each one means:

- **Interest at the monthly running balance.** For each month, the month-end balance multiplied by one twelfth of the
  rate; the twelve results added, then rounded to the rupee once at the end. This is the convention the passbook is
  read as using: interest on the balance standing at the end of each month.
- **The other convention's figure.** The same sum computed on the previous month's closing balance, so a month's
  contribution earns from the following month. The difference between the two is the amount by which a passbook
  following that convention would sit below the first figure.
- **The gap**, signed, between the credited interest and the first figure, and whether the second figure explains it.
- **A verdict in words**: the credited interest is right, or it is lower by an amount the other convention explains,
  or it differs by an amount neither convention explains, with the assumptions that would have to be true for it to
  be right named one by one.

## What it does not do

- It does not know the reader's rate for their year; it uses the rate typed and says which year that rate was
  declared for.
- It does not decide whether a withdrawal, transfer or settlement inside the year was handled correctly by EPFO; it
  shows what the balances typed imply and says when a gap is consistent with a mid-year event it cannot see.
- It does not claim to reproduce EPFO's own computation. It reproduces one stated convention exactly, and shows the
  other, because the point is to tell the reader whether the figure is defensible, not to audit EPFO.
- It is not affiliated with EPFO and does not use their marks as if it were.

## Anchors

- Rate: EPFO Head Office letter No. INV-11/2/2021-INV/E-41960/2519 dated 01.07.2026, declaring the Central
  Government's approval under Para 60(1) of the Employees' Provident Fund Scheme, 1952, to credit interest at 8.25 per
  cent for the financial year 2025-26. Authority recorded in that letter: Ministry of Labour and Employment letter
  No. R-11018/01/2023-SS-II dated 17.06.2026. Read 16 December 2026 at
  https://www.staffnews.in/2026/07/declaration-of-rate-of-interest-for-the-epf-2025-26.html, which reproduces the
  order; the order's own PDF has not yet been fetched from an EPFO host, so this is a reproduction of a primary
  document and is labelled as such on the page until it is.
- Method: Para 60 of the Employees' Provident Fund Scheme, 1952, which the letter cites as the provision under which
  interest is credited. The text of Para 60 has not been fetched yet. Until it is, the page states the convention it
  computes as **the page's reading of the passbook**, not as the Scheme's words.

## Predictions

| # | Prediction | Inputs it was computed from | Measured by | Measured |
| --- | --- | --- | --- | --- |
| P1 | For twelve months at a constant contribution and no withdrawals, the second convention's figure is lower than the first by exactly eleven months of interest on that contribution at the stated rate. | Rate 8.25%; contribution ₹5,000 a month; opening balance ₹2,00,000; twelve months | engine against an exact-Fraction oracle, to the paisa, over 200 generated passbooks | | **MISS.** Measured 412.50 rupees, which is **twelve** months of interest on one month's contribution, not eleven. Each of the twelve contributions differs by exactly one month between the conventions (12-c against 13-c), so the gap is one month's interest on the whole year's contributions: 60,000 x 8.25% / 12 = 412.50. The prediction is left as written; the copy says twelve. |
| P2 | A passbook whose credited interest equals the second convention exactly is reported as explained, in words, and not as an error. | The P1 passbook, credited with the second convention's figure | the page, driven, reading the verdict text | |
| P3 | A gap that neither convention explains names at least two assumptions that would make the credited figure right, and never says the word "wrong" about EPFO. | A passbook credited 10% below both conventions | the page, driven, reading the verdict and the explanation | |
| P4 | The page says the interest is right when the credited figure equals the computed one within one rupee, and that sentence sits below the figure rather than above it. | A passbook credited with the computed figure, rounded to the rupee | render check on element order and on the text | |
| P5 | Twelve month rows and the verdict render at 393px with nothing clipped and the verdict figure visible without scrolling past the form. | The default example | no-clipped-text, and a frame at 393px | |

## Abandon condition

If the two conventions differ by more than the page's tolerance for an ordinary passbook and no primary source can
say which one EPFO applies, the page cannot honestly produce a verdict. In that case the verdict is abandoned and the
page ships as arithmetic that shows both figures and says which one the passbook looks like, with no sentence that
calls the credited interest right or wrong. A page that guesses the convention and then calls EPFO wrong is worse than
no page.

## Three expected verdicts, written before the engine exists

Main's instruction, 16 December: state now what the page should say in the three cases that will decide whether it does
what was intended rather than what it happened to do. These are written before the engine, and the suite will assert
them as strings, not as impressions.

**1. The credited interest is correct to the rupee.** Twelve balances, the declared rate, credited figure equal to the
monthly-running-balance computation rounded to the rupee. The page says, in this order: the figure, then that the
credited interest matches the arithmetic on the balances typed, naming the rate and the convention. No hedge, no "may",
no "appears to". The statement to forward says it matches. A reader who is right must be able to leave with that.

**2. The credited interest is short by a few hundred rupees.** Two sub-cases, and they are different sentences:

- *short by the other convention's difference, within one rupee*: the page says the credited figure is what the
  previous-month convention gives, shows that difference as the explanation, and says the gap is a convention and not a
  shortfall. It does not call it an error.
- *short by an amount neither convention explains*: the page shows the gap, states it is larger than the convention can
  explain, and names the assumptions that would make the credited figure right - a month's balance entered one month
  late, a contribution that did not attract interest, a rate lower than the one typed - as things to check, without
  asserting which is true and without the word "wrong" about EPFO.

**3. The balances typed cannot produce the credited figure at all.** Credited interest above what any month-wise
computation on these balances can give at the rate typed. The page says plainly that the credited figure is higher than
these balances can produce, and that the likely reason is on the reader's side of the desk: a month not entered, a
transfer or settlement inside the year whose balance is not in the twelve rows, or a rate other than the one typed. It
refuses to treat the reader's arithmetic as an error and refuses to call the credited figure wrong. This is the case
where a worse page would accuse, and it is the one the abandon condition protects.

## The title, decided before the page

Not EPFO's name. "EPF passbook interest check" in the title and heading, because PF and EPF name the scheme and the
reader searches those words; the organisation's mark stays out of the name. One plain line near the top, above the
first field: an independent check, not affiliated with EPFO, and not able to see the reader's account. The same line
goes in the statement the page hands over.

## If the rate has to come from the reader

If the primary source will not serve, the rate is the reader's input and the page asserts nothing about it. Then the
page must say where on the passbook the rate is printed and what it is called there, so the reader is not left to
guess which number to type. Written here now so the fallback cannot ship without it.

## Revision after the anchor, before any code: the Scheme says which convention, and it is not the one I assumed

Fetched 16 December 2026, after the table above was written and before the engine existed: the text of Para 60 of the
Employees' Provident Fund Scheme, 1952, at https://indiankanoon.org/doc/146511126/. It settles the question the abandon
condition was written for, and it settles it the other way from my reading of the passbook.

Para 60(2)(a) credits interest "on monthly running balance basis" in four parts:

- on the amount at credit on the last day of the preceding year, less sums withdrawn during the current year, interest
  for twelve months;
- on sums withdrawn during the current year, interest from the beginning of the year to the last day of the month
  preceding the month of withdrawal;
- on all sums credited after the last day of the preceding year, interest "from the first day of the month succeeding
  the month credit to the end of the current year";
- the total rounded to the nearest whole rupee, fifty paise counting as the next higher rupee.

So a month's contribution does **not** earn for the month it is credited in; it earns from the first day of the next
month. That is the convention I had written down as the *other* one, the explanation for a gap. It is the Scheme's
convention, and therefore the page's primary computation.

What changes, and what does not:

- **The primary figure** is now computed the Scheme's way: opening balance for twelve months, each contribution from
  the first day of the month after it is credited, each withdrawal only up to the month before it is taken, rounded once
  at the end to the nearest rupee with fifty paise going up. The page calls this the Scheme's method and cites the
  paragraph.
- **The other figure** - interest on each month's closing balance - stays on the page as the comparison, because it is
  the figure a reader gets if they multiply a balance by the rate, which is the mistake the page exists to explain.
- **The inputs change.** Twelve month-end balances cannot express the Scheme's method: the month a contribution was
  credited in is part of the arithmetic, and a balance typed as a total hides a missing month. So the page asks for the
  opening balance, the contribution credited in each month, and any withdrawal with its month - which is what the
  passbook lists - and shows the running balances it derived for the reader to check against their passbook.
- **P1 stands as written**, because it compares the two conventions on the same passbook and that difference is
  symmetric. **P2 stands** with its roles swapped: a passbook whose credited interest equals the closing-balance figure
  is the *overstated* case, and the explained case is now the one that matches the Scheme. P3 to P5 stand.
- **The abandon condition does not fire.** The primary source says which convention applies, so the page can produce a
  verdict. It stays in this file because the next such question will need it.

This is recorded as a premise correction made against a primary source, before any measurement, and the predictions
above are left as they were written.

## The wrong-document case, written before the engine

The three verdicts above are about interest. This one is about the inputs, and it must never become an accusation: a
page that calls a passbook short on the strength of numbers that cannot have come from a passbook is worse than a page
that says nothing.

The page says **these are not the numbers from a passbook** - and stops there, with no interest verdict at all - when
the rows it was given cannot describe a real account:

- a month whose balance falls by more than the withdrawal entered for it explains, since contributions only add and a
  fall needs a withdrawal behind it;
- a month with no balance or no contribution where the other eleven have both, which is a missing month rather than a
  month of no contribution;
- a closing balance that does not equal the opening balance plus the twelve contributions less the withdrawals;
- an opening balance of nothing followed by contributions, which is a first year rather than a twelfth month.

The sentence names the row and the arithmetic that failed - "the balance for September is 12,000 lower than August and
no withdrawal is entered for August or September" - because a reader can act on that and cannot act on "invalid input".
It never uses the word "wrong" about the passbook, and it never shows a verdict figure beside it.

## The tolerance, chosen before any measurement

Both figures the page compares are whole rupees: the Scheme rounds the total to the nearest rupee, fifty paise counting
as the next higher rupee (para 60(2)(a)(iv)). A system that rounds the year's total once and a system that rounds each
month's interest before adding it can differ by up to fifty paise a month, which is twelve rupees over a year.

So the tolerance is **six rupees fifty paise**, and it is derived rather than picked: it is the widest gap the Scheme's
own rounding rule can open between a monthly-rounded and an annual-rounded computation of the same passbook. (This
paragraph first said twelve rupees, which its own derivation does not produce - see the correction below, kept in the
file rather than tidied away.) Inside it, the
page says the credited interest matches the arithmetic on the balances typed, and names rounding as the reason for the
paise-level difference rather than hiding it. Outside it, the verdict proceeds to the explained-or-not question.

A tolerance chosen after seeing a failure is a tolerance chosen to make the failure go away. This one was written down
before the engine existed, with the rule that produces it, and the suite asserts both sides of it: six rupees fifty
paise of difference still reads as a match, six rupees fifty-one paise does not.

## Correction: the tolerance arithmetic, written out

Main read the number against its derivation on 16 December and it did not follow. Fifty paise a month over twelve months
is six rupees, not twelve, and the paragraph above claimed a derivation it had not done.

The arithmetic, explicitly:

    per-month rounding error      0.50 rupees x 12 months  =  6.00 rupees
    annual rounding error         0.50 rupees once         =  0.50 rupees
    widest gap the two can open                            =  6.50 rupees

The tolerance is therefore **650 paise**, not 1,200. The suite asserts both sides of it: a credited figure 650 paise
away from the computed one reads as a match with rounding named as the reason, and 651 paise away does not.

What went wrong is worth keeping: the number was doubled without a reason and then given a derivation that produced
half of it, which is a tolerance chosen by feel wearing a derivation's clothes. The fix is not a wider tolerance, it is
the multiplication written down where the next reader can check it - and a checker whose tolerance cannot be recomputed
from its own stated rule is a checker nobody should trust about a few hundred rupees.

## Measured: the engine, and the defect the oracle found first

The oracle was written from para 60's three terms rather than from the engine's month loop, over 400 generated
passbooks (two seeds, withdrawals included), and it disagreed with the engine on every passbook that had a withdrawal.
The engine was giving a withdrawn sum interest for the month of withdrawal; the paragraph gives it interest only "up to
the last day of the month preceding the month of withdrawal". One month's interest on the amount, on every such
passbook, and invisible to every check that compares the engine with itself.

Fixed, and the suite now compares both figures to the paisa over 400 passbooks, checks the rounding rule at its
boundary, checks the tolerance at 650 and 651 paise, checks that a passbook credited on closing balances is explained
rather than accused, and checks the wrong-document case names its row.

P1's measurement stands as recorded in the table: the gap is twelve months of interest on one month's contribution,
412.50 rupees on the pre-registered passbook.
