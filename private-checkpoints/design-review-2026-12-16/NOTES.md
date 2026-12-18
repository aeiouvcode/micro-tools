# Design review of the four held pages, 16 December 2026

Tree this checkpoint was taken from: `81c52b2` (branch `lane-2026-12-13-loan-schedule` / `latest`), with the
changes below applied on top and committed to `lane-2026-12-16-design-review`.

## What changed

- `tests/template-gr.html`, `tests/template-np.html`, `tests/template-rh.html`: `@media(min-width:640px){main{max-width:660px}}`
  added after the `main` rule, and `.framing` raised from `.92rem` to `1rem`. The three pages are regenerated from
  these templates, not edited by hand.
- `loan-schedule-check.html`: the same media query after its own `main` rule (760px, so it narrows further), and the
  verdict word, headline and meta line wrapped in one `aria-live="polite"` container. This page has no generator; it
  is edited directly.
- `DESIGN-REVIEW-2026-12-16.md`: the review, with predictions written before any page was rendered.
- `tests/review-2026-12-16.mjs`: the instrument that produced the table, listed in `tests/retired.json` under
  `pending_decision` because it is not a runner suite yet and should not gate a push before its measure is trusted.
- `tests/retired.json`: that listing, with the reason.

## What the numbers were

Phone instrument (`tests/phone-first.mjs`), before: 1 of 4 held pages passed. After: 4 of 4. The three failures were
`.framing` set at 14.7px, below the 16px floor that instrument applies.

Desktop prose column at 1280, before: 686, 686, 686, 726px, median 88, 85, 62, 103 characters per line. After: 616,
623, 626, 660px, median 70, 85, 61.5, 76.7. The worst paragraph is still 96.3, 93.3 and 106 characters on three of
the four pages: the prediction said 90 and it missed.

Phone renders at 390 were byte-identical for all four after the desktop-only rule, which is the proof that the media
query does not bind on a phone.

## The thing this checkpoint is really about

The four pages are two design generations - three paper/serif pages and one dark page on a self-hosted Aime typeface -
and the newer one is the single page that already passed the phone instrument. Shipping them as one row means shipping
two designs. That decision is written up in DESIGN-REVIEW-2026-12-16.md and was deliberately not taken here.
