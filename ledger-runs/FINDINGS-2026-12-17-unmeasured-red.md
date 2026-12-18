# The UNMEASURED list was hiding red, not only awkward

Run on 17 December, while auditing the 32 scripts that no suite runs. Two of them fail when run, which means the
category that reads as "not yet decided" was also holding defects nobody would have found by shrinking the number.

## 1. hh-page.mjs - 1 of 10 constructed cases fails

```
FAIL P4 ten constructed cases on the rendered page: "9 of 10: no people is refused with no figure"
1 check(s) failed
```

The case is `people: []` - a household with no people entered. The check requires three things at once: an error is
shown, the billed figure reads an em dash, and no rupee amount appears in the person row. At least one of those is
false, so a page that should refuse an empty household is either accepting it or showing a figure it cannot justify.
Which of the three fails is the next measurement.

## 2. lq-page.mjs - FIXED IN PART: the copy control is back, one gap remains

RESOLVED, 17 December: the page had lost its copy button while leaving `fallbackCopy()` behind with no caller - the
signature of a removed control - and the note above the statement told the reader to select it by hand, which is a
workaround written after the control went missing. The button is restored, copies the textarea's value so what the
reader sees and what they copy cannot drift, starts disabled until there is a statement, and says what happened either
way. Three of the four P10 checks pass; the fourth compared the clipboard against a textarea's `textContent` (always
empty) and now compares against its value.

STILL OPEN: the statement carries no "Questions the differences raise" section, so a reader with a padded charge gets a
DIFFERS verdict and no sentence to send. That is the finding the parent named as the worse half, and it needs the diff
data rather than a line of copy.

### the original output

```
FAIL P4 padded charges: the statement carries the question to ask: {}
Error: No element found for selector: #copy
```

The page this suite drives has no `#copy` element, so the suite is out of date with the page (or the page lost its
copy control). The earlier failure is separate: on the padded-charges case the statement does not carry the question
to ask, so a reader with a padded figure gets a diff and no sentence to send.

## What this says about the list

An UNMEASURED entry means "no suite runs this and nobody has decided it should not". That is true of a builder that
will never be a test and of a page suite that would go red the moment it ran, and the label does not distinguish them.
Two of 32 were red. The audit therefore runs each entry before classifying it, and a red one is recorded here with its
output rather than promoted or quietly retired.

## RETRACTION, 17 December: the lq "missing questions section" finding never existed

The finding recorded above - "the statement has no 'Questions the differences raise' section, so a reader with a padded charge gets a DIFFERS verdict and no sentence to send" - is WITHDRAWN. It was carried for hours as a real gap in a shipped page. The gap was in the probe.

`tests/lq-page.mjs` read `document.getElementById('statement').textContent`. A textarea's `textContent` is its INITIAL MARKUP, which is empty by construction: not empty because the page failed, empty on a perfect page and on a broken one alike. That probe could not have detected the feature at any timing, on any run, ever - its failure mode is identical to its success mode.

The page has had the section all along. Measured in the padded-charge case: the statement is 1,349 characters and contains the heading, the specific line, the amount and the question - "Charges: the quote is Rs 15.00 above the figure on the loan's own terms. Please confirm which charge lines make up that total, item by item." The probe now reads `.value`; lq-page passes every check; and the check is proved able to fail by renaming the heading in the page, which fails it with the statement tail shown.

A false finding is worse than a missing one: a missing one costs a search, a false one gets cited later as settled. The record above is left as written, because the wrong conclusion and its cause are the useful part.

The rule this makes explicit, per element type: `textarea`, `input` and `select` carry their content in `value`; `div` and `span` in `textContent` or `innerText`; a `canvas` carries nothing readable in any property, which is why a canvas assertion has to be about pixels or state and never about text. Two of the three probe failures today were the same mistake with a different element.

## hh-page, 17 December: the assertion asked for one requirement more than the page states

The requirement's exact words: "no people is refused with no figure". The page meets them - with no people it renders the em dash instead of a billed figure, no rupee appears in the person row, and it says what it is waiting for: "Add the people in this household and each person's total appears here."

The suite additionally required an error message in `#err-people`. The page does not show one, and its own comment argues why: "No bills or no people is not a mistake the reader made, it is a form they have not finished. The page says what it is waiting for instead of marking an empty form wrong." `update()` returns to its waiting state before `computeHousehold` is ever called, so `ERRORS.noPeople` cannot reach the page at all.

Two rows, because they are different questions and settling one does not settle the other:

1. THE REQUIREMENT. It says "refused with no figure". The page refuses the figure and explains what it is waiting for. The assertion now checks exactly that, and is proved able to fail by shortening the waiting text. If a visible error IS wanted, that is a change to the page's stated design and needs to be decided as one, not slipped in by an assertion.
2. THE DROPPED ERROR. `computeHousehold` computes `ERRORS.noPeople` and the page can never surface it, because the page intercepts the empty-household case before calling the engine. That is deliberate here and the waiting text covers the reader, but it means the engine's message is dead on this page - and a future caller that does reach `computeHousehold` with no people will get an error nobody has ever seen rendered.

## tests/hh-crosscheck.mjs filters out every error result, so no error path in this engine has ever been compared

Ten mentions of `errors` in that file and every one is a skip: `if (got.errors.length) continue`. The crosscheck compares only the results that computed cleanly. So this is not a missing noPeople case - it is a blanket exclusion of every error result, and NO error path in computeHousehold has ever been compared by the suite that exists to compare it.

The fix is a MODE rather than a case: compare error results instead of skipping them - same inputs, both sides, errors compared as part of the result. Then noPeople is one of the cases that mode covers rather than a special case bolted on, and every other error path is covered at the same cost.

The order matters and is the opposite of bending a check to fit a change: write the mode against the CURRENT contract first and watch it pass (empty people produces noPeople and no figures), then move the short-circuit into the engine, then watch the check change with it. A reader of the record can then see the check was written for the behaviour that existed.

This is also the first confirmed instance for the third column of the check inventory: a check that filters out a class of result can never be wrong about that class, which is the same as not checking it.

## The error mode, and what it found in its first run: a message a reader could never see, replaced by a worse one

P16 in tests/hh-crosscheck.mjs now compares error results instead of skipping them. The corpus is built in tests/hh-oracle.py (--errors): fifteen inputs, each breaking exactly one rule of a household that file already considers valid, each declaring the code the broken rule must produce. The check requires exact set equality in both directions, no duplicate message, no figures in an answer that refused, and every message either reached by a case or declared as an unreachable guard with its reason.

It found, on its first run, that `billNegative` was unreachable: a reader who typed -250.00 was told "A bill amount does not read as a number", because parseMoney reads digits only and the minus sign never reached the branch written for it. The sentence existed and could not be seen, and the message that replaced it names the wrong problem. Fixed in household.mjs by reading the sign before the number; the case now passes and the mutant (sign check removed) reproduces the old message.

`zeroDays` is the second unreachable message and it is not the same defect: every path that returns zero days is dateOrder or dateOutside, both of which carry a more specific sentence, so the branch that pushes it is the division-by-zero guard rather than a reachable state. It is declared in GUARDS with that reason, and the check requires the unreachable set to be EXACTLY the declared list, so a new dead message fails the run and a declared one that becomes reachable fails it too.

Two mutants prove the mode: removing the sign check gives "expected [billNegative], got [billBad]" and "unreachable and undeclared: billNegative"; adding a message with no branch gives "unreachable and undeclared: neverSeen".

## The short-circuit moved into the engine, and the case moved with it

computeHousehold now returns `{ errors: [], waiting: 'people' }` before any message is pushed, and ERRORS.noPeople is gone from the table. The class is removed rather than the symptom: there is no empty-household refusal to drop, so no caller can surface one and no future caller can forget to. The page keeps its own branch because that is where the sentence the reader sees is written; it is now redundant rather than load-bearing.

The order the record keeps: the error mode was written against the refusal and passed on it (4ae6801), then the engine changed and the same case moved to the waiting state in the same commit. The check was not bent to fit the change; it was written for the behaviour that existed and then followed the behaviour.

Mutant: putting the push back before the return gives three failures on the one case - expected [], got the old message as an unknown code; expected to be waiting for "people", got undefined; and "waiting was refused instead".

## The not-ready state gets the same two-sided treatment, and the second dead message goes with it

`waiting` was an undeclared enumeration from the moment it existed: a string that could be 'people' today and anything tomorrow, with no list of legal values. WAITING is now declared in household.mjs and P16 requires every value produced by a case to be declared and every declared value to be produced. Mutants: declaring `currency` and never producing it gives "declared and never produced: currency"; returning `'money'` gives "produced and undeclared: money".

Applying the same test to the second unfinished state found that `noBills` was computed and unsurfaced for exactly the same reason as `noPeople`: the page's own branch returns to its waiting state when `values.bills.length === 0` and never calls the engine, so a reader could not see that refusal either. Empty bills now returns `waiting: 'bills'` and ERRORS.noBills is gone. Both empty is declared to name `people` first, and a case holds that precedence rather than leaving it incidental.

## The re-key cannot finish in a slice of four, and the reason is the cache refusal working as designed

Re-keying at 30fb675 stalled at slice 14 with no slice record and no error, twice, across calls of 105 and 118 seconds. The cause is measured: `node tests/render-diff.mjs --selftest --all` takes 87 seconds and passes (61 of 62 pages captured twice at two pinned instants, 244 page-states identical). With slices of four, a slice that contains it cannot finish inside a two-minute call, so every call restarts that slice and records nothing - which is the "a call that records nothing is a different defect from a slow slice" case gate-ledger.mjs already names at line 413.

The refusal to accept a cached result is what makes this visible now: that suite used to be served from cache in a fraction of a second, and now that every slice runs cold, the slowest suite sets the floor for the largest slice that can complete. Measured: slices of ONE advanced 31 suites in 92 seconds; slices of four could not finish one.

Changing the slice size DISCARDS the state built at the other size - the run at slices of four had 13 slices and the run at slices of one restarted from suite 1 - so the size is part of the state's key and must be held for the whole re-key. State preserved at /downloads/ledger-state-30fb675.json, 53 of 155 suites covered, every one measured and passing.

## Recorded as a defect, not a property: the slice size has no business in a result's identity

A resume ledger's key is what was run against what input - check, input hash, verdict. How the run was CHUNKED is a scheduling parameter and does not describe any result, so a slice size in the state's key means a person who changes it loses every measurement already taken, for a reason that says nothing about the measurements. Holding the size for the whole re-key is a workaround, not the fix. The fix: the ledger row carries no chunking, and a change of slice size resumes against what is already proven.

Budget fact, recorded so it is planned rather than discovered: render-diff --selftest --all is 87 seconds cold, 73 per cent of a two-minute call, so it bounds every slice that contains it and will do so again whenever the state is cold. Three ways out, cheapest first: a per-suite time column in the ledger so the budget can be planned and a suite that quietly became slow shows up as a number; run that suite alone by name; or make it faster.

## The electricity engine's error paths had never been compared either, and converting the five skips found no defect - which is the answer, not a disappointment

eb-crosscheck.mjs skipped every error result at five sites. P16 now compares them: thirteen single-rule mutations built in eb-oracle.py --errors, exact set equality both directions, no duplicate message, no figures in a refusal, and a reachability line. Result: 13 of 13 agree, 12 of 12 messages reachable, 0 declared guards. Unlike the household engine, nothing was dead and nothing was wrong.

The five skips are converted rather than left: each now counts a refusal inside the oracle's own 5,000-case corpus, and one line reports it - "0 refused input(s) skipped out of the oracle's 5,000". A refusal there is a disagreement about validity, which is a finding, not something to step over.

Mutants: routing the units branch to badPrinted gives "expected [badUnits], got [badPrinted]" plus "unreachable and undeclared: badUnits"; adding a message with no branch gives "unreachable and undeclared: neverSeen".

Remaining in this class, from the tree-wide grep: hh-crosscheck (10 old skips now superseded by P16), eb-letter (2), ps-hash (1), hh-hash (1), eb-hash (1). The hashes and the letter are the same question in a different instrument: a hash that skips error results is a hash of the clean cases only, and nothing in the file says so.

## The inverted clipboard check, in the words it was given in

Comparing against a textarea's always-empty textContent means the assertion could only pass when the clipboard was also empty, so a broken copy in that exact shape would have gone green while the working copy went red - the #statement-for-#message shape with the sign flipped and the more dangerous direction, since it rewards the failure being checked for.

## The ledger key is now the files the suites read, and the proof is a doc-only commit that no longer discards the state

The key was the whole working tree, so committing a findings markdown mid-re-key threw away eight suites of valid measurement (53 covered became 45). It is now a digest of `git ls-tree -r` over that tree with one DECLARED exclusion - `ledger-runs/`, run records that no suite opens - and the stability check uses the same digest, so the question it asks is whether the files that matter changed rather than whether the repository did.

Proof, run twice: state keyed to tree c9b39b60, two suites measured; a doc-only commit to ledger-runs/; second call reports the SAME key c9b39b60 and "2 resumed", and it did not discard. Under the old key the same sequence discarded.

What is still in the key that should not be: the slice size. It stays for now because a slice records an aggregate rather than per-suite rows, so slices of different sizes cannot be de-duplicated after the fact - that is a reason, not a justification, and the fix is per-suite rows in the state.

## The ledger state is rows keyed by suite, so the slice size is a scheduling choice again

The state was slices: an aggregate of N suites that could not say which suites it covered. That is why the slice size had to sit in the key, and why changing it threw away every measurement taken at the other size - a scheduling parameter deciding the fate of measurements that had nothing to do with it.

It is now one row per suite - index, name, verdict, provenance, ms - and the key is the tree digest and the base only. Three proofs, run in this order:

1. A state in the old slice format is REFUSED BY NAME, not mis-read: "REFUSED a state file: a state written in the old slice format (2 slice(s))". A slice cannot say which suites it covered, so reading one as rows would invent per-suite evidence.
2. The same state resumed across a change of slice size: 2 rows at slices of two, then 7 rows at slices of five, "1 run in this call, 2 resumed".
3. The same state resumed across a doc-only commit: "8 of 155 suites measured as rows; 1 run in this call, 7 resumed".

The per-suite time column comes free and already answers the budget question: worked.mjs is 10,383 ms, probe-calculators 2,498 ms, and the rest of that region under 60 ms.

Still owed: the row carries an empty field for a per-row input list, so a suite can later be keyed on the files it reads rather than on the repository.

## The duration floor refused a real run, and the reason is a lesson it had not learned about itself

The rows change exposed two defects in the floor within one call. It refused suite 31: "the slice finished in 59 ms, under the 325 ms floor derived from its own measured history".

First: the history was keyed `slice${sliceArg}:from${f}`, which named a fixed unit only while chunks always started on a slice boundary. With rows a chunk can start anywhere and run any number, so that key came to mean different things at different times - its stored history was [2400, 90, 649], a 26-fold spread, which is three different units wearing one name. It is now keyed by what the chunk covered, `from${f}count${n}`.

Second, and the one that matters: the refused suite was hash-structural.mjs, which takes 2,400 ms cold and 59 ms when its own page-hash cache is warm. The floor exists to catch a result that came from a cache, and wall time is the only place that shows - but a suite with an internal cache of its own is indistinguishable from a served one by time alone. So a unit whose own measured history spans more than four times now has NO floor, and that is stated rather than silent: the floor may miss, it must never slander.

Both are in the selftest, including the case that used to refuse: durationFloor([2400, 90, 649]) is 0 and durationFloor([2400, 2400, 2400]) is not.

## The dead-helper sweep is an instrument now, and it finds nothing - which is the answer

tests/dead-helpers.mjs counts, for every function whose name says it is a user-facing control (copy, download, export, save, share, print, generate), how many times it is referred to anywhere outside its own definition. A handler passed without parentheses is a use, so it looks for the bare name and not only for a call - which is how the move-out page's copy button was found by hand.

Proven on a known positive before being trusted: appending `function copyNeverUsed(){}` to gratuity-check.html made it report "DEAD gratuity-check.html: copyNeverUsed"; restoring the page returned it to 0. It is suite 156, so a zero now fails the run.

Result on this tree: 17 definitions across 16 files, 0 with no reference. The thin ones are generatePassword (1 use), copyFrom (2), copyText (2), saveFigures (2), all wired.

The other half - copy that tells the reader to do the work by hand - was read against those zeroes. Every hit is a legitimate clipboard fallback ("if the browser refuses the clipboard... copy it by hand"), which is what the control should say when the API fails. No page offers hand-copying as its primary path.

## Two oracle comparisons were buying blindness: a one-rupee tolerance removed from dm and lq

dm-crosscheck and lq-crosscheck compared their engines against their oracles with a 100-paisa tolerance. Both report the largest difference they have ever seen over 5,000 cases: 0 paise. So the tolerance bought nothing, and it made both checks blind to the exact class the oracle exists to find - a rounding error of a paisa or two, which is what cc-oracle.py found when it was wired (a half-up bug in 5 of 18,324 computations that no tolerance-based test could see).

Both now compare exactly. Proof, on the mutation the tolerance used to hide - one paisa added to the deposit engine's quarter growth: before, P1 passed and only the P3 identity noticed 10 of 5,000 cases; now P1 fails on 5,000 of 5,000.

Every one of the four engines with an oracle is also proven able to fail from the engine side, with a one-paisa mutation: dm exit 1, lq exit 1 (2,461 cases above a rupee before the tightening), hh exit 1 (23,511 mismatches over 114,352 share comparisons), eb exit 1 (934 mismatches over 13,743 slab-line comparisons). And ff from the oracle side: an oracle made to lie by one paisa on one case produces missCount 2 and exit 1, while the clean run exits 0 - which is the corrupted-output test, and it settles the oracle's authority rather than only the harness's ability to regenerate its own input.

## worked.mjs: 10.4 seconds, and the time is inside the pages, not in the harness

Measured rather than guessed. Browser launch is 636 ms; the 76 cases take 11,157 ms, which is 147 ms per case. The obvious fix - run the cases concurrently, four pages at a time - was written and measured and changed almost nothing: 10.9 s before, 9.7 s after, inside the noise of a 10.7 s rerun. It was reverted rather than left in, because a change with no measured benefit is noise in a diff.

The reason is that the 147 ms is CPU time inside each page's own load, not navigation latency: four pages in one browser on a CPU-bound sandbox contend rather than overlap. So the cost is the pages, and making the check faster would mean making the pages cheaper to load - a product question, not a test question.

The option that actually reduces what runs is already in the tree: the ledger knows which pages changed, and this suite runs all 35 regardless. Scoping the worked examples to the changed pages would cut it to one or two cases on a typical commit, at the cost of not re-verifying untouched pages on every run - a trade to make deliberately rather than to assume.

## The UNMEASURED list, run rather than classified: three promotions, two tools, and one entry naming a file that does not exist

Each script was RUN before being classified, which is the rule the list itself exists to enforce.

- PROMOTED TO SUITES (green, runnable, and meaningful): lq-page.mjs, rd-page.mjs, packet-check.mjs. The first two are page suites that were never in the list; packet-check is "what may leave this clone", written after a symlink named node_modules was committed by a `git add -A`, and it is the last thing that should be unmeasured. Suite count 156 to 159, all three pass through the runner.
- TOOLS, NOT CHECKS: reflow.mjs needs a revision argument (`usage: node tests/reflow.mjs <before-rev>`), and review-2026-12-16.mjs produces screenshots into a directory. Both are instruments with a caller, not checks with none.
- INVOKED BY A SUITE ALREADY, so not unmeasured at all: dm/eb/ff/hh/lq-oracle.py, eb-hash, hh-hash, copy-real, hh-page, rd-oracle, served, statement-wording, rates-check. Their entry is stale.
- AN ENTRY NAMING A FILE THAT IS NOT THERE: check-pt-table.mjs does not exist in tests/. The list has been carrying a name with no file behind it, which is the same defect as a dead control one level up - an entry that reads as "not yet measured" while nothing could ever measure it.

## The pages worked.mjs exercises are fully standalone, measured for the scoping decision

36 pages, and every one has no external script src, no stylesheet link and no non-relative import: 36 standalone, 0 sharing anything. So a diff cannot break an untouched page through a shared include, because there is none - and the built pages are the artifacts, so a change to a shared module regenerates the pages that inline it and they appear in the diff. The measurement supports scoping the suite to the changed pages; the decision is not mine to take and has not been taken.

## Every manifest entry must resolve to a file, and the runner now fails when one does not

check-pt-table.mjs sat on the unmeasured list with no file behind it. An entry that names nothing inflates the population and makes the whole number untrustworthy - it reads as "not yet measured" when nothing could ever measure it, which is a dead control one level up.

run-all now refuses any entry in retired.json - unmeasured or decided - that does not resolve to a file in tests/, and prints the names. Proven on the real defect before it was fixed: "1 manifest entr(y/ies) in tests/retired.json name no file in tests/: check-pt-table.mjs". The stale entry is removed from both lists, and the unmeasured count went 22 to 18 - three promotions and one phantom.

## worked.mjs is scoped to the pages a diff touches, and every way the diff can be undeterminable fails open

The scoping rests on the measurement: all 35 active pages are standalone, and the built pages are the artifacts, so a change to a shared module regenerates the pages that inline it and they appear in the diff. A scoped run of one page takes 1.2 seconds instead of 12.

Every fallback runs the FULL population and prints why: no base given; a base that does not resolve; a merge commit in the range; git unable to produce a diff; an empty diff (an empty scope is not a green); and a diff that touches pages none of which this suite drives. Suite 160, tests/worked-scope.mjs, asserts each constructible case and the positive one - a diff touching one page runs exactly that page. Proven able to fail: making an empty diff scope to zero gives "FAIL an empty diff runs the full population, not zero".

NOT EXERCISED and named rather than implied: the merge-commit fallback. No range constructible from this branch contains a merge, so that branch of the decision is unreached by the tests; it is stated in the plan output and would be visible the first time it fires.

## The exception list had rotted, and the runner now fails when an entry's premise has gone

Every entry in retired.json says, in some words, "no suite runs this". Five of the twenty-one entries named a script that a suite DOES run - three of them because scripts were promoted to suites tonight and the entry was left behind, two because they had been fixed and re-wired long before. The rot is invisible: the entry still reads as a decision, and the script runs anyway.

run-all now fails on it, in the same shape as the missing-file rule: "5 retired.json entr(y/ies) name a script a suite now runs, so the entry's premise has gone: unmeasured: lq-page.mjs, packet-check.mjs, rd-page.mjs, served.mjs, statement-wording.mjs | decisions: rate-rounding.mjs ...". Twenty-one stale script references came out of the entries; the decided count went 45 to 25, and the run passes.

The rot rate is the number that matters for the rest of the list: 5 of 21 entries, 24 per cent, were wrong about their own premise. That is the argument for a per-entry premise check rather than a membership check, and it is now mechanical.

## On this tree, nothing is unaccounted

The backup relay reported "57 scripts run by no suite and listed in retired.json, plus ONE UNLISTED". On this tree run-all exits 0 and prints no "neither run by this suite" line at all - the accounting is clean - and the decided count is 25 with 18 UNMEASURED. The relay measured a different tree (the deployed one), so its unlisted script cannot be named from here; naming it needs the relay's tree or its output.

## render-diff.mjs: it belongs to a suite, and on this tree it has two

The relay's one unlisted script is render-diff.mjs. On this tree it is registered twice in the suite list - `['render-diff.mjs', ['--selftest'], 'render-diff selftest']` and `['render-diff.mjs', ['--selftest', '--all'], 'render-diff population selftest']` - so the answer to the three-way question is the first one: IT BELONGS TO A SUITE AND WAS MISSED, in the deployed tree's manifest rather than in this one. It is also the 87-second suite that bounds every slice of a cold re-key, measured earlier tonight.

## G3 and G4 printed an ordering they did not check

The evidence line said the frames were captured after the suite stamp, and the gate only compared them against the newest page. The frame's own time is now printed beside the stamp AND the comparison is made: a frame older than the stamp is STALE, with the seconds stated. That turned a claim into a check, and the check immediately failed on this tree - the frames were 1,669 seconds older than the newest page - which is the gate working on the first run it could see.

## A frame now carries the tree it was captured against, and the gate requires it to be the tree the suites ran on

Ordering answers "did I look after you finished"; identity answers "did I look at what you tested". A frame captured two seconds after a suite on a tree that has since moved satisfies the first and falsifies the second - which is exactly the position this tree was in: the gate change moved the tree after the 8-of-8, so the frames were fresh by time and stale by identity.

tests/tree-key.mjs is now the ONE implementation of the tree digest, imported by gate-ledger and by capture-frames, so "the same tree" is one computation rather than two that are supposed to agree. The capture writes `<frame>.key` beside each frame; G3 and G4 read it and mark the frame STALE when it differs from the tree the gates are being decided against, and DEFECT when no key exists at all. The evidence line prints the frame's capture time, the tree it was captured against, and the tree the suites ran on.

Proven able to fail: replacing one frame's key with a wrong value turns G3 stale.
