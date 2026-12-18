# Design review of the passbook page, 17 December 2026

Predictions written at 03:47 IST on 17 December 2026, before `epf-interest-check.html` was rendered, opened or
measured in this run.

The unit: the go-live bar names "phone and desktop design reviews pass". The four set pages got theirs on
16 December (`DESIGN-REVIEW-2026-12-16.md`). The passbook page was built after that review and has never had one.
This is that review, and it is the same instrument on a new page rather than a new instrument.

## What is predicted, before measuring

**P1 - the desktop measure is capped, and the cap holds.** From 640px up the page caps paragraphs at `64ch`
(line 14), so predicted: median characters per line at 1280 at or below 70, and the worst paragraph at or below 80.
The sibling pages measured 85 to 108 before that cap existed. If a paragraph exceeds 80 here, the cap is not
binding and it is not doing what its presence suggests.

**P2 - the 16px floor passes on the paragraphs the gate counts, and the page still carries 14px text.** `.framing`
is `1rem` and inputs are 16px, so predicted `tests/phone-first.mjs` passes this page. `.note` is `.875rem` (14px) and
appears at least six times, including the line that says the rate was read in a reproduction rather than on the
EPFO's own site. Predicted: the gate does not count `.note`, and the count of rendered text below 16px is not zero.

**P3 - the verdict is far below the fold on a phone.** Twelve month cells plus four fields sit above it. Predicted:
after a realistic fill at 390x844 the top of the verdict block is more than 1400px down the document.

**P4 - the statement and the verdict are never in one desktop frame.** Predicted: at 1280x800 the statement's top is
more than 1200px down, so a reader cannot check what they are about to send against the verdict that justifies it.

**P5 - no horizontal overflow at either width.** Predicted zero at 390 and 1280.

**P6 - at least one button is under the 44px tap target.** The page gives `min-height:48px` to
`input,select,textarea` only (line 28), so the two buttons - "Copy it for me" and "Clear these figures" - take their
height from padding alone. Predicted: at least one of them measures under 44px at 390.

## What would make this review worthless

A review that finds only what it predicted. If the pixels show nothing P1 to P6 names, the predictions were the
wrong questions and this document says that instead of inventing findings. A prediction that misses keeps its row and
is recorded with the number that missed it. Any fix made off the back of this review is re-measured on the same
instrument and the before/after numbers are both kept.

## What the pixels said, measured

Rendered with `scripts/review-epf-2026-12-17.mjs` (puppeteer-core, Chrome), filled with the page's own worked
example - opening 2,00,000, twelve months at 5,000, rate 8.25, and the credited figure read back from the page's own
monthly-running-balance output and typed into the field being checked - at 390x844 DPR 2 and 1280x800 DPR 2.

| page | width | main px | median chars | worst chars | verdict top | statement top | doc height | overflow |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| epf-interest-check | 390 | 390 | 46 | 60.1 | 1902 | 3174 | 5092 | 0 |
| epf-interest-check | 1280 | 1040 | 59.3 | 76.7 | 282 | 2620 | 4150 | 0 |

Rendered text below 16px: 11 elements at both widths, all of them `p.note` at 14px. Tap targets under 44px at 390:
zero. `tests/phone-first.mjs` passes this page and still reports the fleet's recorded 41 of 58 failing, unchanged.

## Prediction by prediction

**P1 - confirmed.** Median 59.3 characters per line at 1280 and the worst paragraph at 76.7, both inside the
predicted bounds. The page does not use the 720px column the four set pages were reviewed at: from 1024px up its
`main` is 1040px wide in two columns, and the 64ch cap is what holds the running text to a readable measure. The
widest line box on the page is the 878-character `p.seal` at 512px, which is the cap doing its job rather than a
column defect.

**P2 - confirmed, with the gate's own verdict.** `phone-first.mjs` reports the page `ok` - body text is 16px and the
page has no contrast failures - and the count of rendered text below 16px is 11, every one of them a `p.note` at
14px. The rate's provenance sentence, which is the most load-bearing secondary text on the page, is one of them. The
gate does not count `.note`; a reader at arm's length does.

**P3 - confirmed.** The verdict's top is 1902px down a 390-wide document, against a predicted 1400. Twelve month
cells and four fields sit above it.

**P4 - confirmed.** At 1280x800 the verdict is at 282 and the statement at 2620: the reader can see the answer or the
thing they are about to send, never both. This is the shape the critic flagged on the four set pages, and the
two-column desktop layout does not fix it because the statement sits below the balance table.

**P5 - confirmed.** Zero horizontal overflow at either width.

**P6 - MISSED, and it stays missed.** Predicted at least one button under 44px because only
`input,select,textarea` carry `min-height:48px`. Measured: zero tap targets under 44px at 390, on both buttons. The
prediction was wrong about how the buttons size themselves - 16px text plus the page's padding clears 44px - and the
row stays in this document as a miss.

## Found, not predicted: the statement was clipped inside its own box

The screenshot of the statement showed a box that ended mid-sentence - "Credited during the year, twelve months:" and
then the border - with nothing saying there was more. Measured before any fix: a 709-character statement in a 178px
box, `scrollHeight` 478 against `clientHeight` 178 at 390 (300px hidden) and 286 against 178 at 1280 (108px hidden).

That is the lane's own class of defect, not a new one: text lost inside the control that exists to carry it. The page
is generated, so the fix went into `tests/template-epf.html` and the page was rebuilt: the statement box now sizes
itself to its content on every update and on resize, with the two 1px borders added because `scrollHeight` excludes
them and the box landed 2px short without it.

Measured after, same instrument:

| width | clientHeight | scrollHeight | clipped | box height before -> after |
| --- | --- | --- | --- | --- |
| 390 | 478 | 478 | 0 | 178 -> 480 |
| 1280 | 286 | 286 | 0 | 178 -> 288 |

The empty state still falls back to the 180px minimum, so a page with nothing typed in it does not reserve half a
screen. The screenshot after the fix shows the whole statement, ending with the letter number and its date.

## What this review does not claim

It does not claim the page meets the bar. The bar needs an independent critic's score, which this page does not have,
and two limits the page states about itself are still open: the rate is read in a reproduction of the EPFO order
rather than on the EPFO's own site, and the browser could not reach the EPFO to change that in this run (two configs
tried: one timed out at the daemon, one could not start, and the site answers a scripted fetch with 403). `rates.json`
still records `pf.interest.rate` as `provenance: "reproduction"`, which is the honest value.

## Three changes made on main's read of the frames, 17 December 04:00 IST

**The statement now opens with a sentence.** Its first line was a noun phrase with no subject and no verb, and the
reader of that text is not the person using the page - it is pasted into an email to payroll or a grievance. The
reader's own statement now opens "I have checked the interest credited to my provident fund passbook for the year
against the method in the EPF Scheme. The figures are below." Everything below that line is unchanged. The example
state keeps its own opening and the phrase "A worked example, not your passbook", because `tests/example-voice.mjs`
requires that phrase and sweeps the rest of the payload for any pronoun naming a reader.

**The verdict travels with the reader on a phone.** A sticky bar above the form shows the same amount and the same
verdict sentence, rendered from the same computed result in the same call, so the two cannot drift; it is
`aria-hidden` so the one live region still announces the answer once. Measured at 390: displayed, 85px tall, and at
the top of the viewport (top = 0) with the page scrolled to 1200. At 1280 it is `display: none`, because the desktop
layout already puts the verdict beside the fields. Its verdict line is 16px: at 14px it made the page fail
`phone-first.mjs` on body text, which is the gate working rather than a nuisance.

**The statement box has no drag handle.** `resize: none`; it sizes itself, so a resize handle inside it was a control
that did nothing a reader needed and read as unfinished.

Re-measured after all three: statement clipped 0 at both widths, sticky bar matches the verdict block text at both,
`epf-page.mjs` 28 of 28, `example-voice.mjs` 26 of 26, `build-epf --check` byte for byte. `phone-first.mjs` passes this
page and still reports the fleet's 41 of 58, unchanged.

## The letter is offered only where it has a recipient, 17 December 04:05 IST

Predictions written before the change was made. Six states, three readings each: the verdict line, whether copy is
enabled, and the statement's length. The claim the collapse makes is that two of the six rows lose their letter and
their button, and that the working stays in all six.

| state | predicted verdict line | predicted copy | predicted statement | measured |
| --- | --- | --- | --- | --- |
| nothing typed | unchanged | disabled, "Nothing to copy yet" | empty, 0 chars | as predicted |
| match (18769) | unchanged | disabled | empty, 0 chars | as predicted |
| within rounding (18766) | unchanged | disabled | empty, 0 chars | as predicted |
| convention higher (19181) | the rewritten sentence, no third party | enabled, "Copy it for me" | built | as predicted, 826 chars |
| unexplained short (15000) | unchanged | enabled | built | as predicted, 848 chars |
| higher than arithmetic (21000) | unchanged | enabled | built | as predicted, 822 chars |

Predicted six of six, measured six of six. Two readings the predictions did not name, both checked because the
collapse could have taken them with it: the twelve month rows and the twelve derived balances are still present in
every state (12 and 12), and the sticky bar still matches the verdict block in every state.

The heading changes with the state - "There is nothing to send" in the two agreeing states, "The statement to send"
otherwise - because a heading promising a statement above a line saying there is none is the same defect one level up.

**The two suites that changed, and why.** `example-voice.mjs` moves this page from its example-payload list to its
no-example list: the page no longer ships a payload at load, so there is nothing there to attribute to a reader.
`epf-page.mjs` loses three at-load payload checks and gains six: no statement at load, copy disabled, the block naming
why, the collapsed block in the match case, and - in the difference state, where a payload exists - the independence
line, the opening sentence and the absence of second person. epf-page goes 28 to 33 checks, example-voice 26 to 19, and
the seven that existed only for a payload that no longer exists moved rather than being dropped.

## The heading is the message, 17 December 04:10 IST

Main's read of the match frame: the same fact was stated three times in one screen - the verdict bar, the heading,
and the line under it. The line restated the verdict the bar already gave, which is explaining the obvious.

Match and within-rounding states now show the heading alone. The empty state keeps its one line, because there the bar
has no verdict to give and "Nothing to check yet" is information rather than a restatement. Re-measured on the same
six states: the two agreeing states read heading "There is nothing to send", note hidden, copy disabled, statement 0
characters; the three difference states are unchanged at 826, 848 and 822 characters with copy enabled; the twelve
month rows and twelve balances are present in all six.

**The sticky bar against the headings, measured.** Bar height 89px at 390. At scroll 0 the bar is in its natural
position (bottom 321px) and nothing is under it. At the maximum scroll (3946px) the bar's bottom is 89px and no
heading's box intersects it. A heading cannot be left permanently half-visible at either extreme, which is the defect
that would have mattered; a heading passing under the bar mid-scroll is what a sticky bar does.
