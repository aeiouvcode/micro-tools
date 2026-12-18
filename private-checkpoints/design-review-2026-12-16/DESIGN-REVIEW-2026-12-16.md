# Design review of the four held pages, 16 December 2026

Predictions written at 03:26 IST on 16 December 2026, before any page was rendered or opened.

The unit: the four pages the lane holds at the bar - `loan-schedule-check.html`,
`rent-receipt-hra-check.html`, `gratuity-check.html`, `notice-period-recovery.html` - get a phone and a
desktop design review that is measured rather than claimed, because the go-live bar names "phone and
desktop design reviews pass" and the frames that supported the last review died with the sandbox that
made them. A review whose evidence is a file that no longer exists is not a review.

## What is predicted, before measuring

**P1 - the desktop reading measure is too long.** `main{max-width:720px}` with 16px serif gives a
measure near 90 characters. Predicted: all four pages exceed 80 characters per line at 1280, and the
intro/framing paragraph on at least two exceeds 90. The 75-character figure is the top of the range
that reading research supports; 90 is a long line and this fleet is phone-first, so nobody has looked.

**P2 - the phone gate already passes.** `tests/phone-first.mjs` is a runner suite, so predicted zero
font-size, tap-target and contrast failures on all four at 390. If it fails, the gate was not running
on these pages and that is the finding.

**P3 - the verdict is below the fold after the last input.** Predicted: on at least two of the four,
at 390x844, the top of the verdict block after a realistic fill sits past 844px, so the reader types
the last field and sees no answer without scrolling. The page's own scroll behaviour is not a defect
by itself; the question is whether anything tells the reader an answer arrived.

**P4 - the statement is not visible with the verdict.** At 1280x800 predicted: on at least three of the
four, the verdict and the copyable statement cannot both be in one frame. That is the shape the critic
flagged twice on other pages: the reader cannot check what they are about to send against the verdict
that justifies it.

**P5 - no horizontal overflow at either width.** Predicted zero, because `phone-first.mjs` measures it
at 390 and the pages use no fixed-width tables.

## What would make this review worthless

A review that finds only what it predicted. If the pixels show nothing P1 to P5 names, the predictions
were the wrong questions and the review reports that rather than inventing findings. If a prediction
misses, the miss is recorded with the number that missed it.

## Predictions for the two fixes, written before either was made

**P6 - the loan page's verdict is not announced at all.** Found while reading the markup rather than predicted:
`loan-schedule-check.html` puts the verdict in `<span class="verdict" id="verdict">` with no `aria-live` and no
`role`, while its three siblings each carry `aria-live="polite"` on the verdict block. A screen-reader user types
five figures on the loan page and hears nothing when the answer arrives. Fix: one wrapper carrying `aria-live="polite"`
around the verdict word, the headline sentence and the meta line, so the answer is announced once rather than in three
fragments. Predicted: zero pixels change, and both screenshots are byte-identical before and after.

**P7 - the desktop measure narrows to a readable line.** `main{max-width:720px}` gives 688px of running text at
1280, which measured 85 to 96 characters per line on three of the four pages and 108 to 118 at worst. Fix:
`@media(min-width:640px){main{max-width:660px}}`. Predicted after: median at or below 80 characters on all four, and
the worst paragraph at or below 90. If it lands above those, the number chosen was wrong and the doc says so.

**P8 - the phone render does not move.** 660px exceeds the 358px content width of a 390 viewport on every page, so
the media query cannot bind there. Predicted: all four 390 screenshots byte-identical before and after, compared by
sha256.

**P9 - the suite stays green and the new rule is not dead.** `css-audit` calls a rule dead when emptying it changes
nothing at either width; a rule that binds only at 1280 is explicitly accepted as live. Predicted: 120 of 120, with
`css-audit` and `phone-first` both passing.

## What the pixels said, measured

Rendered with `tests/review-2026-12-16.mjs` (puppeteer-core, Chrome), filled with a worked example per page, at
390x844 DPR 2 and 1280x800 DPR 2. "Column" is the widest rendered line box in px; "median" is characters per line
over the paragraphs that actually wrap.

| page | width | column px | median chars | worst chars | verdict top | statement top |
| --- | --- | --- | --- | --- | --- | --- |
| gratuity-check | 390 | 354 | 46.7 | 59 | 959 | 1785 |
| gratuity-check | 1280 | 686 | 88 | 108 | 581 | 1288 |
| notice-period-recovery | 390 | 357 | 46 | 59 | 880 | 1711 |
| notice-period-recovery | 1280 | 686 | 85 | 118 | 602 | 1338 |
| rent-receipt-hra-check | 390 | 356 | 41 | 58.9 | 1336 | 2053 |
| rent-receipt-hra-check | 1280 | 686 | 62 | 106 | 891 | 1538 |
| loan-schedule-check | 390 | 358 | 41.2 | 49.5 | 952 | none |
| loan-schedule-check | 1280 | 726 | 103 | 103 | 599 | none |

## Two instruments were wrong before any finding was

**A single-line element reports its whole length as one line's worth.** The first version divided total characters by
the number of line boxes, so a 60-character `<li>` on one line reported 60 characters per line whatever the column
was. It put `p.note` at 106 on a page whose column had not moved at all between two runs. Fixed by measuring only
text that wraps (two line boxes or more) and by reporting the line box width in px beside it.

**Inline fragments are not lines.** `Range.getClientRects()` returns one rect per line *per inline run*, so a
paragraph with three bold phrases reported more lines than it has and understated characters per line. The px width
of the widest line box is the number that survives both defects, which is why it leads the table above and the
character counts are reported as a second, softer reading.

Both were caught by the same tell: a page whose layout had measurably narrowed reported an unchanged measure. That is
the lane's own rule arriving again from a new direction - an instrument answering a narrower question than the one it
appeared to answer.

## Prediction by prediction

**P1 - confirmed.** All four exceeded 80 characters at their worst line and three of four exceeded 80 at the median,
at 686px of running text. The fourth, rent/HRA, is held down by short grid cells rather than by a short column.

**P2 - wrong, and it was the most useful wrong.** The prediction assumed `tests/phone-first.mjs` gates the phone
because it measures exactly the right things. It is not in `run-all.mjs` at all, and it reports **45 of 56 pages
failing** the fleet today, on body text set below 16px. Measured on the four held pages before this unit: three
failed - gratuity, notice recovery and rent/HRA each set their opening `.framing` paragraph at 14.7px, and rent/HRA
also sets a second one. Only `loan-schedule-check.html` passed. So "phone design review passes" was false for three of
the four held pages, by the fleet's own instrument, and no gate was checking it.

**P3 - confirmed, and worse than predicted.** Predicted "at least two of four" with the verdict past 844px. All four:
880, 952, 959 and 1336px after a realistic fill. On rent/HRA the reader scrolls about half a screen past the last
input before any answer appears, and nothing on the page says an answer has arrived except the polite live region the
three serif pages carry.

**P4 - confirmed.** The verdict and the statement are never in one 800px frame on any page: statement tops are 1288,
1338, 1538 and 2053. `loan-schedule-check.html` has no `#statement` element at all - its copy block uses different ids,
so the instrument reports `none` rather than a number, and that is a naming difference rather than a missing feature.

**P5 - confirmed.** Zero horizontal overflow at either width on all four pages.

**P6 - confirmed.** `loan-schedule-check.html` put its verdict in a bare `<span class="verdict">` with no `aria-live`
and no `role`, while its three siblings each carry `aria-live="polite"` on the verdict block. A screen-reader user
typed five figures and heard nothing when the answer arrived. Fixed with one wrapper carrying `aria-live="polite"`
around the verdict word, the headline and the meta line, so the answer is announced once rather than in three
fragments. The 390 screenshot is byte-identical before and after, which is what an attribute-only change should be.

**P7 - missed, and it stays missed.** `main` narrowed from 720 to 660px at 640 and up. Median dropped 88 to 70 on
gratuity and 103 to 76.7 on the loan page, but held at 85 on notice recovery and 61.5 on rent/HRA, and the worst
paragraph is still 96.3, 93.3 and 106 on three of four. Predicted median at or below 80 on all four and worst at or
below 90; neither was reached. 660px is simply not narrow enough at this type size - the character is about 6.4px
wide, so 660px is roughly 100 characters. Reaching 75 characters means about 512px, which for a form page with a
two-column field grid is a real design decision rather than a CSS tweak, and it is left to the next unit with the
critic's read rather than guessed at here.

**P8 - confirmed for the media query.** All four 390 screenshots byte-identical before and after the desktop-only
rule. Then the framing fix below moved three of them on purpose.

**P9 - the full suite is running when this was written; its result is in the report, not in this file.**

## The change the pixels asked for that was not predicted

The three serif pages set their opening paragraph at 14.7px on a phone, below the 16px floor the fleet's own phone
instrument applies (and below the size at which iOS zooms the viewport on a form focus). Raised `.framing` from
`.92rem` to `1rem` on the three templates. Measured after: **4 of 4 held pages pass `phone-first`**, from 1 of 4
before. That is the one bar axis this unit moved from false to true, and it moved on the surface that matters most.

## The finding that is bigger than any of this, and is not fixed

The four held pages are two design generations, not one row.

| | gratuity, notice recovery, rent/HRA | loan schedule |
| --- | --- | --- |
| body font | `16px/1.55 ui-serif, Georgia, serif` | `17px/1.5 "Aime"` self-hosted inline woff2 |
| palette | paper `#faf7f2`, ink `#22201d`, serif cards | dark `--bg` with a rounded 14px card |
| verdict | `aria-live="polite"` on the block | none until this unit |
| phone instrument | failed, now passes | passed already |

The newer generation is the loan page: it is the one that carried a self-hosted typeface, the one that already passed
the phone instrument, and the one that needed only the announcement. Three of the four cards are the older paper
style. If those four go up as one row under "the documents people are sent", one of them will look like it belongs to
a different site - and it is the one built last.

That is a decision, not a defect to fix quietly: either the row ships in two generations and looks it, or the three
older pages are re-skinned to the newer one, which is a unit that touches three pages, three templates and every
suite that asserts their layout. It is recorded here as the next unit's first question rather than started with the
time left in this run.
