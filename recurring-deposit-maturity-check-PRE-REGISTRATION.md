# Pre-registration: recurring deposit maturity check

Written before the first line of page code and committed before the first measurement.
Nothing below is edited after the first measurement except an appended outcome section.

## What the tool is

A reader's recurring deposit matured and the bank credited a figure. The page takes the instalments
and the terms off the passbook, rebuilds the maturity value under a stated rule, and marks each
line against the amount actually credited: MATCH within one rupee, DIFFERS by a stated amount, or
CANNOT CHECK where the terms cannot produce a figure. The artefact is a statement the reader can
send to the branch.

This is the second page of the deposit pair. `deposit-maturity-check.html` covers a lump sum. An RD
is a different calculation, because every instalment earns for a different length of time, and the
deposit page says so and declines to cover it. That refusal is what this page answers.

## The field, measured before any code

Fetched on 2026-12-10 for "recurring deposit maturity amount mismatch bank credited less": a
practical guide, two consumer-court records, a complaint-board page, a bank FAQ, and a guide
comparing projected with actual maturity. None of them takes the amount the bank credited and
recomputes it. Six results, zero tools that do the job. The caveat that a JavaScript-rendered tool
can be invisible to a fetch applies here as it did to the deposit page.

## The stated rule, in one sentence, because the answer depends on it

Each instalment earns from the day it is deposited until maturity, compounded quarterly at the rate
on the passbook with the interest rounded to the paise at every completed quarter, and the months
after the last completed quarter earn simple interest on that balance.

That is the rule the page computes with and the rule it marks the bank against. A second figure is
shown beside it, the one a bank gets by paying simple interest throughout, because some do. Neither
is presented as the correct one. Where the credited figure is consistent with the second and not
the first, the page says which convention the credit is consistent with instead of calling it a
shortfall. Where it is consistent with neither, the difference stands as a question.

## Scope, and what the page will refuse

- **A recurring deposit in whole months, one instalment a month, all instalments the same amount.**
- **CANNOT CHECK, with no figure on any line, when:** the deposit was closed before maturity, the
  rate changed during the term, the deposit was used as security for a loan, no rate of tax at
  source was given, tax at source was given as an amount from Form 26AS rather than a rate, the
  instalment amount changed partway through the term, or the number of instalments paid does not
  match the term.
- **No claim** that a shortfall is owed or recoverable. Arithmetic and a question.
- **Tax at source is never assumed.** No rate given means no figure, for the same reason as on the
  deposit page: a wrong assumption would put a difference on a credit that is correct.

## Shared engine, and the guards that come from tonight

- The money helpers and the date helpers are lifted verbatim from `settlement.mjs` and
  `payoff.mjs`, with the same byte-identity check across the generated pages and the same mutated
  copy that the check must reject.
- The tax-at-source function, the tolerance and the verdict vocabulary come from `deposit.mjs`
  rather than being written a second time, and the build asserts that the lifted text is identical.
- **Stale-state guard, from the defect the deposit page shipped with for one build:** every output
  line is cleared at the start of each render, and a harness check computes a good state, ticks a
  refusal flag, and asserts no rupee figure survives anywhere in the result card.
- **Tree guard, from the bundle that stalled the site:** `tests/packet-check.mjs` runs before every
  bundle and refuses a tracked symlink, anything under `node_modules`, a build artefact, or a
  tracked file naming this machine's tooling paths.

## Predictions

| # | Claim | Predicted value |
| --- | --- | --- |
| P1 | Maturity value, interest and tax at source equal an independent Python Fraction oracle implementing the stated rule, over 5,000 random RDs | 0 mismatches above ₹1 |
| P2 | The two conventions (compounded quarterly per instalment, and simple throughout) differ by more than ₹1 in a large share of cases, so the page must never present one figure as the correct one | at least 80% of the 5,000, with the median and maximum gap reported as figures |
| P3 | The identity holds: total instalments + interest − tax = maturity, in 5,000 of 5,000, and a positive control that perturbs one component by ₹1.01 makes the check FAIL | 100%; the control fires at ₹1.01 and does not fire at ₹1.00 |
| P4 | Verdict reachability on the rendered page: 3 exact credits MATCH, 3 short credits DIFFER by exactly the shortfall, and 7 constructed refusals show CANNOT CHECK on every line with no rupee figure in the card | 13 of 13 |
| P4b | Across the 5,000, exactly the flagged cases refuse and no unflagged case does | 100% of flagged refuse, 0 unflagged refuse |
| P5 | The tolerance boundary is ₹1.00: ₹1.00 reads MATCH and ₹1.01 reads DIFFERS, both on the rendered page | both sides |
| P6 | The page's visible text carries none of the 12 advice terms, and a control sentence is flagged on at least 3 | 0 hits; control flagged |
| P7 | One file: raw under 62 KB, gzip -9 under 27 KB, 2 network requests, 0 other origins, measured on the served bytes | all four |
| P8 | Layout at 320, 393, 430, 431 and 900 px: the verdict card, a line amount, the instalment table, the copy button and the statement render, and the page does not scroll sideways at any width, including with a 120-instalment schedule | 25 checks plus the schedule checks |
| P9 | Every rendered money cell, including every row of the instalment table, uses Indian digit grouping | 0 plain-thousands cells |
| P10 | The copied statement carries the tool URL, every line label, the instalment count and amount, the credited figure, the rechecked figure and the verdict, and nothing the reader did not type or derive | 200 of 200 sampled |
| P11 | Determinism, and identical output under TZ=UTC, Asia/Calcutta and America/Los_Angeles | identical |
| P12 | Generator reproduces the page byte for byte; card added 31 to 32; card count and reachability re-run; favicon link in the new head verified on the served page; packet-check green immediately before the bundle | all six |
| P13 | Competitor gap, measured on the fetched results: of the 6 results for the RD query, 0 take the reader's credited amount and recompute it | 0 of 6, with URLs, and the fetch-visibility caveat stated |

## Every guard, and the perturbation that makes it fire

- **Tolerance guard:** fires at ₹1.01, does not fire at ₹1.00. Both sides, in the harness and on the
  rendered page.
- **Identity guard:** fires on a ₹1.01 perturbation of any single component, 20 constructed cases.
- **Refusal guard:** fires when a flag is set, does not fire when the flags are clear.
- **Stale-state guard:** fires when a figure from a computed state survives into a refusal.
- **Convention guard:** the second figure must appear whenever the two differ by more than ₹1, and
  the copy must name which one the credit is consistent with. The control is a case where they
  differ by more than ₹1 and the credited figure matches the second, which must not be reported as
  a shortfall.
- **Fork guard:** fires on a mutated copy of the shared date or money text.
- **Advice-term scan:** fires on a control sentence containing three of the terms.
- **Tree guard:** fires on a symlink, on `node_modules`, on a build artefact, or on a tracked file
  naming this machine's paths.

## Abandon conditions, decided now

1. If P2 comes in below 80%, the page still ships, because showing both conventions is right
   whether or not they usually differ, and the MISS is reported with the measured share.
2. If a refusal case cannot be made to show CANNOT CHECK with no figure, the page does not ship.
3. If P7 misses twice, the page ships and the MISS is recorded with the actual figure. The bar does
   not move.
4. If the instalment table cannot be made to fit 320 px without sideways scroll at 120 rows, the
   table becomes a count and a first-and-last row rather than a claim that it all fits.

## The test set

- 5,000 random RDs: instalment ₹500 to ₹1,00,000 a month, 6 to 120 instalments, rate 3% to 9.5%,
  tax rate in {0, 10, 20}, credited figure equal to, above, or below the computed maturity by up to
  ₹5,000, and a share flagged for refusal.
- The oracle is Python with `fractions.Fraction` and integer paise, written from the stated rule,
  not ported from the JavaScript.
- The 13 constructed verdict cases, the ₹1.00/₹1.01 boundary pair, the convention control, the
  120-instalment layout case, the mutated shared-text control, the advice-term scan with its
  control, the stale-state case, and the build identity check.
- The page driven through its own DOM for input, copy and layout.

## Outcome

(To be appended after the served-bytes measurement. Predictions are reported as PASS or MISS with
the actual figure; a miss is not a bar that moves.)

## Amendment, before the first measurement

The parent added one guardrail while this document was the only artefact in existence, so it is
recorded here before any code or measurement rather than after.

**The result says what a difference means, in the same words whatever its size.** The result card
carries this sentence whenever it shows a comparison:

> This compares your credit against one stated convention. A difference means your bank used a
> different one: banks differ on stub-period interest, on whether the last quarter compounds, on
> rounding at the paise or the rupee, and on when tax at source is deducted. Ask them which
> convention and which day count produced the figure.

It is in the card, not in a footer, and it does not change with the amount. No "you may be owed",
no shortfall language anywhere in the visible text, and no rupee figure described as missing.

**P6's forbidden set is therefore larger than 12 terms.** It becomes 17: entitled, illegal, you
must, recover, section, §, RBI, ombudsman, unlawful, guarantee, sue, complaint, owed, underpaid,
cheated, lost, shortfall. The control sentence must still be flagged, and the scan must find none of
the 17 in the served page's visible text.

**One consequence for the verdicts, stated before it is measured.** Where the credited figure is
consistent with the simple-interest convention and not with the stated one, the maturity line still
reads DIFFERS against the stated rule, but the headline says the credit matches the other
convention and is shown in the neutral colour, not the warning colour. A bank that pays simple
interest is not making a mistake, and the page must not paint it red.

## Outcome

Measured after the build, on the built page and in a real browser. Nothing here was edited to fit a
prediction. The two predictions that did not come in as stated are marked MISS and the bar stays
where it was.

| # | Result | Measured |
| --- | --- | --- |
| P1 | PASS | 0 of 5,000 above ₹1 against the Python `Fraction` oracle (seed 20261211, integer paise, written from the stated rule, not ported) |
| P2 | PASS | 99.98% of the 5,000 differ by more than ₹1, against a bar of 80%. Median gap 3,352,204 paise (₹33,522.04). Largest 208,160,808 paise (₹20,81,608.08) |
| P3 | PASS | Identity holds in 5,000 of 5,000. The guard fires at a ₹1.01 perturbation and does not fire at ₹1.00 |
| P4 | PASS | 13 of 13 on the rendered page: 3 exact credits MATCH, 3 short credits DIFFER by exactly the shortfall, 7 refusals show CANNOT CHECK on every line with no rupee figure in the card |
| P4b | PASS | 715 of 715 flagged cases refuse; 0 unflagged cases refuse |
| P5 | PASS | ₹1.00 reads MATCH and ₹1.01 reads DIFFERS, both on the rendered page |
| P6 | PASS | 0 of the 17 forbidden terms in the served page's visible text; the control sentence is flagged |
| P7 | MISS on method, numbers under the bar | 60,350 bytes raw, 26,859 gzip -9, 2 network requests (the document and one same-origin favicon), 0 other origins. All four measured on a **local server**, not on the served site, which is what P7 predicted. Two inline `data:` URIs (the font and the copy icon) make no network request and are not counted. To be re-measured on the served bytes after deploy, and the local figure labelled as local until then |
| P8 | PASS | 25 layout checks at 320, 393, 430, 431 and 900 px, plus the 120-instalment schedule at 320 px. No sideways scroll at any width |
| P9 | PASS | 0 plain-thousands cells across every rendered money cell, including every row of the instalment table |
| P10 | PASS | 200 of 200 sampled statements carry the tool URL, every line label, the instalment count and amount, the credited figure, the rechecked figure and the verdict, and none of the 17 terms |
| P11 | PASS | Identical output under TZ=UTC, Asia/Calcutta and America/Los_Angeles |
| P12 | PASS, one clause pending | The generator reproduces the page byte for byte, and `build-rd --check` refuses a page whose suite-nav block is missing. It reports the generator's 59,950 bytes, which is the page before the nav block is injected; the file on disk is 60,350 bytes with the block. The card count moved 31 to 32 and the card count and reachability check were re-run at 32. The favicon link is in the new head; its verification on the served page is the clause that is pending |
| P13 | PASS | 0 of the 6 fetched results take the reader's credited amount and recompute it, with the fetch-visibility caveat stated in the field section |

### Defects found in this build, and what fixed them

1. **The deposited line carried a verdict word.** With no passbook figure to match it read CANNOT
   CHECK, which reads as a refusal of the reader's own arithmetic. The line now carries its amount
   and no verdict word at all.
2. **The instalment table overflowed its box at 320 px.** Fixed with `table-layout: fixed`, explicit
   column widths and `white-space: normal`. That fix then broke the word "Instalment" across two
   lines in the header, which a screenshot caught and no assertion did, so the header became `#`
   and the columns 10/36/54 per cent.
3. **The simple-convention state was painted as a warning.** The headline said the credit matches a
   different convention, while all three comparison lines were still in the warning colour. This is
   the guardrail in the amendment above, and the first version of the check missed it: it asserted
   the element's class, and the class was already neutral while the colour was not. The lines are
   now neutral, the maturity line reads OTHER CONVENTION, and the check compares the computed
   colour of all four marks. Restoring the old markup makes that check fail on both counts, which is
   how it was proved to fire.

### Build-order lesson, recorded because it bit me

The page is built in two steps: `build-rd.mjs` writes the page, then `nav.mjs` injects the suite
navigation block. Running them in the other order leaves the page without the block, and
`build-rd --check` catches it. Any byte size quoted for this page has to say which of the two files
it is: 59,950 bytes is the generator output, 60,350 bytes is what is served.

## Outcome, served bytes

Appended after the page went live, which is the only place P7 and P12's favicon clause could be
settled. Measured twice and independently: by the relay that deployed it, and by me in the cloud
browser at the public URL.

**The page.** HTTP 200, 60,350 bytes decoded, sha256
`dece8360ab7aad9d06b17934609533c0f2b60d150109d0d293feae71b23bc684`, served with
`Content-Encoding: gzip` and a 26,134-byte transfer. The committed file hashes to the same
`dece8360…`, so the served bytes are the committed bytes and every local harness result applies to
what a reader actually loads. The relay's own gzip -9 of those bytes is 26,831 against my local
26,859; 28 bytes of compressor-version difference, with the raw bytes agreeing, which is why the
raw hash is the identity and the compressed size is not.

**P7 is now a PASS on the served bytes**, and the bar never moved. It was recorded above as a MISS
on method because the numbers came from a local server; they now come from the live site. 60,350
raw under 62 KB, gzip under 27 KB, 2 network requests, 0 other origins.

**The request count, with its two definitions named**, because tonight proved they are different
numbers on the same page:

- **Server requests: 2.** The document, and one same-origin `favicon.ico` that answers 200. Zero
  requests to any other origin.
- **Interception events: 4.** The same 2, plus 2 `data:` URIs the browser resolves without a
  network request: the woff2 font at 13,440 bytes decoded, and a 267-byte SVG that Chrome generates
  for `<input type="date">`. Resource timing does not list `data:` URIs at all, which is why a
  resource-timing count says 2 and an interception count says 4. Both are correct about different
  things, and any future claim states which one it counts.
- My own two probe fetches of the page and the index appear as resource entries when I measure this
  way. They are mine, not the page's, and are named here so the count can be reproduced.

**P12's outstanding clause is closed.** `link rel="icon" href="favicon.ico"` is in the served head
and the icon resolves same-origin 200. The index serves 200 at 13,324 bytes, sha256
`5207b87f67db31c50b624ff862bc5beb11baa60a55f7e4b5a3fcbdc2b182c156`, with 32 cards in the served
bytes and a card linking to this page.

**The footer denominator, stated properly.** There are 33 root html files: 32 tool pages and one
index. 32 of the 33 carry the suite footer line and `index.html` is the exception, so the truthful
form of the claim is "32 of 33, the index being the exception", never "31 of 32". Across those 32
the footer line is character-identical, exactly one distinct string. The relay checked that page by
page on served bytes; I re-checked it across the repository files, whose hashes match the served
pages.
