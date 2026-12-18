# Every measured fact about epf-interest-check.html, written before the port

Written 17 December 2026 at main's instruction, so that a port onto the shell can be checked fact by fact rather
than by a green suite. Each line names the instrument that produced it. A port that loses one of these and still
passes 131 suites is the failure this list exists to catch.

## Design review (scripts/review-epf-2026-12-17.mjs, 390x844 and 1280x800, DPR 2)

| fact | 390 | 1280 |
| --- | --- | --- |
| horizontal overflow | 0 | 0 |
| median characters per line | 46 | 59.3 |
| worst paragraph, characters per line | 60.1 | 76.7 |
| widest line box | p.framing 356px | p.seal 512px |
| verdict block top | 2043 | 282 |
| statement top (letter state) | 3365 | 2620 |
| rendered text below 16px | 11 elements, all p.note at 14px | same |
| tap targets under 44px | 0 | 0 |
| sticky verdict bar | display block, 89px tall, top = 0 at scroll 1200 | display none |

## Statement box (same instrument, filled with the page's own worked example)

| fact | 390 | 1280 |
| --- | --- | --- |
| clientHeight / scrollHeight | 478 / 478 | 286 / 286 |
| clipped | 0 | 0 |
| box height when filled | 480 | 288 |
| box height when empty | 178 | 178 |
| computed resize | none | none |

## The six states (same instrument, three readings each)

| state | heading | note | copy | statement | balances |
| --- | --- | --- | --- | --- | --- |
| nothing typed | The statement to send | "Nothing to check yet..." shown | disabled, "Nothing to copy yet" | 0 chars | 12 |
| match 18769 | There is nothing to send | hidden | disabled | 0 chars | 12 |
| within rounding 18766 | There is nothing to send | hidden | disabled | 0 chars | 12 |
| convention higher 19181 | The statement to send | hidden | enabled, "Copy it for me" | 826 chars | 12 |
| unexplained short 15000 | The statement to send | hidden | enabled | 848 chars | 12 |
| higher than arithmetic 21000 | The statement to send | hidden | enabled | 822 chars | 12 |

## The bar against the headings

Bar height 89px at 390. At scroll 0 the bar sits in natural flow (bottom 321px), nothing under it. At maximum scroll
(3946px) the bar's bottom is 89px and no heading's box intersects it.

## Payload

Opens "I have checked the interest credited to my provident fund passbook for the year against the method in the EPF
Scheme. The figures are below."; carries "Independent check, not affiliated with the EPFO"; names the letter number
INV-11/2/2021-INV/E-41960/2519 when the declared rate is used and does not when the reader types another rate; carries
no you/your.

## Suites

epf-page 34 checks, example-voice 19, epf-interest 18 checks over 400 passbooks, build-epf --check byte for byte with
two builds agreeing, phone-first reports this page ok, full runner 131 of 131. Page bytes on disk: 39634.

## One row of this list was stale, found by the port's own comparison

The first version of the table recorded the phone verdict top as 1902 and the statement as 3174. Those were measured
before the block collapsed and before the sticky bar's line went to 16px, so they were two builds out of date while
being written down as facts. The port's before/after comparison caught it: stashing the port and measuring the
pre-port page gave verdictTop 2001, sticky 89px and document height 4790 on both sides, which is the check that
matters - the port moved nothing - but it also showed the recorded figure was wrong.

The table now carries the current numbers (verdict 2043, statement 3365 in the letter state at 390; 282 and 2620 at
1280), and the lesson is worth keeping: a list of measured facts is itself a measurement, and it goes stale the same
way a screenshot does.
