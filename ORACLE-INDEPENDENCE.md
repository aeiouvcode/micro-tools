# What the four oracles prove, and what they do not

Written 16 December 2026, in answer to a question the independent critic was told to ask: are the Python oracles
genuinely independent of the page logic, or a second copy of it? The answer is in each oracle's own docstring, and it
is worth stating plainly rather than leaving a reader to infer it from the code.

## The short answer

**Independent in arithmetic. Shared in definition.** Every one of the four says so itself:

- `tests/gr-oracle.py`: "Different arithmetic path, same definition: Decimal with ROUND_HALF_UP where the engine uses
  BigInt with (2n + divisor) / (2 × divisor), and months counted by walking the calendar rather than by the (y, m, d)
  formula."
- `tests/np-oracle.py`: "Different arithmetic path, same definition: Decimal with ROUND_HALF_UP where the engine uses
  BigInt, and the cap applied as a separate step rather than folded into the day count."
- `tests/rh-oracle.py`: "Independence here means a different arithmetic path, not a different definition."
- `tests/ls-oracle.py`: "Written from the definitions in LOAN-SCHEDULE-PRE-REGISTRATION.md, not ported from
  loan-schedule.mjs ... exact rational arithmetic and builds the year sums a different way."

So the crosscheck is a real test of the arithmetic and a real test of the rounding, and it is **not** a test of whether
the rule was read correctly. Two implementations of the same misreading agree perfectly, and this lane has already been
bitten by exactly that: the six-month rule read "4 years 6 months and 14 days" as six months, every assertion agreed
with the engine because the engine was both sides, and what caught it was a case worked outside the code.

## Per page: what differs, what is shared

| page | differs | shared |
| --- | --- | --- |
| gratuity-check | Decimal vs BigInt; half-up by quantize vs `(2n + divisor) / (2 × divisor)`; months by calendar walk vs by formula | the definition of the six-month rule, and that the wage is taken over the divisor typed |
| notice-period-recovery | Decimal vs BigInt; the cap applied as a separate step vs folded into the day count | the definition of recovery, and that it is floored at zero |
| rent-receipt-hra-check | Decimal with an explicit quantize vs BigInt with `(2m + 10000) / 20000` | the three limbs, and that the exemption is the least of them |
| loan-schedule-check | exact `Fraction` vs floating point; year sums built a different way; the oracle reads the EMI the page is given | the monthly interest convention and the year boundaries |

## The gap this leaves, stated rather than papered over

The definition in all four is anchored in the pre-registration's prose and in the page's own copy. **It is not anchored
in a quoted statutory sentence**: none of the four pre-registrations cites a section, and the gratuity page's rule
arrives from the scheme the reader types (days per year, divisor) rather than from an Act the page names.

That means: if the prose definition is wrong, the engine and the oracle will agree with each other, the page will agree
with both, and every suite will be green. The only thing that would catch it is a case worked from the source text.

**The remaining evidence gap, in one line per page**: add one case whose expected figure is worked from the document
that states the rule - a quoted sentence, a published example, or an employer's letter - and put it in the
pre-registration with the arithmetic shown. That is the outside anchor the crosscheck cannot supply, and it is the
next unit's work rather than this one's.

## What this note is not

It is not a retraction. The crosschecks are doing what they claim: a defect in one implementation is unlikely to be a
defect in both, and the arithmetic is genuinely doubly implemented in different numeric systems. The claim being
corrected is only the larger one a reader might infer from "crosschecked against an independent oracle" - that the
rule itself has been independently verified. It has not, and the honest description is "the arithmetic is
independently implemented; the rule is read once".

## The anchor tiers, set 16 December 2026

An anchor is worth what its author is. A second implementation by the same author shares that author's reading of the rule, so agreement between them is evidence about coding slips and nothing about the rule. The tiers, strongest first:

1. **A statute or a tribunal.** The fetched text of the provision, or a reported decision applying it. A figure taken from the words of the rule itself.
2. **A regulator's published worked example.** A ministry FAQ, a circular, an official illustration: someone accountable who published the arithmetic.
3. **A third party's calculator or textbook example.** Another author's implementation. A genuine anchor for a misread rule, because a different author's misreading is unlikely to coincide with mine, but weaker than a regulator: no one is accountable for it.
4. **My own second implementation.** The cross-check. An oracle for coding slips only, and never to be reported as independent verification.

The page's status line names the tier it rests on. A page anchored at tier 3 says "checked against a published third-party example", not "independently verified", and never just "verified". A page with no anchor at any tier says so, and that is a legitimate outcome to report rather than a gap to paper over with a tier-4 case dressed in a citation.

### Tier-3 anchor already in hand for HRA

salary-calculator.in, section 202 page (fetched 16 December 2026): a Level 10 officer, basic pay Rs 67,000 a month, dearness allowance at 63 per cent from 1 July 2026, HRA Rs 20,100 a month (Rs 2,41,200 a year), rent Rs 25,000 a month. Their HRA limb: rent paid less 10 per cent of salary = Rs 3,00,000 - Rs 1,31,052 = **Rs 1,68,948**, and they state that figure as the exempt amount on the old regime. Main checked the arithmetic independently: 67,000 + 63% DA is 1,09,210 a month, 10 per cent is 1,31,052 a year, and the subtraction holds. The HRA page must reproduce Rs 1,68,948 from those inputs or the anchor fails.
