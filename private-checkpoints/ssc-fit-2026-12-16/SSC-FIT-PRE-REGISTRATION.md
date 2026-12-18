# Pre-registration: a photograph and signature fitter for SSC uploads

Written 16 December 2026 at 05:24 IST, before the page exists. Nothing below is edited after measurement; a miss
stays in the table and the copy changes.

## The person, and what they do with it

Someone filling an SSC online application on a phone, holding a photograph taken on that phone and a signature
scanned or photographed on paper. The portal rejects the upload with a number: "file size should be 20 KB to 50 KB",
"10 to 20 KB". They have no way to produce a JPEG at a size they cannot see, and the application deadline is what it
is. When the upload fails they do not know which of the four constraints they broke.

What they do with the output: a file they can upload, and one sentence saying what it is and what it is not.

## Why this is not a one-prompt page

The constraints are published in centimetres and kilobytes, not pixels, and SSC publishes no DPI. So the pixel size
is not a fact that can be looked up - it is a consequence of a DPI the candidate's scanner chose, and any page that
prints "413 x 531" without saying so is guessing at a number the Commission never published. The hard part is not
the canvas crop; it is knowing which document says what, and refusing to invent the rest.

The second hard part is the arithmetic: a clean photograph at the stated dimensions can compress *below* the minimum,
and a minimum is a rejection just as much as a maximum. Hitting a window from both sides needs the dimensions to move,
not just the quality.

## Sources, read today rather than remembered

- SSC notice, Junior Engineer Examination 2022, 12.08.2022, ssc.nic.in: photograph JPEG 20 KB to 50 KB, dimension
  about 3.5 cm x 4.5 cm; signature JPEG 10 to 20 KB, dimension about 4.0 cm x 2.0 cm.
- SSC instructions, 24.09.2021, ssc.nic.in: photograph face about 40 per cent of the area, no cap, no spectacles,
  both ears visible; signature 4.0 cm x 3.0 cm in the same document's upload panel.
- SSC FAQ, 08.03.2019, ssc.nic.in: signature 4.0 cm x 3.0 cm, and the signature should occupy at least 75 per cent of
  the frame.
- SSC instructions to candidates for uploading signatures, 15.08.2024, ssc.gov.in: signature should occupy at least
  80 per cent of the box.
- SSC important instructions, 22.07.2018, ssc.nic.in: left thumb impression JPEG 10 KB to 30 KB where Aadhaar is not
  given; disability certificate 20 KB to 50 KB.

**The two signature heights disagree** - 2.0 cm in the 2022 notice, 3.0 cm in the 2019 FAQ and the 2021 instructions.
That disagreement is the reason this page exists in the shape it does: it prints both, says which document each comes
from, and does not pick one.

## Predictions, before the code

**P1 - the window is hit from both sides on every image tried.** Over a corpus of 24 synthetic images (flat, noisy,
gradient, high-contrast text) at both targets, every output lands inside [min, max] and is a JPEG the browser can
decode back at the stated dimensions. Predicted 24 of 24.

**P2 - the aspect ratio is exact to one pixel.** For the photograph, width:height within 1px of 7:9; for the
signature, within 1px of 2:1. Predicted 24 of 24.

**P3 - nothing leaves the device.** Predicted 0 requests off the page's own origin, and no `fetch`, `XMLHttpRequest`
or form submission in the source.

**P4 - one-thumbed at 412.** Every control at least 44px tall, no horizontal scroll at 412, the whole task doable in
four taps: choose file, pick panel, adjust, download. Predicted pass on the fleet's own phone instrument.

**P5 - the page is under 25 KB brotli.** It has no font payload, no framework and no icon set.

**P6 - the number that says whether it worked, written down before it ships.** A stranger on a phone finishes in
under 90 seconds and produces a file they upload without a second attempt, and after publication the page reaches
**300 sessions in its first 30 days with at least 25 per cent completing an export** (75 exports), read from the
host's own request counts plus a single event counted locally in the page. Both halves are needed: traffic without
exports is curiosity, exports without traffic is a page nobody finds. Neither can be read before the page is
published, and publishing is on hold, so the first measurement that can be taken is P1 to P5.

## What would make this worthless

If the page prints a pixel size and calls it the Commission's, it is the thing it is meant to replace. If it picks
one of the two signature heights without saying so, it is guessing at a rule that decides whether an application is
accepted.

## Measured, after the code

**P1 - met, on the second attempt.** The first run of the gate failed 2 of 24: a 600x800 noise image on both panels
came back "not fitted". The cause was mine and it was a real bug, not a corpus problem - when no quality fitted under
the maximum, the search recorded no `best` and then read that null as "too small", so it scaled the pixel count
*up* on an image that was already too large. Fixed: a null `best` means fewer pixels, not more. The gate then reported
24 of 24 inside the window.

**P2 - met, on the second attempt.** 19 of 24 held the shape to one pixel; the five misses were the signature at
aspect 1.9989 against 2.0000, because the width was rounded first and the height derived from it, which lets the error
grow with the pixel count. Fixed by taking the height from the target and the width back out of the ratio, so the
error is half a pixel at any size. 24 of 24 after.

**P3 - met.** The page carries no `fetch`, no `XMLHttpRequest` and no `<form>`, and `no-external` loads all 57 pages
with 0 requests off their own origin.

**P4 - met.** `phone-first` passes the page: no body text under 16px, no tap target under 44px, contrast clear,
no horizontal scroll. One failure on the first pass - the source table was set at `.95rem`, 15.2px - fixed to `1rem`.

**P5 - met.** 4,329 bytes brotli, against a predicted 25 KB ceiling.

**P6 - not measurable yet, and that is the honest state.** The 300-sessions-in-30-days and 75-export figures need the
page published, and publishing is on hold until the owner answers the disclosure. What can be said today: the file
it makes through the real file input on a synthetic photograph was 22.8 KB at 614 x 790 px, inside the window, and the
page reported the 447 dots per inch that pixel count implies rather than asserting one.

## The one thing this page refuses to do, and why that is the product

The two SSC documents disagree on the signature height - 2.0 cm in the 2022 notice, 3.0 cm in the 2019 FAQ and the
2021 instructions. A page that picks one is guessing at a rule that decides whether an application is accepted. This
one prints both, names the document each comes from, and fits whichever the reader picks.

## Added after main's read, 05:28 IST

**Order by date, and say which is most recent.** The table now carries a Date column and is sorted newest first, and
one sentence follows it: the 2022 notice is the most recent of the four and says 2.0 cm; the 2021 instructions and the
2019 FAQ predate it and say 3.0 cm; where they differ the later document is the one most likely to govern, and the
notice for the reader's own examination is the one that actually does. That is presenting the conflict *and* the order
a reader would otherwise have to work out, without picking for them - which this page still cannot do, because it does
not know which examination they are applying for.

**A date on the page, and a gate that makes it rot loudly.** The page prints "Checked against ssc.nic.in and
ssc.gov.in on 16 December 2026" and carries it as `data-checked="2026-12-16"`. `ssc-fit-gate.mjs` now reads that
attribute and fails when it is more than 365 days old, warning past 120. A page whose whole value is current rules
cannot pass indefinitely on a date nobody renewed.

`SSC-FIT-SOURCES.md` holds the re-check procedure: the four URLs, the three figures to compare, what to do when a
figure changed (keep the old row, add a sentence naming the change and its date) and what to do when a source has
disappeared (say so rather than dropping the row). An unverifiable figure is worse than a dated one.
