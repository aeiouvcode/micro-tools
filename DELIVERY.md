# How work leaves this clone

Rules that came from a mistake, kept here so they outlive the unit that made them.

## A lane's report is not a deliverable until the bytes are on the remote and read back from it

Written 12 December 2026, after a session reported SESSION DONE with a bundle path, a sha256 and a tip
commit, and the sandbox that held the bundle was gone before anything pushed it. Every fact in that
report was true except the one that mattered: the work had never left the machine it was written on.
A sha256 of a file that no longer exists is worse than no report, because it reads like proof.

So the order is fixed, and it is the same order every time:

1. commit in the clone;
2. push to the remote;
3. fetch the remote tip back and confirm it is the commit you just made;
4. fetch the served URL and compare its bytes with the tree, per page that changed;
5. only then write the report, and have it state the REMOTE tip and the served hashes, not the local
   tip and an expectation.

If any of 2 to 4 fails, the report says that instead, in its first line, and the work is described as
unpushed. A bundle is a fallback for a machine with no push access, not the normal route: it is a file
on a filesystem that may not outlive the run, and it asserts a history that a receiver then has to
replay. The bundle sections below still describe how to make one, and they are worth reading for the
ancestry and naming discipline, but they are no longer the default way work leaves here.


## A failing test is not wrong until you can say what the page did

On 12 December four new tests failed in one day and three of the four times the test was what was wrong.
That is a normal cost of writing tests, and it is also the universal escape hatch: "the test was wrong" is
indistinguishable from "the page is wrong and I would rather change the expectation".

So the rule: **when you conclude a test is wrong, state the behaviour that proves it - the figure, the
message, the input - in the commit, in three sentences. If you cannot write those three sentences, the test
is right and the page is wrong.** The four cases from that day, written to the rule:

**Electricity bill case, "slab upper limits have to increase down the list".** The page seeds three slab rows
on load (100 at 4.50, 300 at 6.20, and a last row at 7.40) and the harness appended three more rows below
them, so the page read six slabs with a blank limit in the fourth position and refused. The refusal described
the rows it was given, not the arithmetic: the seeded values were still in rows one to three while the case's
values sat in four to six. The test was wrong because it assumed the page starts empty, and the page is right
to refuse a blank limit that is not the last row.

**Idempotence test, "nav wrote 3 of 36 pages".** The three pages are exactly the ones build, build-cc and
build-dm write, and each builder writes its page without the suite footer while nav adds the footer back, so
a pass that rebuilds those three rewrites them and lands on identical bytes. The html hashes after the second
pass were equal, which is the property the test exists to assert. The test was wrong because it asserted a
property the pipeline never had - nav writing nothing *inside* a pass that rebuilds - instead of the one it
does have: the tree settling, and nav writing nothing when nothing is in front of it.

**Hospital oracle, "a quantity must be a number above zero".** The oracle wrote quantities as Python
`Fraction` strings ("3/1000") and the page refused the string, in a message naming the format, before any
arithmetic ran. The same case passed once the oracle wrote "0.003". The test was wrong because the input was
not a bill's notation, and the page's refusal was the correct answer to the string it was given.

**Hospital oracle, "the printed total must be an amount".** The oracle generated a printed total of net minus
5,000, which went below zero when the net was small. A bill's total is never negative and the page refuses
one. The test was wrong because it emitted an invalid input, and an oracle that does that measures the
validator rather than the arithmetic.

## The go-live boundary: an extension is not a new kind

A fix to a page that is already live ships on verification. A new tool going live is a new go-live and needs
the bar: 9.5 overall with no axis below 9, or it is recorded and held for the owner's return.

**An extension** is another instance of a kind the hub already does: the same shape, the same class of
output, nothing leaving the device, nothing touching the owner's data, accounts, numbers or name. The tenth
card - a hospital bill check among nine document checks - was treated as an extension, and shipped on
verification for that reason. It still owed everything an extension owes: its predictions before the code, its
own page gate, its oracle, its worked example, and the card and count moving in the same commit. Being an
extension decides the bar, not the verification.

**A new kind** is a new shape of thing - a calculator where the hub has checkers, a tool that takes an
upload, a tool that pays or stores an account, anything that touches his data, accounts, numbers or name - and
it waits for the bar or for his return. If every new card were called an extension the rule would be dead, so
the test is the kind and the shape, not the fact that the hub is live.

## Two rules this lane earned the hard way on 12 December

**Do not start a unit that touches every page without the time to verify it.** Three builders were found
failing --check, and the fix was ported in a calm run with the whole suite available to prove it. The
footer-date manifest was the same size of change - about forty lines in nav.mjs, every one of the 36
pages re-stamped - and it was NOT started at the end of a run with nine minutes left, because a
half-ported generator is how the three broken builders happened in the first place. A unit that touches
everything needs the time to check everything.

**A failing test usually means the code is wrong. Twice in one session it meant the test was.** The first
electricity case failed with "slab upper limits have to increase" because the page seeds three slab rows
and the harness appended three more below them: the page was right. The first idempotence test failed at
"nav wrote 3 of 36 pages" because a builder writes its page without the footer and nav puts the footer
back, so a pass that rebuilds three pages lands on the same bytes: the repo was right. Both times the
tell was the same - the failure described the harness's own assumption rather than a wrong figure on a
page. So: when a new test fails, read what it is asserting before believing it, and record the miss in
the test file so the next person does not re-litigate it.

## Assert the rule, not the string

A deposit-letter test demanded the exact string "10.00% of the interest" and failed 389 letters that were
correct, because the share the letter prints is derived from a figure rounded to the paisa and moves a hundredth
either way. The letter was right and the assertion was wrong.

So: where a string is genuinely the contract - a statutory citation, a fixed sentence that must appear word for
word - freeze it in a table with the reason it is frozen. Where the string is derived from arithmetic, assert the
arithmetic that produces it, not the characters it lands on. An assertion on a derived string is a test of
rounding dressed up as a test of meaning.

**A substring present in both the right version and the wrong version cannot hold a fix.** The card's diagnosis
read "in the charges above" and the reorder made that false; the fix changed it to "in the charges you typed". The
assertion matched "on the bill and not in the charges", which is in both sentences, so it would have stayed green
with the wrong wording restored. The way to know a check holds its fix is to write the wrong version first and
watch it fail. Three fixes in one night were right in the code and unheld by their own check - the vault guard,
the copy refusal and this one - so it is a rule here, not an anecdote: tighten the assertion, then break the code
on purpose and confirm the suite goes red before reverting.

The same night produced the corollary: one phrase serving two documents drifts the moment the documents are in
different orders. "The charges above" is true in the letter, which lists the charges above the verdict sentence,
and false on the card, which now puts the charges below it. Two sentences, one for each document, each with its
own test.

## A commit message describing work not done is the same defect as a test passing on the wrong object

One commit said the results table had been appended to the pre-registration. It had not, and the table was added
in its own commit afterwards so the message became true of the tree rather than only of the message. This lane's
record lives in commit messages, so a message that describes an intended state rather than the state is a
record that cannot be trusted in exactly the place trust is needed. Write the message after the work, and check
the specific claim it makes.

## An empty match set passes every assertion you make about its members

The contrast check in `tests/hb-gates.mjs` used `.v-differs` as a selector. That class exists only once the
verdict pill is in the differing state, the page was in the matching state, so `querySelector` returned null
for a pill that was on screen the whole time - and the loop over the matched elements ran zero times and
reported no violations. "No elements matched" and "every element passed" are the same output and opposite
facts, and the first one is silent.

So every check that iterates asserts its population before it asserts anything about the members. The helper
is `population(name, found, atLeast)` in `tests/hb-gates.mjs`, and it is applied to every set in that file:
the absolute URLs, the request list, the charge rows a fill produced, the contrast pairs, and the state each
pill is measured in. An assertion that a set is empty gets the population guard first for the same reason -
"none of them are off-origin" means nothing when the regex matched nothing.

The guard is proved, not asserted: a mutant with a broken selector and a filter that matches nothing reports
two loud failures, and a mutant whose fill finds two charge rows instead of three throws before any statement
check runs.

The same reasoning applies to a capability the environment cannot verify. A copy button that may or may not
reach the clipboard does not belong in the primary position, because the suite can never keep that promise:
on the hospital page the visible instruction is now "tap the box and the whole statement is selected; copy
it", which is measured with a real click, and the button is a convenience that says when it could not copy.
The clipboard write itself needs a real browser with a real tap and paste - a real-touch run, on his list,
not a line in the headless suite.

## A generated page is not the source: its template is

`hospital-bill-check.html` is built from `tests/template-hb.html` and `hospital.mjs`. A hand edit to the page
survives exactly until the next `build-hb` run, and the suite runs it: on 12 December an edit to the page
went in at 30,658 bytes, the next full run rebuilt the page at 29,997 and `build-hb --check` passed, which is
how the loss was caught - a `--check` that passes on a page that no longer carries the change is the tell.
Edit the template, run the builder, then run `--check` and read the byte count.

## A derived value must not have its own container as its input

The suite footer used to print "Updated 12 December 2026", derived from the date of the last commit that
touched the page. That is a fixed point with no solution: the footer is part of the page, so committing
the re-stamped page moves the input to its own content, and the page is stale again the moment it is
committed. It only looked stable because the date was day-granular and the re-stamp happened to land on
the same day; a page committed at 23:59 would have carried yesterday's date until the next morning, with
nothing to explain it, and `nav --check` would have failed in the meantime for a reason nobody could see.

The date is gone rather than patched. A build-time clock is the other obvious answer and it is worse:
every rebuild moves every page's bytes, and `--check` goes red each morning until someone rebuilds, which
teaches people to ignore a red check.

If a "last changed" date is wanted back, it has to be keyed to the page's content with the footer
removed, recorded in one committed file (for example `tests/updated.json` as page -> {date, sha256 of the
footer-stripped page}), and bumped only when that content moves. Then writing the footer does not change
the input, so a re-stamp is a fixed point: write it, commit it, and the next run has nothing to do. That
is the shape to build, and it is written down here rather than half-built.

The general rule: before deriving a value, ask what it is derived from and whether that thing is inside
the file being written. If it is, the derivation has no fixed point and no amount of care will make it
stable.

## Cut from origin/main after a fetch, and name the commit it lands on

A base is only usable if the commit exists on the remote. Cut from a fetch of origin/main taken
immediately before the bundle, and check that the base you are naming is reachable from it
(`git merge-base --is-ancestor <base> origin/main`). Naming a base that exists only in this clone is the
same mistake in a quieter form: the receiver cannot fast-forward onto a commit it has never seen, so the
work gets replayed under a new id and the base in the description is stale on arrival.

## Ship files, not bundles

A bundle asserts a history and a parent. On a repository two lanes write to, the window between fetching
and pushing is never zero, so a bundle arrives beside the head more often than on it: four in a row here,
each with a correct ancestor and each needing a replay. The relay has to replay anyway, so the assertion
buys nothing and costs a class of failure.

Send the files themselves, or a patch, and let whoever applies them commit onto whatever the head is at
that moment. Keep the fetch and the ancestry check: they are how you learn the head moved, not what you
ship. Name the base commit in the message as information, and say plainly that the files are to be
written onto head rather than applied as history.

## Name the base commit, not a moving ref

Write "base 6c6b40c", never "fast-forward from origin/main". A branch is a moving ref: between cutting
a bundle and the relay applying it, two commits landed on top of the base and a bundle described as
"fast-forward from origin/main" was a sibling of the head rather than a descendant of it. Applied as
described, it would have dropped both. The relay caught it by checking ancestry and replayed it.

The base commit is a fact that does not move. Whether it fast-forwards is a claim about a specific
parent, and the parent is the commit, not the branch name. State the base; let whoever applies the
bundle decide what it fast-forwards onto.

## A deploy that changes the tool count regenerates fleet.html in the same deploy

fleet.html carries the size of this catalogue, derived from index.html at generation time, in the back
link label and in the micro-tools row. It was generated at 02:32 saying 34 tools, this repo went to 35 at
05:51 with the payslip page, and the live fleet.html still said 34: nobody typed a wrong number, the
derivation simply ran before the thing it derives from changed. A derived count is only true at the
moment it is derived, so the deploy that moves the count is the deploy that re-runs the generator.

The generator lives at the root beside the page it writes: gen-fleet.py, with gen-fleet-NOTES.md next to
it. It writes beside itself, so where the generator sits is where the page lands; that is why the two are
both at the root rather than under tools/, and why moving either without the other breaks it silently. The page carries no script and makes no
request: the count is baked at generation time in two places, the back link label ("35 tools") and the
row's prose ("thirty-five calculators"), so there is no runtime fallback and regenerating is the only
thing that keeps it true. If a later version ever fetches the count at runtime, it must print no number
at all rather than a stale one when the fetch fails.

## fleet.html is the only page here whose content depends on the deployment, not on the tree

Every other page in this repository is a function of its own bytes. fleet.html is not: it reads the live
site and prints the size of the catalogue it finds, so the same commit can produce a page that is right in
the file and wrong on the site, and the count it carries is only as fresh as the last run of its
generator. That is the whole reason the regeneration step above exists, and the reason a deploy that moves
the count has to move the page with it.

## What every handover states

- the bundle's own sha256 and byte size
- the commit it is cut at, and the base commit it was cut from
- the ref inside it, and that `git bundle verify` reports a complete history
- the tree listing with entry modes, so a mode 120000 symlink cannot ride along
- `node tests/packet-check.mjs` output
- the exact paths, sizes and sha256 of every file that differs from the tree the site is serving, and a
  line saying which of them change what a reader sees and which change only a footer digit

## What the receiver owes the sender

Ancestry. A bundle is applied only when the base commit it names is an ancestor of the branch it is
being applied to, or when the difference is replayed and the resulting blob is checked byte for byte.

## A gate must assert its input is live, not only that its condition holds

Written 12 December 2026, after finding that the rate-freshness gate measured every figure's age against
a date hardcoded in the test. The condition was right - is this figure younger than its window - and the
input was a constant, so the gate could never fail. Every rate stayed fresh however old it got, the footer
date is generated by the build, and the page went on looking current. Nothing complained for as long as it
ran. A gate whose own input is a constant is a decoration, and a decoration that passes is worse than no
gate at all, because it answers the question that was never asked.

Three things follow, and they are the shape every gate in this lane takes.

1. **The input is read from the world at the moment the gate runs.** Today is today. The file that is
   checked is the file that is served. The count that must not be zero is counted, not remembered. If the
   input cannot be read live, the gate fails rather than falling back to a plausible value.
2. **The gate proves it can fail, in the same run, on a value that is just outside the boundary.** The
   freshness gate is run against a window that closed yesterday, and against one that closes tomorrow, and
   asserts it is reading the real clock rather than a date in the test. A gate that has only ever been seen
   green has not been seen at all.
3. **The window carries the source's own cycle, not a chosen number.** One gate, one failure mode, and a
   parameter that says why it has that value: a figure set by the Finance Act is re-read by the date the
   next Act is expected, a figure that moves by gazette notification is re-read on a twelve-month bound
   from the last confirmation. A flat window for every entry demands a monthly re-read of figures that
   cannot have moved, that maintenance gets skipped, and a skipped re-read is how a hardcoded date gets
   into a gate in the first place. Two gates with different budgets is not the answer either; the answer
   is one gate whose entries each carry their own window and the reason for it.

Where this lives now: `rates.json` gives every entry `recheck_after` and `recheck_why`, and
`tests/rates-drift.mjs` fails on any entry past its own date, naming the source to re-read.

## The propagation lag, measured 13 December 2026

A successful push and a served byte are two questions with two instruments, and the gap between them is
long enough to make a verification wrong. On the salary-slip repair the push reported
`21c4d5c..db70bd0` and the served page was still the previous build for about **18 seconds**: 20,571 bytes
at sha256 1f93ee9f... across three cache-busted fetches, then 21,839 bytes at the hash the commit
predicted, c0684de7..., on the fourth.

So a verification script polls until the hash matches; it does not fetch once. A single fetch that returns
200 with the old bytes is the same output as a failed deploy, and the difference matters: one means the
fix is live, the other means it is not. The instrument is the hash of the served bytes compared with
`git show <commit>:<page> | sha256sum`, with a cache-buster on every attempt.

## Which repository is the primary copy, per project

Written 13 December 2026. A backup that is silently also the primary copy is a fact someone needs
before they overwrite it.

- **micro-tools** (`aeiouvcode/micro-tools`, public) is primary for every page served at
  https://aeiouvcode.github.io/micro-tools/. The live site is built from its `main`.
- **money-tools-backup** (`aeiouvcode/money-tools-backup`, private) is PRIMARY, not a mirror, for the
  five September tools. Those five exist nowhere else: they were built in September, never published,
  and survive only as a directory per tool in that repo (`invoice-cash-now/index.html` and its four
  siblings). Branch `mirror/main` in the same repo is the mirror of micro-tools `main`; `main` there is
  the September source. They are different things under one remote, and overwriting `main` with a
  mirror would destroy the only copy of the September set.

## The served bytes change between 30 and 41 seconds after a push

Measured 13 December 2026 on micro-tools, seven deploys, every one polled from the first second with a
cache-busted fetch, comparing the served sha256 with the built file's:

    30s, 32s, 41s, 41s, 35s, 35s, 35s      mean 35.6s, min 30s, max 41s

So a deploy check is not a sleep. A fetch at ten seconds will always say "differs", and that is the CDN
working, not the deploy failing. The only correct check is to poll until the served sha matches the built
sha, with a budget of at least 90 seconds, and to report the first poll at which it matched. A lane that
"fixes" a deploy at ten seconds is fixing a CDN that is working correctly.

Two things that make a read-back lie, both of which have bitten this lane:

- A fetch that keeps the previous page because of caching. Always cache-bust, and always send no-store.
- A population keyed on the diff against origin/main. That diff is empty the moment main is pushed, so a
  read-back built on it reports "nothing to read back" and exits 0 without fetching a byte. Read back the
  pages the last page-touching commit changed, and fail when there is nothing to read.

## Fourteen copies of one money formatter, and the table that now holds them together

Written 13 December 2026, after hospital-bill-check printed `₹15,00.00` for fifteen hundred rupees on a live page.

The Indian grouping rule is the last three digits, then pairs to the left of them. Fourteen pages carry a formatter
that implements it, in five different shapes:

| shape | pages | how the rule is applied |
| --- | --- | --- |
| `formatMoney(paise: BigInt, currency)` | hospital-bill-check | inline in the function |
| `formatMoney(paise: BigInt)` | invoice-cash-now, loan-offer-comparison, loan-refinance-break-even, refinance-fee-financing, salary-slip-check | inline in the function |
| `formatMoney(minor, currency, scale)` + `group(whole, style)` | deposit-maturity-check, full-and-final-settlement, loan-payoff-quote-check, move-out-settlement, recurring-deposit-maturity-check, rent-proration | the helper does the grouping |
| `rupees(value: Number)` | credit-card-interest-check | inline in the function |
| `indianGroup(whole)` | csv-money-reconciliation | the helper does the grouping |

Thirteen of the fourteen do the last-three step first. hospital-bill-check did not: it grouped in pairs from the
right with nothing behind them, so 100 printed as `1,00`, 1500 as `15,00`, and 48,250 as `4,82,50`. The page's own
placeholder showed `48,250.00` two inches above a computed figure that did not. That is how a copy defect looks:
thirteen pages were written from the function, the fourteenth from the regex.

**No suite could see it.** Every money assertion in this repo tests the value of a figure, and a grouping defect
does not change a value. `tests/money-format.mjs` now asserts the rendered string at every boundary from 99 upward,
on the shared formatter and on each page through that page's own function, extracted from the page rather than
retyped in the test. It reported 13 of 14 before the fix and 14 of 14 after.

**The consolidation, as a unit of its own.** One function in one module, inlined into each page at build time,
because a second request per page is the one budget this lane protects. The order that keeps every step verifiable:

1. `money.mjs` exporting `formatMoney(paise, currency = '₹')`, with the boundary table as its test.
2. The five engine modules import it, and the builders that inline those engines inline the dependency too, or
   the page loses its formatter at build time - which is why this is a builder change and not an import.
3. The two hand-written pages, csv-money-reconciliation and rent-proration, are edited directly.
4. The same table then passes on all fourteen through one function, and the extracted-source check asserts each
   page carries that function's text and not a paraphrase of it.

Until step 4 lands, the table is the guard: a page that drifts from the rule fails, whichever copy it drifted in.

## A dispatched touch tap is not a click, and the gap produced a phantom defect

Measured 13 December 2026 on hospital-bill-check, at 412x915 with touch emulation in headless Chrome.

A real-touch gate taps a control and reads what the page did. That instrument has a reachability gap, and it reported
a defect that did not exist: the copy button showed no status message after a dispatched tap, so the button looked
dead, and a scripted click on the same button showed `Copied.` at 150ms.

The reproduction, 4 of 4: load the page, tap `#addLine`, type into `#desc-0`, `#qty-0`, `#rate-0` and `#printed`, then
tap `#copy`, which sits at document position 3737 on a 915-tall viewport. A capture listener on the document records
the clicks that reach the page, and the last one is `MAIN`: the touch landed on the page background, not the button,
and nothing was raised. It reproduces with a zero wait, with a 150ms wait, and after an explicit `scrollIntoView`
followed by 250ms. The same tap on a fresh page, where the button is the first control tapped, does reach it. Every
other control in the same sequence - a plain button, a button inside a paragraph, a text input, a select, a checkbox
inside its label, a button inside a row, a textarea - received its tap.

So the class of control is not what matters, and "no response to a tap" is not evidence of a dead control. What a
claim through a touch gate has to say is which controls it verified by tap and which by a scripted click, and the
ledger's G5 now prints that limit with every claim it records.

Two lessons, both already in this file for other reasons:

- Check the instrument before fixing the page. The fix here was written, then withdrawn after the control run showed
  the page was fine, and the page's sha256 was confirmed equal to the deployed one so nothing was left behind.
- A gate that reports a defect the code does not have costs more than a gate that reports nothing, because the next
  person trusts it and fixes a page that was right.

### The mechanism, five minutes later

The same sequence with three listeners and a scroll reading on each event:

    touchstart  (78,457)  element at that point #copy       scrollY 3303  focus #printed
    touchend    (78,457)  element at that point #copy       scrollY 3303  focus #printed
    click       (78,457)  element at that point #statement  scrollY 2975  focus #copy

The tap reaches the button. The click does not. Between touchend and click, focus moves off the text input onto the
button, and the page scrolls 328px as it does. The click is then dispatched at the same viewport coordinates, which
now sit over the statement box, and because the touch's original target relationship is broken the click is retargeted
to `main`. The button's handler never runs, so there is no clipboard call and no status message: the page did nothing
wrong, the click went somewhere else.

So the rect was right and the dispatch was right; the document moved underneath them. That is why `scrollIntoView`
before the tap did not help - the scroll that matters happens after the touch, not before it.

For a harness: after typing into a field, do not tap a control that follows it in the same interaction; blur the field
first or use a scripted click. For the page: this is the platform's focus-scroll behaviour, not a defect in it, and the
always-works path (tap the box, its text is selected) is documented on the page for exactly this reason.
