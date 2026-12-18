# Method notes from the money-tools lane, 17 December 2026

Written to be lifted into the fleet method. Each entry carries the number that produced it, because a rule without
its measurement is an opinion.

## 1. A captured frame is invalidated by any later write to the page it shows

The first full ledger invocation failed G3 and G4 with:

    /downloads/shots/ledger-390.png is older than the page it claims to show by 3324s

The frames were captured at 07:58, newer than the pages at that moment. A nav pass at 08:53 rewrote a page, and from
then on the frames were reviews of a page that no longer existed. The gate did exactly its job.

Rule: every design-review claim carries the comparison that proves the frame is newer than the page it shows, and the
comparison is against the file's mtime, not against when the reviewer believes it was captured. Most lanes capture,
then rebuild, then claim a review; only a gate that compares times can tell the order.

Corollary for shared captures: a frame shared by two checks belongs to two pages, so a single "fresh against page X"
cannot be true of it. A shared capture must carry both pages' hashes and be invalidated if either changes.

## 2. A slice must be smaller than the slowest thing you expect to hit, not the average

The resumable runner records a slice only when it finishes. With slices of 15 suites, the slice containing the
render-diff cluster could not finish inside a 110-second call, so two consecutive calls recorded nothing and the run
made no progress at all. With slices of 5 through the same stretch the total time was unchanged and every call
recorded something: 40 suites, then 55, then 95, then complete.

Rule: the unit of progress must be sized to finish, or it is not a unit of progress. Measure the slowest known stretch
and slice below it.

## 3. Slow by invocation

`node tests/gate-ledger.mjs` with no arguments runs the whole 141-suite runner through its G7 gate. The runner invokes
the same file with `--selftest`, which takes under a second. So anyone timing the tool by typing its own name measures
the most expensive thing it can do, and the measurement is an artefact of the invocation.

Rule: a tool whose bare name does the expensive thing misleads every timing. Give it a cheap default, or make the
expensive path an explicit flag, and always time the invocation the harness uses rather than the one you can type.

## 4. A list flag that reads one value is a silent truncation

The ledger's `--pages a b c` read only `args[i+1]` and split it on commas. Three pages named became one page named and
two pages "unexpected". The symptom appeared in a completely different place: a set comparison that disagreed with two
other diffs (90 pages from a three-dot diff, 62 from the gate, 331 from a two-dot), which sent the investigation
looking at git rather than at the argument parser.

Rule: a list flag consumes every value up to the next `--flag`. When two sets disagree, print both sets before
theorising about why they differ; a gate that prints a count and a list of surprises cannot be satisfied except by
guessing.

## 5. Prove the part, then prove the join

The resumable gate's two guarantees - that a state from another tree is discarded, and that the evidence line names
how many slices were discarded - could only be shown by a completed run, which costs five calls and, in this
environment, is not even possible: the non-G7 gates alone take about 95 seconds of a 118-second call, and a mismatched
key forces the slices to run again.

So both were extracted into pure functions and asserted in the selftest in milliseconds, with a mutation to prove the
test can fail (making the loader trust a foreign state turns the case red: "refused 1, expected 0"). The join is a
reading of the code, and that is stated rather than implied.

## 6. Capacity headroom is a fact to record, not a number to raise

Measured on 17 December: the eight pre-push gates cost about 95 seconds with G7 entirely resumed, against a
118-second call ceiling. The gate is close to not fitting its own budget, and when it stops fitting it will fail for
reasons that have nothing to do with what it checks - a slow box, a cold cache - and the failure will look exactly
like a test failure.

Rule: record the headroom beside the gate. If it shrinks, trim the work; raising the timeout moves the cliff rather
than removing it.

## 7. The shared capture was measured and is not worth it

The two render-diff selftests cost, measured individually on this tree:

- `render-diff.mjs --selftest` (3 pages, 2 instants, two captures each): 5s, 12 page-states identical.
- `render-diff.mjs --selftest --all` (61 pages, 2 instants, two captures each): 85s, 244 page-states identical.

A capture can only be shared between them for the 3 pages the small one uses, so the most a shared cache can save is
about 5 seconds of 90. The 61-page selftest must capture twice by definition, because two independent captures are
what it asserts. Under the two-page freshness rule from entry 1 the shared file would also be invalidated whenever any
of the 62 pages changed, which is most runs.

Conclusion: do not share the capture. The saving is 5 seconds against a cache-correctness risk inside a determinism
gate, and the freshness rule makes the cache regenerate anyway.

## 8. Provenance of the first green ledger run

The run recorded in `ledger-runs/2026-12-17-0903.md` was computed from the state file now committed as
`ledger-runs/runner-state-2026-12-17.json`. During a later mismatch test the live state in /tmp was overwritten and
then restored from a byte copy; sha256 of the restored file and of the committed archive are both
`48614ba07f9b6e25e3d2e5a3`. The verdict rests on the same bytes in both places.

## 9. A text-anchored insertion must assert the scope it landed in, not the text it matched

The first-screen control on credit-card-interest-check.html was wired by finding the first `  });` after the `#run`
handler began and inserting there. That brace belonged to a nested function, not the handler, so the new listener
was registered INSIDE the #run click handler: it existed only after #run had already been clicked, and the
first-screen button was inert. The page passed every check because the real button still worked and nothing ever
pressed the proxy on a fresh page.

Two rules, both now enforced rather than remembered:
- after a text-anchored insertion, assert the enclosing scope. cc-page walks the braces from the `#run` handler's
  opening and fails if the proxy wiring appears inside its body. The assertion is about where the text landed.
- a control that looks live and is inert is invisible to a check that only drives the working path. cc-page now
  clicks the first-screen control FIRST, on a page nobody has touched, and requires the specific validation message
  and a hidden answer. No page defect existed; the button was inert. That is the reason the check exists.

## 10. STALE is not FAIL

A frame captured before the page changed says nothing about the page as it is now. Reported as FAIL, it sends the
next reader hunting a page defect that does not exist, and a real defect can hide behind a stale frame that
already made the gate red. G3/G4/G5 now report STALE when age is the only problem, with both timestamps and the
reason, FAIL when the frame is missing or unusable, and FAIL when both hold.

## 11. A pointer event aimed at something not on screen does nothing and reports success

The tap harness computed a control's centre and tapped it. The control was 1749px down a 915px viewport, so the tap
landed on nothing, the page did nothing, and nothing errored - the check only failed because it asserted the effect.
Every input harness must scroll the target into view, refuse a point outside the viewport, and assert the effect
rather than the absence of an error.

## 12. A specific expected message is worth more than a success signal

The same harness filled a field called #due that does not exist, and the page said "Enter the statement date." A
success signal would have read the same for the right field and the wrong one; the specific message named the
mistake. Assert the sentence the page should say, not that it said something.

## 13. A size-and-mtime hint is safe only because something re-derives the truth on a schedule

The per-file hash cache remembers a file's hash against its size and mtime and re-reads the bytes only when either
moves. That is a hint, not a key: a write that changed bytes without changing size or mtime would serve a stale hash,
and it would fail toward a GREEN pass, which is the dangerous direction. The hint is therefore acceptable only
because the uncached full pass exists as an independent backstop that re-derives every verdict from the files
themselves. That makes the weekly and pre-go-live uncached pass LOAD-BEARING rather than nice to have: if it stops
running, the cache stops being a cache and becomes an assumption. Nobody may delete it as redundant.

Measured on the day it was built: a cold full pass (nothing cached) took 314s across three calls at ~2.2s per suite;
a full re-key with the state discarded and every cacheable suite hitting took 3s. The cold cost is the suites
running, not the bookkeeping - the bookkeeping was the earlier diagnosis and it was wrong, which is why the numbers
are recorded here rather than the reasoning.

## 14. When a new check disagrees with old code, the newer instrument is on trial first

A freshly joined oracle disagreed with the page's engine on seven per-line allocations. The first reading - the
engine is a paisa short - was wrong, and the arithmetic settled it in one step: the engine's lines summed to the
total, the oracle's summed a paisa over its own total. The prior is not "the code is wrong"; it is "one of the two
is wrong, and the one with no history behind it is the likelier". An explanation that fits the observation is not a
measurement of it, and "the lines are a paisa short" named a quantity without naming whose.

What the oracle was worth was the disagreement itself: it forced the arithmetic. The disagreement alone says nothing
about direction, and reading it as though it did is how a correct engine gets changed.

## 15. A tolerance as wide as the smallest error you care about is a check that cannot fail

Found by sweeping the factory for comparisons whose tolerance is at or above the smallest unit of the quantity being
compared. Every site below can pass while being wrong by the smallest amount the reader would notice:

- tests/cc-crosscheck.mjs:50 - the allocation invariant allowed 1.1 paise of drift between allocation orders, on
  figures denominated in paise. Now exact integer paise (with the totals and the per-line figures).
- tests/cc-page.mjs:272 and tests/dbg.mjs:253 - `Math.abs(total - 644.38) <= 0.02`, two paise on a rupee figure.
- tests/cc-predictions.mjs:27 - allocation invariance within 0.01, exactly one paisa.
- tests/dm-letter.mjs:65 - implied rate within 0.01 of expected.
- tests/fee-engine.mjs:98 - an EMI gap of up to 0.01 accepted as a match.

The rule: compare in the smallest unit as integers (paise, basis points, minor units) and use zero tolerance, unless
the quantity is genuinely approximate and the tolerance is written down with the reason it is that wide. A tolerance
that happens to equal the smallest error is not a tolerance, it is a blind spot with a number on it.

## 16. The rounding convention is a decision, and it is: round each period, then sum

Two implementations disagreed by 85 paise over 36 periods, both internally consistent, with the payment agreeing to
the paisa and only the aggregation differing. The two candidates and their cost to the reader:

- ROUND EACH PERIOD, SUM. Matches what a lender charges and lets a reader add the visible rows and get the total shown.
  Cost: the total can sit a few paise from an exact-decimal computation.
- EXACT, ROUND ONCE. The mathematically exact total. Cost: the total will not equal the sum of the rows on the page, so
  the arithmetic does not add up for the person checking it.

DECIDED 17 December: round each period, sum. What follows: the page states the rule where the total is shown; the
oracle is changed to the same definition, because an oracle holding a different convention is red by construction and
worthless - independence means independently written code, not a different specification; and the exact-decimal figure
is kept as a BOUNDED check, since rounding can move the total by at most half a paisa per period, so the gap cannot
exceed ceil(periods / 2) paise - 18 at 36 periods. A tolerance derived from the arithmetic, stated in its units, that
can fail.

## 17. A rounding decision is one decision per quantity, not one per computation

The fee page rounds twice inside one total: the instalment once, and each month's interest. The first version of the
footnote named only the interest, so a reader following it could not reproduce the figures - an incomplete statement
of the rule is the same defect as the silence it replaced, only smaller. Enumerate every quantity a computation rounds
and state each one. The next disagreement will not be about which convention wins; it will be about a quantity nobody
wrote down.

## 18. An implementation written to the sentence proves the code matches the sentence as read, not that the sentence is clear

The corrected oracle is a second implementation written from the footnote and it agrees with the engine at zero
tolerance, which is the strongest check available in this repo. Its limit has to be stated with it: both were written
by the same author from the same reading, so agreement shows the code matches the sentence as that author understood
it. It does NOT show the sentence is unambiguous to a stranger. Two artifacts from one reading are not independent
evidence about the reading. The stronger form needs a reader who has seen neither implementation, and that is the only
thing that closes it.

## 19. A CHECK MUST ASSERT THE PROPERTY, NOT A CORRELATE OF IT (17 December)

Five failures of one shape in one day, across four lanes: a probe counted buttons whose TEXT said "copy" and went green on a page whose copy control had been removed (the deposit page, whose label never said copy); a probe read `#statement` on a page whose textarea is `#message`, so it compared against nothing and reported a fallback that copied nothing; a probe compared the clipboard against a textarea's `textContent`, which is always empty, so it could only pass when the copy had also produced nothing; another lane asserted that sixteen captured frames were DISTINCT, a property correlated with "the capture is live" but not with "the capture is of the build I named", so sixteen distinct frames of a stale build passed; and a shader lane measured a chain that was not the chain the run claimed. In every case the probe measured something that travels WITH the effect rather than the effect, and every one of them went green on the defect it existed to catch.

The positive form is the fix: a check asserts the property itself, and where the property is provenance it reads an identifier out of the thing that was measured rather than inferring it from a correlate. Three lanes arrived at that independently the same afternoon - a tree key computed from the content that ran, a version marker read out of the loaded shader, a chain marker read out of the shader - and the convergence is the evidence that it generalises. Practical tests: what would this probe report if the thing it is checking were absent? and, what else could make it pass? If the answer to the first is "nothing" or the second has more than one answer, it is measuring a correlate.

The questions that test a probe, in the three shapes the failures actually took:

| shape | the question | the failure it names |
| --- | --- | --- |
| absent | what would it report if the thing it checks were not there? | a copy probe reading an id the page does not have compares against nothing and reports a fallback that copied nothing |
| substituted | what would it report if it checked a DIFFERENT object that happens to be present? | sixteen distinct frames of the wrong build pass a distinctness check; a key computed from the index certifies a tree the disk does not match; a chain marker read from a shader that is not the run's |
| coincidental | what else could make it pass? | button text that says "copy" on a page whose control was removed; a textarea's textContent, which is always empty |

Absence and coincidence are about one object; substitution is about the object itself, and it is the one that produced the wrong build and the wrong chain. The positive form - read an identifier out of the thing that was measured - is the only construction that answers all three at once, which is why three lanes arrived at it independently the same afternoon.

## 20. A FAILURE WHOSE EXPLANATION IS SUPPRESSED BY THE FAILURE ITSELF

Three in one day, and they look nothing alike until the shape is named: the deposit page threw on the LAST line of every render, so the visible work still happened and the page looked fine; a copy probe compared against a textarea's `textContent`, which is always empty, so a broken copy and a working copy both produced the same reading and the zero looked clean; and a mutant that introduced a syntax error failed the suite on every pass while never executing the line that would have said why. In each case the failure was real and the diagnostic was the casualty - the very thing that would have reported the cause never ran, or ran on an input that could not distinguish the two states.

The practical rule: when a check reports nothing, a zero, or a consistent failure, ask what the failure would have had to suppress for that report to be the one you are seeing. The two gates that follow from it here are cheap and mechanical - does the file still PARSE (`node --check`, no run needed) and does the line EXECUTE (an observable change, confirmed before the harness is consulted) - and neither asks anyone to trust a number.

## 21. The UNMEASURED definition, in the words it was given in

AN UNMEASURED ENTRY MEANS NO SUITE RUNS IT AND NOBODY DECIDED IT SHOULD NOT.

It is a criterion rather than a count, and it is why the same category accumulated two different kinds of thing: a builder that will never be a test, and a page suite that would go red the moment it ran. The first is a decision nobody made; the second is a defect nobody looked at. Both read as "not yet", which is why the audit has to RUN each entry before classifying it rather than sorting the list.

## 22. A check that skips a class of result can never be wrong about that class

`if (got.errors.length) continue` is not a missing case, it is a blanket exclusion. A suite that compares only the results that computed cleanly has never compared a single refusal, and nothing in its file says so. Six of the twenty files that mention an error set carried the pattern: eb-crosscheck 6, hh-crosscheck 10, eb-letter 2, ps-hash 1, hh-hash 1, eb-hash 1.

The half fix is the dangerous state: adding a correct comparison beside the old skips leaves a file that reads as fixed, and the passing comparison is what makes the skips invisible. A skip that survives the mode existing is a check that has been superseded and not retired.

## 23. Two outputs describing one decision are a cross-check, but only if they come from one derivation

Wherever a system prints both "did the input change" and "did I resume", those two lines describe a single decision and can disagree. That is how the first version of the ledger key fix was caught: the resume used the new digest and the print used the raw tree, so a doc-only commit showed "resumed" beside a changed tree.

The sharper rule: agreement between two INDEPENDENT derivations is luck, and agreement between one derivation printed twice is a guarantee. So the test is not that the two lines agree - it is that they are computed from the same source. If they can disagree, they are two implementations of one decision and only one of them is being tested.

## 24. A tolerance must be justified by an observed difference, never by caution

dm and lq compared their engines against their oracles with a 100-paisa tolerance while the largest difference they had ever seen over 5,000 cases was 0 paise. A tolerance is a claim about the noise floor, and a claim with no measurement behind it is how a half-up rounding bug survives eighteen thousand computations. The rule: the tolerance equals the largest difference ever observed; if that is zero, the tolerance is zero; if it is one paisa, it is one paisa AND the check prints the observed maximum beside it, so a reader can see whether it is still doing anything. Both are exact now, and the mutation the tolerance used to hide - one paisa into deposit's quarter growth - fails 5,000 of 5,000.

## 25. Never read an exit code through a pipe

A pipeline's status is the LAST command's, so `node check.mjs | tail -3; echo $?` reports the status of `tail` and a failing check reads as green. It happened here while proving ff's oracle, and the correction is mechanical: capture the command's status directly, or use `set -o pipefail`. The sweep for the factory itself came back clean - no shell script reads `$?` after a pipe, and no node code pipes inside execSync or spawnSync - so the mistake was in the shell around the checks, not in the checks.

## 26. The blanket-skip class is closed, and every site now reports what it used to hide

Six files carried `if (got.errors.length) continue`. All seventeen sites are converted and none remain. Three kinds, converted three ways, because they were three different things wearing one shape:

- A check skipping an engine's refusals (eb-crosscheck 5, hh-crosscheck 7) now COUNTS them, and one line reports "0 refused input(s) out of the oracle's 5,000". A refusal there is a disagreement about validity - the oracle built the input as valid and the engine refused it - so it is a finding, not a case to step over.
- A hash skipping refusals (hh-hash, eb-hash, ps-hash) now PUTS THE REFUSAL IN THE DIGEST, so a change to an error message moves the hash like any other output. A hash of the clean cases only was authority nobody had stated.
- A generator filtering invalid random draws (eb-letter 2) now COUNTS AND PRINTS them - "0 random draw(s) discarded as invalid" - because that skip is legitimate and only its silence was not.

The distinction is the durable part: a skip is legitimate only when it is a filter over a random population, and even then it must be visible as a number.

## 27. A ledger with two words cannot tell "passed" from "nobody measured it"

Pass and fail are not a complete set of verdicts. A builder that was measured and passed and a builder nobody measured
produce the same row in a ledger that only has those two words, and the second one reads as the first. So UNMEASURED is a
THIRD state, carried as its own word, with the reason it is unmeasured beside it - "no suite runs it and nobody decided it
should not", "needs a browser this runner does not have", "not measurable at this size" - and it is never folded into pass.

The rule generalises past builders: any population the ledger reports over needs a word for "counted, not measured", or
its denominator is a lie about its numerator. A ledger whose rows can only say pass or fail will always show a fleet that
passes, because the unmeasured ones have nowhere else to go.

## 28. A key that matches proves identity, not freshness

G3 and G4 went stale twice with the frame's tree key EQUAL to the tree key the run computed. The frames were 335 seconds
older than the run. Both facts were true at once: same artifact, wrong order.

Any check that compares identifiers is blind to sequence. If the requirement is "B was produced after A", comparing their
hashes answers a different question, and it will answer yes for every pair that is the same artifact regardless of order.
The relation needed is a time inequality - the capture timestamp against the suite stamp - and it has to be printed as
an inequality, not inferred from two bounding timestamps.

Two operational consequences, both paid for: every run that re-measures suites advances the suite stamp past a frame's
capture time, so the order is settle the rows, capture the frames, then run the gates once to completion; and a killed
run re-measures, so a capture taken after one is stale before it is used.

The diagnosis is worth keeping too. The hypothesis was "something writes into the tree mid-run", and it was killed by
polling the tree key every five seconds for a whole run: it never moved off df4b3c7c. A negative control eliminated the
guess by measurement, which is what made the real cause - staleness by time - findable at all.

## 29. A sweep must reproduce a hand count before its fleet number is believed

Two hand-countable lists first: count them by eye, run the check, require the check to reproduce both numbers exactly.
Only then believe the fleet-wide figure. Both times this lane skipped that step tonight it published a wrong number, and
both times the wrongness was in the selection rather than the comparison - a prose field counted as an entry, an
extension allowlist that filtered an entire list out and reported a clean fleet.

A sweep makes two claims before it compares anything: WHICH FILES it selects, and WHAT COUNTS AS AN ENTRY inside them.
Either can fail toward good news independently of the comparison, and the comparison's own correctness says nothing about
either.

## 30. Count the list by hand first, and treat a hundred per cent failure as an instrument fault

Two rules that decided this lane's last two hours, both cheap and both easy to copy wrong.

THE HAND COUNT COMES FIRST AND IS PART OF THE METHOD, NOT A PRELIMINARY. Before running tests/list-premise.mjs the
five lists were counted by eye: known-red 0, worked-cases retired 3, phone-baseline 17, statutory-scope 26, updated 60.
The check then had to reproduce all five before any of its other numbers meant anything. A check that counts entries and
compares the count to its own output is verifying itself; agreement is evidence only against a count taken by a different
route. Anyone adding a sixth list copies the check and not the hand count unless this sentence is in the file they copy
from - so: the hand count for each list lives here, and a new list adds its own hand count to this note in the same commit
that adds the list.

| list | hand count | check reads |
| --- | --- | --- |
| known-red | 0 entries | 0 |
| worked-cases (retired) | 3 | 3 |
| phone-baseline | 17 | 17 |
| statutory-scope | 26 | 26 |
| updated | 60 | 60 |

A HUNDRED PER CENT FAILURE IS AN INSTRUMENT FAULT UNTIL PROVEN OTHERWISE. The updated.json check reported 60 of 60
entries false, and the tell was the number rather than the logic: a real defect population is never uniform, because
there is always something that passes. The probe was asking a different question - it hashed the raw page, and nav
hashes the page without the footer block and style element that nav itself writes. Two consequences: a probe reporting
every entry wrong should be run against a KNOWN-PRESENT input before it is believed, and where a derivation already
exists in the tree (nav's own --check), the check calls it rather than becoming a second implementation of one decision.

AND A REASON MUST SAY WHERE. Three retired worked-cases said the successor's cases live "in the same file under
rent-receipt-hra-check.html"; they live in tests/rh-page.mjs. The rule was tested and the record named the wrong place,
which reads as untested to one reader and tested to another depending on which file they open. "The cases exist
somewhere" is unfalsifiable, which is exactly why it survived; a reason now has to name the file that runs them, and the
check fails an entry whose reason does not.

## 31. Edit the source, and know which run you are reading

move-out-settlement.html is generated: tests/build.mjs writes it from settlement.mjs and tests/template.html. An edit
made to the page was correct, ran green, and was then silently discarded by the next suite run that rebuilt the page -
so the check went back to failing on a 725-character letter while a green run from twenty minutes earlier was still the
last thing on screen.

Two rules, and the second is the one that catches people. EDIT THE SOURCE AND REBUILD, never the generated artefact; a
generated file that is edited directly is a change with a scheduled deletion. And when a check that passed starts failing
after a run you did not watch, THE FIRST QUESTION IS WHICH TREE THAT GREEN RUN DESCRIBED - the stale green is worse than
the red, because the red at least arrives.

## 32. The tests are where the decisions that execute live

Asked whether the letter's missing URL was deliberate, this lane answered "nothing in the tree records a decision either
way" after grepping DELIVERY.md and PRE-REGISTRATION.md. It was wrong: tests/mo-letter.mjs asserted that a letter carries
NO tool URL, which is a recorded decision and the opposite of the one being made.

Documents describe intent and can go stale; a check either runs or it does not. When the question is "was this
deliberate", the tests are the first place to look and the documents second - and when a decision reverses, FLIP THE
CHECK WITH ITS REASON rather than deleting it, because a deleted check leaves no trace of the decision it enforced and
the next person makes the opposite choice in good faith.

## 33. A fixture whose expectation depends on history is a test of the calendar

Named failure mode, second instance in one night. worked-scope's case "a diff touching one page runs exactly that page"
planned against a base SHA and the runner read it as base..HEAD, so the case passed for as long as HEAD happened to
touch exactly one page. It stopped being true when a page changed for an unrelated reason, and nothing about the case
could tell anyone that it had.

The fix is not a new number. Pin the range to one that cannot change, and assert the SET the diff touched against the
set the runner scoped to, computed in the case rather than typed - a count agrees when the runner scopes to the right
number of the wrong pages, which is the same defect as a type floor counted on hidden elements.

The first instance was an exception list whose premise stopped being true while the entry stayed. Both are tests that
were right once. The tell in both: the expectation was written against the state of the repository at the time rather
than against an input the test controls.
