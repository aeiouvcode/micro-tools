# Fleet index - why it took three rounds

The page was correct from Round 10. Every conclusion that delayed it came from the instrument,
not from the page. Three wrong conclusions, in the order they were made:

1. **"suikei-godot is uncapturable"** (Round 11). The measurement stopped at 45 seconds, on the
   engine splash. A start card was one event further: SUIKEI / 翠溪, CLEAR STREAM ANGLER, with a
   TOUCH TO BEGIN button over a drawn river. A loading bar and a start card look alike in a
   screenshot and differ entirely in what they mean. The instrument timed the wait; it never
   looked at what the wait ended in.

2. **"the-acorn produces nothing readable at 45 seconds"** (Round 11). Same shape, different
   cause: a content threshold the page's geometry could never satisfy. The check looked for a
   canvas larger than 320x320 inside a 390-wide iframe, so a healthy page that paints at
   1,852 ms was convicted of a slow load. The threshold was never tested against the page it
   was measuring.

3. **"moss-ink-godot is broken"** (Round 11, retracted Round 12). The click was a synthetic
   dispatched event. Godot builds ignore those. The driver's trusted click renders MOSS / INK
   FIELD STUDY 03, STILL and NEW FIELD buttons, and the page's own hint "LIFT A PLANT AND THROW
   IT · MOVE TO LEAN · CLICK THE MOSS TO GERMINATE". A synthetic event is not an input event,
   and "the click did nothing" was the absence of a click, not a defect in the build.

Rule that follows: before a build is written down as slow, broken or empty, the instrument has to
show a trusted input event, a threshold the page can actually meet, and the state one event after
the one it measured. A defect line on a live build is a claim about someone else's work; it costs
three rounds to retract and it should cost more to write.

State after Round 12: 59 rows, 0 dropped, no build carries a defect line.

4. **"the page is ready"** (end of Round 12). The generator emitted `class=row`; the stylesheet
   targets `.rowA`. The file that would have gone into the repo had no grid, no date gutter and
   no row rules. It was missed because the page that got measured and screenshotted was a copy
   re-typed inline for the browser, and the copy used `class=rowA`. The 27-byte difference between
   the measured copy (12,711) and the generated file (12,684) is what exposed it. Fixed, and the
   real file now verifies at 390 CSS px: 59 rows, grid 44px/296px, 1px rules, first row y=264,
   page 5,391 px, no horizontal overflow, 12,743 bytes.

The pattern across all four: a measurement of something adjacent to the artifact was reported as
a measurement of the artifact. The rule that would have caught every one of them is to measure the
bytes that will actually ship, in the browser that will actually render them, and to reconcile any
number that disagrees with another number before calling the work done.

## Canonical 390 measurement

The serif stack is `ui-serif, Georgia, "Times New Roman", serif`, and Georgia is not on Android.
So the case that matters is the two-line headline, not the three-line one a desktop browser with
Georgia renders:

| | two-line (Android, no Georgia) | three-line (Georgia) |
|---|---|---|
| page height | 5,391 px | 5,466 px |
| first row top | y=264 | y=301 |
| rows fully visible in 844 | 6 | 6 |
| horizontal overflow | none (390 = 390) | none |

Quote 5,391 / 264 as the page's numbers. The 5,466 / 301 pair is a desktop-with-Georgia artifact
and should not be used as the phone case.

## Freshness claim and its limit

The index links to 59 separate repos - one repo per build - so a green index says nothing about
whether those repos are current. The footer sentence "all 59 checked live on 11 december 2026"
claims reachability at build time, and that is all it claims.

On 11 December 2026 at 02:32 a one-off pass compared each live page's bytes with its repo's
current head: sha256 of the served body against sha256 of raw.githubusercontent.com/<repo>/HEAD/
index.html. 59 of 59 agreed. It compares the entry file only, not the assets it loads, and it
cannot see an unpushed commit in a working tree. Results in freshness-20261211.tsv.

5. **"the count is derived, so it cannot drift"** (after deploy, 06:15). The back link read
   "the 34 tools" on the live page while the micro-tools front door said 35. The generator did
   read the front door rather than a typed number - it simply read it at 02:32, and the payslip
   page was added at 05:51. The derivation was right and the moment was wrong. Regenerating fixed
   both the back link and the micro-tools row. The real defect was underneath: on a failed read
   the label fell back to a hardcoded "33" that could have shipped unnoticed. It now falls back to
   no number at all, "all the tools", which cannot be wrong.

Rule that follows: deriving beats typing only when the derivation runs at the moment of shipping.
A build-time read of a neighbour is a snapshot, and a page whose purpose is an accurate count has
to say when the count was taken.

## Committing the generator

gen-fleet.py is self-contained: the copy table and the publish dates are embedded in the file, it
reads no other local files, and it writes fleet.html next to itself. Verified by regenerating in a
directory containing nothing but the script: byte-identical output, sha256 5536cea4e2030d5409e82d
592487d3fac2e480c3ac0bcab081bd8390a191b7c5, 12,743 bytes. It needs network access (it fetches all
59 builds and the micro-tools index); nothing else.

Suggested commit, in the micro-tools repo: fleet.html at the root, gen-fleet.py under tools/,
this file as tools/gen-fleet-NOTES.md.
