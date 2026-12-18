# Two numbers, not one: what a new tool costs, and what lifting the 41 costs

Main asked for both side by side so the choice between them is made on two numbers. One of them is not measured yet
and this document says so rather than estimating it into existence. The other is now measured well enough to price.

## Number one: cost to build one new tool from the shell

Not measured yet. The unit is queued: pick a canary under the moat filter, pre-register it, build it on the shell,
and count commits, lines added to the page, test scripts and wall-clock from first commit to at-standard.

What is known, from the last three builds before the shell existed:

| page | commits | lines added | test scripts |
| --- | --- | --- | --- |
| epf-interest-check | 7 | 719 | 5 |
| ssc-fit | 8 | 267 | 3 |
| notice-period-recovery (after critic and design review) | 22 | 730 | 9 |

The claim the shell makes is that the fourth tool lands nearer the first row than the third. It cannot be priced
before it is built, and a guess dressed as an estimate is the thing this lane keeps catching itself doing.

## Number two: what lifting the 41 below the phone floor costs

Measured with the fleet's own gate, 17 December 2026.

| fact | count |
| --- | --- |
| pages below the 16px body floor | 41 of 58 |
| body-text elements below 16px across all 41 | 139 |
| tap targets under 44px across all 41 | 0 |
| contrast failures | 0 |
| horizontal overflow failures | 0 |
| of the 41, generated from a template | 15 |
| of the 41, hand-written | 26 |
| distinct sub-16px selectors across the 41 | 80 |

So the backlog is not a redesign and it is not a layout problem. It is 139 pieces of small type: no tap target fails,
no contrast fails, nothing overflows. The causes are concentrated rather than scattered:

| selector | pages |
| --- | --- |
| `footer` | 32 |
| `.about` | 26 |
| `.note` | 25 |
| the suite-navigation block written by `nav.mjs` | 24 |
| `table` | 21 |
| `.card small` | 16 |
| `.error` | 13 |
| `.sub` | 12 |
| `.framing` | 10 |

The two largest causes are **generated**: the footer and the suite-navigation block are written by `nav.mjs` into
every page, so one generator change reaches 32 and 24 pages respectively, and `nav.mjs --check` then proves the tree
settles. The remaining causes are eight or so classes in page CSS.

## How the lift should be priced rather than guessed

Do two pages by hand, one generated and one hand-written, timing each from first edit to a green `phone-first` on that
page, and count the commits and lines. Multiply by the shape of the distribution above - 15 template edits, 26 page
edits - and that is the estimate. Two pages is an hour's work and it turns the second number into a measurement
instead of a range.

## The comparison to make once both exist

- If a new tool costs 7-8 commits on the shell and a page of the lift costs a single CSS rule plus a re-run, the 41
  are worth doing first: they are existing pages on the only device he judges on, and 139 small-type elements is a
  bounded, mechanical job.
- If a new tool still costs 20-30 commits, the shell is not carrying the expensive part, and the answer is to keep it
  for pages that genuinely need a state machine rather than port 41 pages through it.
