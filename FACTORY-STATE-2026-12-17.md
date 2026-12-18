# What the factory is, measured from the tree, 17 December 2026

Written because main asked whether this is a factory or one very good page, and the answer has to come from the repo
rather than from a plan. Every number below was counted in the tree at 922fa5c.

## How many tools, and how many at this standard

| measure | count |
| --- | --- |
| root html pages | 58 |
| tools by the hub's own count (13 cards + 33 in the plain list, `fleet-count.mjs`) | 46 |
| pages carrying the "How this was checked" provenance paragraph | 5 |
| pages passing the 16px phone floor (`phone-first.mjs`) | 17 of 58; 41 fail |
| pages with a verdict block | 22 |
| pages with `aria-live` on the answer | 30 |
| pages with a letter/statement box | 34 |
| pages with a copy control | 27 |
| pages with a privacy line | 21 |

No two of those apparatus counts agree, and that is the finding: the parts that make a page meet the bar are carried
page by page, not inherited. Five pages have the provenance paragraph - the four set pages plus `ssc-fit`, all
deployed and scored, and the passbook page, which is the fifth and is held.

## What a new tool costs, from the last three rather than estimated

| page | commits | lines added to the page | test scripts naming it |
| --- | --- | --- | --- |
| epf-interest-check | 7 | 719 | 5 |
| ssc-fit | 8 | 267 | 3 |
| notice-period-recovery | 22 | 730 | 9 |

A first cut is 7 to 8 commits, 270 to 720 lines and 3 to 5 test scripts. A page that has been through the critic and
the design review is 20 to 30 commits and about 10 test scripts. The delta between those two is the real cost of the
standard, and it is roughly three quarters of the total.

## What is shared and what is copied

Shared, genuinely: 26 page templates and 26 builders, so half the pages are generated rather than hand-written; one
`rates.json` that every page's statutory figures are checked against; the footer and nav generator; the guards and
probe harness; one `run-all.mjs` with a suite floor.

Copied, per page: 25 of 58 pages define their own money formatter; every page carries its own inline `<style>` block,
2,156 lines of inline CSS in total; the verdict block, the letter box, the privacy line and the copy control are
re-implemented in each page that has them.

## The answer

A very good page and a half-factory. The generator covers the chrome - footer, nav, rate line, page scaffolding - and
stops there. The part that meets the bar - the verdict, the letter and its collapse, the voice rules, the provenance
paragraph, the design review - is rebuilt per page, which is why five pages have it and forty-one sit below the text
floor. The standard is a per-page achievement today, not an inherited one.

## The one unit that would change the cost curve

Extract the check-page shell - the verdict block with its live region, the letter block with its collapse and its
disabled state, the money formatter, the voice helper, the privacy line - into the template the builders already
consume, and port one existing page onto it as the proof. A new tool would then start at the standard instead of
arriving there after twenty commits, and the six apparatus counts above would collapse into one.
