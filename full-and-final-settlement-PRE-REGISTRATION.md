# Pre-registration: full-and-final settlement statement

Written 10 Dec 2026, before any page code exists and before the first measurement. Nothing
below is edited after measurement: a miss stays in the table as a miss and the copy changes
to match what was measured.

Published alongside the tool, as `full-and-final-settlement-PRE-REGISTRATION.md` at the
repository root. The settlement statement's pre-registration keeps the root name
`PRE-REGISTRATION.md`; later tools get their own file rather than overwriting it.

## What the tool is

A person has resigned. Their employer owes them a final settlement and has offered a
number. The tool turns the numbers of that exit into one statement the person can send to
HR or their employer: salary to the last working day, leave encashment, notice recovery or
notice pay, and then only if the reader says so, bonus proration and gratuity, less the TDS
and the recoveries the employer claims, plus anything already paid, ending in one net with
a direction.

The explainer is not the product. The reader's own numbers and the artefact are.

## The five lines, and why three is enough

Computed lines, unconditional, present in every statement:

1. **Salary to the last working day** - monthly gross times days worked divided by the
   employer's basis (calendar days or 30-day), from numbers the reader types.
2. **Leave encashment** - leave days left times the basis the employer uses (gross / 30 or
   basic / 30), a choice the reader makes because the policy decides which.
3. **Notice pay or recovery** - shortfall days times the basis, capped at the notice period.

Computed lines, conditional, present only when the reader turns them on:

4. **Bonus proration** - annual bonus times months served divided by 12, behind a tick that
   is off by default, because many employers do not prorate a bonus for someone who resigns.
5. **Gratuity** - 15/26 times (basic + DA) times years, behind a "5 years or more" tick.

Typed, never computed: **TDS** (the figure the employer deducted, or the reader's estimate;
deriving it needs regime, declarations and slabs, so the page shows what the reader types
and says the employer's figure governs) and **employer recoveries** (loan, asset, bond,
notice already recovered). Typed credit: **amounts already paid**, which stops the same
money being counted twice.

The split is 3 unconditional + 2 conditional, and that is enough: salary, leave encashment
and notice are the three lines every settlement letter in India actually contains. A reader
who ticks neither conditional line still gets a real, forwardable statement. The
conditional lines are conditional because the ENTITLEMENT is conditional, not because the
arithmetic is weak.

## What "done" means

Graded side by side against the best online alternative, on the same questions, at the same
viewport. The bar is the same as the last two tools: **overall 9.5 or better with no axis
below 9.** Authority stays at 3, tracked as a distribution metric and never a go-live gate.

| Axis | What a 9 or better requires |
| --- | --- |
| Arithmetic correctness | 0 mismatches against an independent implementation; 0 statements that fail to add up |
| Coverage of the exit | salary, leave, notice, bonus, gratuity, TDS, recoveries, paid amounts, one net |
| The artefact | readable in WhatsApp, carries the tool URL, forwardable without the page |
| Input handling and errors | every invalid path gets its own inline message and clears the statement |
| Mobile layout at 320 and 393 | nothing clips, no sideways scroll, every figure rendered, both directions |
| Weight and requests | one file, one request, no other origin, under 60 KB raw |
| Privacy | nothing typed leaves the page; no storage; no third party |
| Explaining the arithmetic | every line shows its own derivation, in the page and in the forwarded text |
| Output you can use | one button, plain text, ready to paste |
| Accessibility | 0 unnamed controls, headings in order, contrast measured on every pair used |
| Authority and provenance | 3, tracked, not gated |

## Shared engine, and which of the two it is

The notice arithmetic on this page and the notice arithmetic on the settlement page are the
same question, so they will be **literally the same code**: this page imports
`noticeCharge`, `dailyRate`, `daysInMonth`, `roundFraction` and `formatMoney` from the
existing `settlement.mjs` at the repository root rather than restating them. The build
inlines that engine into the page the same way the settlement page inlines it.

The imported functions keep their existing names and signatures even though this page passes a
salary where the settlement page passed a monthly rent (`dailyRate(method, rentMinor, ...)`
takes the monthly figure and does not care what it is called). Renaming them for the new
caller would create two names for one function, which is how a fork starts.

The day-counting convention is inherited with the code, not restated: served notice counts
the notice date and the last working day inclusive, and the shortfall is what the notice
required minus what was served. That inclusive bound is exactly the kind of detail two
independent implementations get wrong in different directions, which is the second reason to
share the function rather than the formula.

Belt and braces on top of that, because an import can be forked by a future refactor: the
harness feeds the same inputs to both pages' notice functions, 20,000 cases, and requires 0
differences. Two pages that disagree in public about the same arithmetic would be worse than
either being wrong alone.

## Rounding policy: inherited, not reinvented

Identical to the settlement page, and stated in the same words: **each line is rounded once
to the paisa, half away from zero, and the net is the sum of the lines the reader can see**;
the exact total is kept and shown beside the net, with the difference named when it is not
zero. A statement has to add up in front of the person reading it. One rounding at the end
was right for the proration tool, which had no columns to add; it is wrong here, and the
settlement page already made that trade and measured it.

## Cap and guard are different things, and will be labelled differently

- **Notice recovery is capped at the notice period.** That is a rule: the shortfall cannot
  exceed the notice the agreement asks for.
- **Salary to the last working day is capped at one month.** That is not a rule. It is an
  input guard: nobody works more than a month in a month. The page labels it a guard, in the
  line detail and in the forwarded text, because a reader who mistakes it for a legal cap
  would be misled about a case that can actually arise - a last working day entered wrong, or
  a pay period that is not a calendar month.

## Abandon conditions, decided now

1. **If the statement cannot be made to add up.** If the displayed lines do not sum to the
   displayed net in every measured case, the itemised design is wrong and the tool does not
   ship.
2. **If the best online alternative already hands over a statement.** Measured today: four
   F&F calculators cover notice, leave, gratuity, TDS and bonus, and none of the four
   contains the word download, PDF, share or WhatsApp anywhere on the page. If that changes,
   the gap is gone.
3. **If an independent oracle cannot reproduce the arithmetic.** Abandon rather than ship
   arithmetic only one implementation agrees with.
4. **If the notice line disagrees with the settlement page's notice line on any of the 20,000
   cases.** The shared engine is the point; a disagreement means the import was forked.

## Predictions

| # | Claim | Predicted value |
| --- | --- | --- |
| P1 | Displayed lines sum to the displayed net, over 20,000 random settlements | 100%, 0 exceptions |
| P2 | Sum of rounded lines vs rounded exact net, over the same 20,000 | differs in under 15% of cases, by at most 2 minor units |
| P3 | Notice line identical to the settlement page's notice line, same inputs, 20,000 cases, with a positive control the check must reject | 0 differences on the shared function; on the mutated copy, a difference in at least 90% of the 20,000 cases and a FAIL verdict from the check |
| P4 | Every line reproduced by an independent Python Fraction implementation, 20,000 settlements | 0 mismatches |
| P5 | The part-month guard is reachable, and when it binds the statement labels it a guard and shows the guarded figure | binds in about 1% of the 20,000 random cases (predicted 0.5% to 1.5%: a 30-day basis with a last working day on the 31st of a 31-day month); in 100% of binding cases the guard label and the guarded figure appear, and in the three constructed cases below the label appears in exactly the binding one |
| P6 | Notice recovery never exceeds one month's gross | 0 violations over 20,000 |
| P7 | Every invalid path (empty salary, letters, last day before the month start, negative leave, non-numeric TDS, notice date after the last day) gives its own inline message and clears the statement | all paths, measured on the page |
| P8 | One file, raw and gzip -9 | raw under 60 KB, gzip under 26 KB, 1 request, 0 other origins |
| P9 | The copied statement carries the tool URL, every line label, the net and the direction, and nothing the reader did not type or derive | 100% of sampled statements |
| P10 | Date arithmetic is UTC-only: identical results under TZ=UTC, Asia/Calcutta and America/Los_Angeles | identical |
| P11 | Determinism: the same inputs produce the same statement text twice | identical |
| P12 | Accessibility: unnamed controls, heading order, contrast on every pair used | 0 unnamed, in order, all pairs at least 4.5:1 |
| P13 | Layout: at 320, 393, 430, 431 and 900 px, in both directions, the card figure, the Net row amount, a line amount, the copy button and the statement preview are rendered (computed display, non-zero box) and the page does not scroll sideways | 10 of 10 direction-and-width combinations |
| P14 | `node tests/build-ff.mjs` reproduces the served page byte for byte | identical |
| P15 | The three unconditional lines appear in every statement; the bonus and gratuity lines appear only when their tick is on | 0 statements with a conditional line while its tick is off |

## The two controls, and why each of them can fail

A test that cannot fail is not yet a test. Both of the checks below are built so that the
failure mode is demonstrated before the green run is believed, which is the same standard the
loud-failure path was held to: a harness that throws on a missing fixture rather than reading
its header and trusting it.

**The fork detector (P3) needs a mutant.** If the notice line is the same imported function
on both pages, feeding both sides the same 20,000 inputs is a check that passes by
construction. That is fine as a statement about today, and useless as a statement about next
year, when a refactor can copy the function into one page and drift it. So the harness also
holds a deliberately mutated copy of the notice function with one constant changed, runs it
through the same 20,000 cases, and requires the check to FAIL on it. On the zero-shortfall
subset both implementations agree at zero, legitimately, so the requirement is a difference
in at least 90% of the cases and a FAIL verdict overall, not 100% of the cases. A green run
that cannot go red has proved nothing.

**The guard (P5) needs a case that reaches it.** The guard is the one path in this page that
silently changes an answer, so "it never binds in the random set" is a statement about the
random set, not about the guard. It is also, on reflection, wrong as a claim about reach: with
a 30-day basis and a last working day on the 31st of a 31-day month, the day count is 31 over
a basis of 30, the guard binds, and it should, because a full month worked is one month's
salary and not 31/30 of one. The random set will hit that about 1% of the time. Three
constructed cases drive it on purpose:

1. 30-day basis, last working day the 31st of a 31-day month. The guard binds; the line shows
   one month's salary, labelled a guard.
2. 30-day basis, last working day the 30th of a 31-day month. The guard does not bind; 30/30
   is a full month either way.
3. Calendar basis, last working day the 31st of a 31-day month. The guard does not bind; 31/31
   is a full month.

Case 1 is the only one where the label must appear, and the harness asserts its absence in
cases 2 and 3 as well as its presence in case 1, so a label that fires unconditionally fails
too.

## The test set

- 20,000 random settlements: monthly gross 15,000 to 5,00,000, last working day random
  within a random month of 2023-2026, basis in {calendar, 30-day}, leave days 0-60, leave
  basis in {gross, basic}, notice required in {0, 15, 30, 60, 90} with notice given 0-120
  days before the last working day, bonus tick on in half the cases with an annual bonus of
  0-10,00,000 and 0-12 months served, gratuity tick on in half the cases with basic + DA of
  0-3,00,000 and 0-40 years, TDS 0-20,00,000, 0-3 recoveries, 0-2 amounts already paid.
- The oracle is Python, written from the definitions above rather than ported from the
  JavaScript, using fractions.Fraction and integer arithmetic only.
- The three constructed guard cases in the controls section, asserted through the rendered
  line detail and through the forwarded text, not through the engine's return value alone.
- The mutated notice function as the fork detector's positive control.
- Property tests as named above, plus the page driven through its own DOM for the input,
  copy and layout paths, and the build identity check.

## Boundaries the page holds

- No entitlement. The page never says "you are entitled", never says a deduction is unfair,
  and never says what an employer must pay. It computes lines from the reader's numbers.
- The gratuity formula is stated with its source named in the page's about section, as
  provenance for the arithmetic, in the same way the tax page names the Act and the section
  its slabs come from. Naming where a formula comes from is not a legal claim; asserting
  that the reader qualifies would be, and the page does not.
- The reader's numbers are the only numbers. No defaults, no inference from a job title, no
  assumptions about the employer.

## What would make this tool a failure, beyond the abandon conditions

- A net that reads as a demand the arithmetic does not support, in either direction.
- A statement that needs the page to be understood, so forwarding it loses its meaning.
- A line that looks computed and is actually an assumption: the guard presented as a rule,
  or the TDS derived when it should be typed.

## Outcome, appended after measurement

Measured on 10 Dec 2026, on the built page `full-and-final-settlement.html` (57,240 bytes raw,
25,897 bytes gzip -9, sha256 `047f6ab65d087a9ce2ba18fc41b9b59fc7884e8116ad96fed882202fdefd4556`),
node v22, Chrome via puppeteer-core, 20,000 generated settlements. Nothing above this line was
edited; the two misses below stay as misses.

| # | Predicted | Measured | Result |
| --- | --- | --- | --- |
| P1 | lines sum to net, 0 exceptions | 40,000/40,000 engine runs (module and page copy) | PASS |
| P2 | differs in under 15% of cases, at most 2 minor units | 4,395 of 20,000 cases differ (21.98%), max 2 paisa | **MISS on the share**, magnitude as predicted |
| P3 | 0 differences; mutant differs in at least 90% of the 20,000 cases and the check fails | 15,084 notice cases, 0 differences; mutant differed in 15,084 of 15,084 notice cases (100.0% of notice cases, 75.4% of all cases), verdict FAIL as required | 0-differences half PASS; **the 90% threshold MISSES as written** |
| P4 | 0 mismatches against the oracle | 340,002/340,002 line-and-net comparisons matched | PASS |
| P5 | binds in 0.5%-1.5% of random cases; label present where it binds and absent where it does not | 183 bindings per engine run (0.915%); constructed C1 binds with the label in the line and the statement, C2 and C3 do not bind and carry no label | PASS |
| P6 | 0 violations | 40,000/40,000 runs within one month's gross | PASS |
| P7 | every invalid path has its own message and clears the statement | 10 paths, each with its own message, the statement cleared, the field marked `aria-invalid` | PASS |
| P8 | raw under 60 KB, gzip under 26 KB | first build 66,865 raw / 27,244 gzip: **both MISS**. After the build was changed to inline only the shared functions the page calls, 57,240 raw / 25,897 gzip | **MISS at first measurement**, PASS as shipped |
| P9 | URL, every label, net and direction in 100% of sampled statements | present; the clipboard read-back was byte-identical to the statement on screen | PASS |
| P10 | identical under three timezones | identical under UTC, Asia/Calcutta and America/Los_Angeles | PASS |
| P11 | identical twice | identical | PASS |
| P12 | 0 unnamed controls, headings in order, every contrast pair at least 4.5:1 | 0 unnamed; one h1, no level skipped; 12 pairs measured, lowest 5.54:1 | PASS |
| P13 | 10 of 10 direction-and-width combinations | 10/10. Teeth check: hiding the Net row below 430px drops the harness to 4/10, so the assertion can fail | PASS |
| P14 | build reproduces the served page byte for byte | three builds, same sha256 each time, including after a deliberate corruption and rebuild | PASS for build-to-file identity; the served-bytes comparison follows publication |
| P15 | conditional lines only when ticked | 40,000/40,000 runs | PASS |

### What the misses say

P2's share was written before a line existed, from the rent page's 3.16%: this page has five
computed lines (salary, leave, notice, bonus, gratuity) where the rent page had two fractional
ones, so there are simply more chances to drift. The magnitude prediction held: never more than
2 paisa, and the statement names the exact total beside the net.

P3's 90% was unreachable by any mutant, and that is a fault in the prediction rather than in the
check. The ceiling is the share of cases that carry a notice question at all (75.4% here,
because 24.6% of the generated cases have no notice period and never call the function). A
mutant that differed in every case it could reach therefore still lands at 75.4% of all cases.
The control does its job: it goes red on the mutant and green on the shared function. Written
again, the threshold would be stated over the cases where a difference is possible.

### Instrument errors caught in this run, kept visible

- The oracle's first version drew the TDS and the bonus twice: once for the typed string and once
  for the expected figure. 83,764 comparisons "failed" against an oracle that was comparing an
  amount with a different amount. The engine was right.
- The oracle emitted the notice line only when a notice period applied, while the page emits it
  always, as this pre-registration promised. 9,832 key mismatches, all of them the oracle's.
- The page's row reader read `.length` of a null list and threw on every render; the page showed
  nothing at all and the layout harness would have reported a blank page as fine if it had not
  been asserting rendered geometry.
- The error note for a blank basic said "Type an amount." instead of naming the field's need,
  and a recovery row's error could not be attached to its input because the DOM ids and the
  engine's field names had drifted apart.

### One correction to the measurements above, appended after the fact

The gzip figures in this document are single-machine numbers and must not be read as an
identity. The same 57,240-byte page measured 25,897 bytes here and 25,906 with a header and
25,866 without on a different machine, because gzip's header and deflate choices vary by
implementation. Gzip is a pass against the P8 bar on the machine that measures it. The raw
sha256 is the identity, and it changes only when the page's bytes do. The build this document
was measured against is
`047f6ab65d087a9ce2ba18fc41b9b59fc7884e8116ad96fed882202fdefd4556`; a later build that adds
nothing to the page's own content but a `<link rel="icon">` to its head supersedes that hash,
and the new hash is reported in the repository's commit rather than predicted here.
