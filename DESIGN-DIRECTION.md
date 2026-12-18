# Where the eye lands: the set's art direction

16 December 2026, after the critic scored the set 9.4 with LOOKS binding on three of four pages.

## The decision

These pages have one thing no other calculator in the fleet has: they show their working - tiers of evidence, fetch dates, an anchor that contradicts its own source. That is the differentiator, so it becomes the visual signature rather than a footnote.

**The eye lands in this order, on every page:**

1. **The figure**, at 34px, tabular, in the ink colour. Not the title, not the accent. On a money tool the number is the product.
2. **The one sentence that says what the figure is** - the lead - at body size, muted.
3. **The seal**: the evidence block, full-strength ink at 16px, above a hairline rule, one step below the figure. It is not helper text and must not be styled as helper text. It is the thing that makes the number safe to rely on, and the page should look like it knows that.
4. The inputs and the working.

**Rules that follow from it**

- One type family across the set: `ui-serif, Georgia, "Times New Roman", serif`. One accent: `#8a3b2a`. One card: `#fffdf9` on `#faf7f2`, 12px radius, 1px `#ded6c9`. A page that changes any of those is a different family.
- Every rupee amount is `font-variant-numeric: tabular-nums`. A column of money whose digits do not line up is a column nobody can scan.
- **Nothing above the first field except the title, one line of subtitle and, where it decides whether the tool applies at all, one line of warning.** HRA was putting 619px of prose above its first field; the reader arrives holding a letter and should be typing a number within a screen.
- No pills or badges. Status words are small-caps text in the accent or the bad colour, not a coloured capsule.
- The type scale is named, not computed: 34 figure, 24 title, 16 body, 14 caption. Steps that land on 16.32 and 17.28 are em arithmetic leaking into the stylesheet and they make four pages that agree in principle and differ in fact.

## What was measured before the pass

At 412px, before: title 24px on all four; figure 24px on gratuity and notice, 16px on HRA and loan; prose above the first field 619px on HRA, 349 gratuity, 324 notice, 248 loan; evidence block at 14.4px in the muted colour on all four, the same treatment as placeholder help; loan page on a 760px measure with a 999px-radius green pill and a full-width button while the other three use a 720px measure and a bordered verdict card.
