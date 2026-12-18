# The review instrument, planted: it fires on a known-present defect and stays quiet on a clean page

Run 18 December against two synthetic documents built for the purpose, in ledger-runs/plant/. Both carry the same 1,508
character paragraph; the only difference is the column it sits in. The instrument was pointed at them with the new
--cases option, so the plant goes through the instrument's own MEASURE function rather than through a copy of it.

| document | width | maxPer | medianPer | widest line | docW | overflow |
| --- | --- | --- | --- | --- | --- | --- |
| wide.html (1200 px column, the defect) | phone 390 | 167.4 | 167.4 | 1198 px | 1216 | **236** |
| wide.html (1200 px column, the defect) | desktop 1280 | 167.4 | 167.4 | 1198 px | 1280 | 0 |
| clean.html (38em column) | phone 390 | 88.6 | 88.6 | 645 px | 980 | 0 |
| clean.html (38em column) | desktop 1280 | 88.6 | 88.6 | 645 px | 1280 | 0 |

TWO MEASURES FIRE, AT DIFFERENT GRANULARITIES, which is what a plant has to show. Characters per rendered line moves
167.4 -> 88.6 between the two documents at both widths, so the measure is computed from the layout rather than reported
from the text length. And the overflow measure catches a second, differently sized defect on the same page: the wide
column is 236 px wider than a 390 px viewport, while the clean page never overflows at either width.

THE CLEAN DOCUMENT IS THE HALF THAT MATTERS. An instrument that fires on everything is not measuring; clean.html reads
88.6 per line and zero overflow, so the numbers above are a difference between two documents rather than a constant.

## What this settles and what it does not

SETTLED: the instrument's per-line measure and its overflow measure both discriminate on a known-present defect at two
sizes, so the numbers it reports about the real pages are measurements of layout rather than of text.

NOT SETTLED, and this is why it is still not a gate: it has no assertions. It prints a report and exits 0 whatever it
finds, which is why it sits in retired.json as an instrument. Promoting it means encoding thresholds - what per-line and
what overflow a page may not exceed at 390 and at 1280 - and running this plant as its own selftest so the gate is proven
to fire before it is trusted to stay quiet. That is the next unit, and the thresholds have to come from the four held
pages' current numbers rather than from a round number.
