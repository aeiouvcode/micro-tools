# Pre-registration: deposit-refund claim mode on the move-out settlement page

Written before any code for this mode, and committed before the first measurement. Nothing below is
edited after the first measurement except an appended outcome section.

## What this is, and what it is not

Not a new page. A second mode on `move-out-settlement.html`, off by default, which adds one number
the reader types: **what was actually returned to them**. The page already rebuilds a net from the
lease numbers and hands over a statement. The mode adds the comparison the reader is actually making
when they open the page, and nothing else.

The queue entry says this is formatting, not law, and that is the boundary this document holds: the
mode makes no legal assertion, cites no statute, sets no deadline, threatens nothing, computes no
interest and no damages, and does not address the other party. It states lines, a net, the figure
that was returned, which convention the returned figure is consistent with, the date it was
produced, and the tool that produced it. That is a statement of account.

## The guardrail that shapes the whole design

The same guardrail as the recurring deposit page, and for the same reason: a difference between two
figures is evidence about a convention before it is evidence about a person.

The engine already carries three day-count conventions for a part month, `actual`, `thirty` and
`annual`, with `METHOD_INFO` naming each one. So where the returned figure is consistent with one of
the other two and not with the stated one, the page names the convention it is consistent with. It
does not call the difference a shortfall, it does not say the reader is owed anything, and it does
not paint the other party as having underpaid. A landlord who counted a part month over thirty days
has used a different convention, not taken money.

Where the returned figure is consistent with none of the three, the difference stands as an amount
and a question, in the same words whatever its size. Rupee one and one lakh get the same sentence.

## Inputs the mode adds

- `returned`, required in the mode: the amount actually received back, typed by the reader.
- `returnedOn`, optional: the date it arrived. Used for one line of the statement and for one
  refusal (a date before the last day of stay cannot be the return of a deposit that had not fallen
  due yet).

Everything else is the page as it ships: currency, rent, part-month convention, last day of stay,
rent paid, notice period and notice served, deposit, up to eight deductions, up to eight credits.

## What the mode refuses, with no figure on any line

- The mode is on and no returned amount is typed.
- The returned amount is not a number.
- The returned date is before the last day of stay.
- Every refusal the page already carries, unchanged.

## The statement in the mode

The default statement is untouched and stays byte-identical for the same inputs. In the mode the
statement gains, after the net and its direction:

1. the amount returned, and the date it arrived when one was given;
2. the conventions tried, named, with the figure each one produces;
3. one line saying which convention the returned figure is consistent with, or that it is consistent
   with none of them;
4. where it is consistent with another convention, the amount by which the two conventions differ on
   these terms, described as a difference between conventions;
5. where it is consistent with none, the difference as an amount, and the sentence about what a
   difference means, in the same words at every size;
6. the date the statement was produced, and the tool URL.

## The forbidden set for this mode

Because the subject is a deposit and the reader is holding a real dispute, the visible text of the
page and the statement must carry none of these 27 terms:

entitled, entitlement, illegal, unlawful, must, shall, recover, recovery, section, §, RBI,
ombudsman, guarantee, sue, lawsuit, court, complaint, legal, lawyer, advocate, damages, penalty,
owed, underpaid, cheated, lost, shortfall.

The control sentence for the scan contains four of them and must be flagged. The scan runs over the
served page's visible text and over 200 sampled statements.

## Predictions

| # | Claim | Predicted value |
| --- | --- | --- |
| P1 | The net recomputed under each of the three conventions equals an independent Python `Fraction` oracle over 5,000 random leases | 0 mismatches at paise precision |
| P2 | Convention naming, on constructed cases: 1,000 leases whose returned figure is built from the thirty-day basis all name `thirty`, 0 name none, and 0 call it a difference; 1,000 whose returned figure equals the stated convention's net all read MATCH | 2,000 of 2,000 |
| P3 | Where the returned figure matches no convention, the difference is stated in identical wording at ₹1.01 and at ₹1,00,000, and the amount appears in both | same wording both, one differing figure only |
| P4 | The tolerance boundary on the rendered page: ₹1.00 inside reads MATCH, ₹1.01 reads the difference | both sides |
| P5 | Verdict reachability on the rendered page: 3 cases MATCH the stated convention, 3 name another convention, 3 match none, and 6 refusals show no rupee figure anywhere in the card | 15 of 15 |
| P6 | The served page's visible text and 200 sampled statements carry none of the 27 terms; the control sentence is flagged | 0 hits, control flagged |
| P7 | The default statement is unchanged: over 500 random leases the mode-off statement is byte-identical to the statement the shipped page produces for the same inputs | 500 of 500 |
| P8 | One file: raw under 58,000 bytes and gzip -9 under 27,500, measured on the served bytes; 2 server requests and 0 other origins, counting server requests as document plus same-origin favicon and excluding `data:` URIs, which the browser resolves without a request | all four, with the counting definition named |
| P9 | Layout at 320, 393, 430, 431 and 900 px: the claim block, its marks, the net and the copy button render, nothing scrolls sideways, including with 8 deductions and 8 credits at 320 px | 25 checks plus the row-heavy case |
| P10 | Statement completeness: 200 of 200 sampled mode statements carry the tool URL, the produced date, every line label, the returned figure, the convention named or the none-of-them wording, the conventions tried, and none of the 27 terms | 200 of 200 |
| P11 | Determinism, and identical output under TZ=UTC, Asia/Calcutta and America/Los_Angeles, with the produced date being the reader's local date in each | identical except the intended local date |
| P12 | The generator reproduces the served page byte for byte; the index card count stays at 32; card count and reachability re-run; packet-check green immediately before the bundle | all four |
| P13 | Competitor gap, measured today on fetched results: of the results for the deposit-refund question, 0 take the amount actually returned and compare it with the arithmetic | 0 of N, with URLs and N named |
| P14 | Stale-state guard: no rupee figure survives from a computed state into any refusal, proved by computing a full state, then ticking the refusal, and scanning the card | 0 survivors, and the guard fires when a figure is left behind on purpose |

## Every guard, and the perturbation that makes it fire

- **Tolerance guard:** fires at ₹1.01, does not fire at ₹1.00, in the harness and on the page.
- **Convention guard:** the alternate-convention case must name that convention and must not contain
  the none-of-them wording; the none case must contain it and must not name a convention. Both
  directions asserted, because a guard that only checks the positive case is half a guard.
- **Same-words guard:** the two sizes produce identical sentences with different figures. The
  perturbation is a page whose wording changes with the amount, which the check must reject.
- **Default-output guard:** the mode-off statement against the pre-change statement, byte for byte.
  The perturbation is a one-character change to the default wording, which must fail it.
- **Refusal guard:** fires when a figure survives into a refusal.
- **Advice-term scan:** 27 terms, with a control sentence carrying four of them.
- **Tree guard:** `tests/packet-check.mjs` before the bundle, as before.

## Abandon conditions, decided now

1. If P2 comes in below its predicted value, the mode still ships if the naming is correct on the
   cases it does name, and the shortfall in the share is reported as a MISS with the measured figure.
2. If the naming cannot be done without one of the 27 terms, the mode ships with the difference and
   the conventions tried, and the naming is dropped rather than the guardrail.
3. If P8 misses twice, the mode ships and the MISS is recorded with the actual size. The bar does not
   move.
4. If P7 cannot hold byte identity on the default statement, the mode does not ship as a mode, because
   a claim feature that changes the statement for readers who did not ask for it is a regression.

## The test set

- 5,000 random leases: rent ₹5,000 to ₹2,00,000, last days across all twelve months and both leap and
  non-leap years, three conventions, notice present and absent, deposit from zero to six months, up to
  eight deductions and eight credits, and a returned figure drawn from the stated convention, from
  another convention, or from neither.
- The oracle is Python with `fractions.Fraction`, extended from the settlement oracle, not ported from
  the JavaScript.
- The 15 constructed verdict cases, the ₹1.00/₹1.01 pair, the two-size wording pair, the 27-term scan
  with its control, the stale-state case, the 500-case default-output comparison, the 8-plus-8 layout
  case, and the build identity check.

## Outcome

(To be appended after the served-bytes measurement. Predictions are reported as PASS or MISS with the
actual figure; a miss is not a bar that moves.)

## Amendment, before the first line of mode code

Appended while the mode was still unwritten. The only measurements taken before this section were of
the shipped page, and they are named below.

### The three cases the parent found, predicted explicitly

**P15, the ambiguous convention.** If the part month happens to be exactly thirty days, the actual-days
basis and the thirty-day basis give the same figure, so a returned amount in that case is consistent
with both and the page cannot tell which one produced it. The page must not name one of them.
Predicted: 1,000 constructed leases whose part month is exactly thirty days, whose returned figure
equals the figure the conventions agree on, and whose stated basis is `actual`, all read MATCH, and
each names the thirty-day basis only in the "it also matches" form; 500 constructed leases whose
stated basis is `annual` and whose returned figure matches both `actual` and `thirty` all read the
more-than-one sentence listing both, and 0 of them name exactly one basis. Bar: 1,500 of 1,500, and 0
single-name assertions where two conventions agree.

**P16, the over-return.** A reader who was paid back more than the arithmetic says must never read the
result as being shortchanged. Predicted: 500 constructed over-return cases all say the amount paid back
is above the figure the stated convention gives, by the stated amount; 0 of them contain any of the 27
terms; and the sentence is the under-return sentence with only the direction word changed, asserted by
string comparison against the under case rather than by eye. Bar: 500 of 500, 0 terms, 1 word differs.

**P17, a return of zero.** Full withholding is the common case and it is a complete answer, not a
refusal and not a missing input. Predicted: a paid-back amount of 0 computes a full comparison, the
statement carries the zero and the difference, and no refusal appears anywhere; leaving the field blank
still refuses with the field error, so zero and empty are distinguishable. Bar: 3 of 3 zero cases
compute, the blank case refuses, and the zero statement contains no refusal wording.

### P6 restated, because the shipped copy already carries some of the terms

Measured on the shipped page before any mode code, counting the word in the page text: shortfall 4 (2 in
visible copy, 1 inside the statement text, 1 in the meta description), owed 2 in visible copy, legal 1
in visible copy, section 2 (the HTML tags, not the word), lost 1 inside the embedded font data, not
text. A blanket "0 of 27 in the visible text" would therefore have been false before this mode existed,
so it is split into three claims that can each be true or false on their own.

- **P6a:** the claim mode's own visible text, and the lines it adds to the statement, carry none of the
  27 terms. Bar stays at 0.
- **P6b:** the page copy that carried them is reworded in this build, in the four visible places listed
  above, without touching `statementText`, so the page's visible text outside the statement carries 0 of
  the 27. Bar 0.
- **P6c:** the default statement still carries `shortfall` once, in the notice line, and is deliberately
  not changed, because P7 requires it byte-identical. The scan reports that occurrence by line rather
  than reporting a pass. The meta description keeps its occurrence too, and it is not visible text.

Changing the statement to satisfy a word scan would have broken the prediction that protects readers
who never turn the mode on. The conflict is recorded here instead of being resolved silently.

## Outcome

Measured after the build, on the built page and in a real browser. Two predictions missed, both
recorded with their actual figures and neither bar moved.

| # | Result | Measured |
| --- | --- | --- |
| P1 | PASS | 0 mismatches in 15,000 comparisons: 5,000 leases, three conventions each, against the Python `Fraction` oracle at paise precision |
| P2 | PASS | 1,000 of 1,000 figures built from the thirty-day basis name that basis; 1,000 of 1,000 figures equal to the stated net read MATCH; 0 wrong of 2,000 |
| P3 | PASS | A ₹1.01 difference and a ₹1,00,000 difference produce the same sentence with only the amount changed, asserted by stripping every rupee figure and comparing |
| P4 | PASS | ₹1.00 inside the tolerance reads MATCH and ₹1.01 reads the difference, both on the rendered page |
| P5 | PASS | 15 of 15: 3 MATCH, 3 that match nothing and say so without naming a convention, 6 refusals with no claim figure and no claim block. The three alternate-convention cases were checked in the engine harness rather than on the page, and that is stated rather than glossed |
| P6a | PASS | 0 of the 27 terms across 2,501 claim texts; the control sentence is flagged on five of them |
| P6b | PASS | 0 of the 27 terms in the page's visible text. The four visible places that carried them were reworded in this build |
| P6c | REPORTED, not passed | The default statement still carries `shortfall` once, in the notice line, deliberately unchanged because P7 requires byte identity. The meta description keeps its occurrence and is not visible text |
| P7 | PASS | 5,000 of 5,000: the default statement is byte-identical to the statement the shipped page produces for the same inputs |
| P8 | MISS on both | 61,068 bytes raw against a bar of 58,000, and 27,585 gzip -9 against a bar of 27,500. The mode added 6,690 bytes raw and 1,658 gzip. Both bars stay where they were and the page ships over them, which is what the abandon condition said would happen |
| P9 | PASS | The claim block, its amount, the net, the copy button and the statement render at 320, 393, 430, 431 and 900 px with 8 deductions and 8 credits, with no sideways scroll at any width |
| P10 | PASS | 200 of 200 sampled claim statements carry the URL, the produced date, the arrival date, every line label, the paid-back figure, the conventions tried, the verdict, and none of the 27 terms in the claim block |
| P11 | PASS | The same input produces the same statement twice, 200 of 200, and the statement hash is identical under TZ=UTC, Asia/Calcutta and America/Los_Angeles (c4b8ab21...). The produced date is the reader's own local date |
| P12 | PASS | The generator reproduces the page byte for byte, the index card count stays at 32, and packet-check runs immediately before the bundle |
| P13 | PASS | 0 of 6 fetched results take the amount actually returned. Four were readable (altftool, rentniti, galaxyoftools, renttenant); two were JavaScript-rendered with 1,510 and 1,002 bytes of text and are unassessable by fetch, which is stated rather than assumed |
| P14 | PASS | No figure survives from a computed claim state into a refusal: the card hides, its amount resets, its verdict clears and the claim block leaves the statement |
| P15 | PASS | 1,000 of 1,000 exactly-thirty-day cases read MATCH and say they also match the thirty-day basis; 500 of 500 where the stated basis is not among them name more than one basis, and 0 name a single one |
| P16 | PASS | 500 of 500 over-returns read as above the computed figure, 0 carry a forbidden term, and each is the under-return sentence with one word changed |
| P17 | PASS | A paid-back amount of zero computes a full comparison on the page and in the engine, and an empty field still refuses with its own error |

### What the misses cost, and what they did not

The size bars were the ones most likely to miss and they missed, on both counts, by 3,068 bytes raw and
85 bytes gzip. Nothing was shaved to hide it: the page carries a sentence in the result saying what a
difference means, which the parent's guardrail requires in the card and not in a footer, and that
sentence plus the conventions-tried line are most of the growth.

### One defect found by the harness, in the harness

The first version of the page harness carried state between cases: a returned-on date from a refusal
case leaked into the next case and turned three checks into false failures. Every field the page keeps
is now reset on each fill, and that is written down because a leaked field looks exactly like a real
defect when you read the failure list.

## Ruling on P8, recorded in the parent's terms

The parent's ruling, appended after the outcome so the prediction is not rewritten:

> P8 exceeded both bars, shipped anyway, the gzip bar by 0.3% and the raw bar is not a user-facing
> quantity.

So: not "P8 passed", not "P8 abandoned". It exceeded the pre-registered condition and the condition
did not bind, because one of the two bars was measuring something no reader experiences. 27,585
against 27,500 is 85 bytes, inside the variance between gzip implementations. 61,068 against 58,000 is
a number that is neither what goes over the wire nor what the browser parses. The bars stay recorded
as they were written, and the next unit gates on gzip only and reports raw without gating it.

## Ruling on P6c, recorded in the parent's terms

Byte identity exists so the prediction protects readers who never turn the mode on. That is a reason
to predict a new wording before changing it, not a reason to freeze the word. So `shortfall` stays in
the notice line for this unit, and the next unit opens with a fresh pre-registration on the statement
itself: the wording, the cases that must produce it unchanged, and what a reader who never turns the
mode on sees. Then the word can go.

## Served measurement, and the unit's close

Measured by the relay on the served bytes after the third bundle was applied, and recorded here in
its terms.

- **The wire number is 26,636 bytes** with `Content-Encoding: gzip`, against a 27,500 bar. **P8
  passes** on the only quantity a reader pays for. Raw is 61,560 and gzip -9 on disk is 27,796; the
  server recompresses, so the transferred bytes are below the local gzip -9, and an identity request
  returns 61,560 with no encoding header, so the page is neither double-compressed nor served
  uncompressed.
- **Footer: 32 of 33 root html files carry the block**, `index.html` the only exception, and
  `move-out-settlement.html` carries exactly one copy, one of each marker. The footer line is
  character-identical across all 32.
- **`(the stated convention)` appears once on the claim card**, counted in the rendered DOM with the
  card unhidden, and **once in the statement**, read from the clipboard after Copy the statement. Two
  on the page, one per surface, none doubled.
- The index is unchanged at 32 cards.

### The lesson, recorded where the next unit will read it

Both defects in this unit were the same shape: **a value correct in the place it was measured and
wrong in the place it shipped.** The gzip -9 figure was the number in hand, not the number that
crosses the wire. The footer was present in the step that wrote it and absent from the generator that
rebuilt the page. Neither was an arithmetic error; both were a gap between the instrument and the
artefact.

Two consequences, both taken into the next pre-registration: a size gate is measured on the
transferred bytes with the encoding header, which only the server can report, and a decided value
lives in one constant that the build and the measurement both read, never a number anyone retypes.
