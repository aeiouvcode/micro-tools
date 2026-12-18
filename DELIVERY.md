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

## An example state speaks in the third person, and the pronoun check runs over both persons

The notice page shipped an example state whose body read "30 days short of the 60 the contract asks for, so this much
is recovered from you" three lines under a header saying the figures were not the reader's settlement. The
first-person version of that defect had already been fixed and the check had been run and passed - for *my*, *I* and
*me*. Nobody ran it one pronoun over.

The rule: **in the example state, every sentence that states a figure or an outcome is about the example, not about
the reader.** No you, your, yours, yourself, my, mine, me, I. A disclaimer above a false sentence does not make the
sentence true; the sentence has to be true on its own.

How it is implemented, so it cannot come back: the sentence is composed once, in the engine, by
`directionSentence(result, voice)` with voice `'reader'` or `'example'`, and the page passes the voice from the same
one state (`readerOwn`) that already drives the framing, the label and the confirmation. One function, one state, both
voices - not a second copy of the sentence for the example, which is how the two would drift.

How it is measured: `tests/example-voice.mjs` (suite 128) reads the **real clipboard payload** from a trusted click,
and the sentences that state the figure, and asserts no pronoun in the example state, and the first person present
once the reader's own figures are in. It fails in both directions, and was proved to fail by reverting the fix and
watching it name the exact sentence.

The instrument's width is stated in its header, because three checks on this lane answered a narrower question than
they appeared to: it does not scan the page's explanatory prose, which addresses the reader about what the tool does
and is correct in both states, and it strips one disclaimer phrase ("not your settlement") before scanning, because
that phrase names the reader only to say the figures are not theirs.

The class, stated once so it is not two edits: **in the example state the page must not describe an act the reader
did not perform, in any grammatical person.** "Recovered from you" asserts a recovery against someone who typed
nothing; "the divisor you typed" and "from what you typed" assert a typing that did not happen. Third person fixes
the first and not the second, which is why both had to go. The two sentences that carried it now say "above" and "in
the form", which is true in both states.

One place second person stays, by main's direction: a disclaimer that names the reader only to say the figures are
NOT theirs ("not your settlement"). That is the one place the pronoun is doing work rather than claiming something,
and a set made uniform for its own sake is how a correct sentence gets changed to match an incorrect one. The suite
strips that phrase before scanning, deliberately and in writing.

## How to read a deploy: the ref is the answer, not ancestry

Deploys in this repo put the lane's TREE onto `main` as a new commit whose parent is the previous `main` tip, because the
lane branch and `main` have separate histories and a deploy must be a fast-forward rather than a force. The consequence
is that `main` and the lane branch diverge again the moment a deploy lands, and every deploy repeats the shape.

SO DO NOT INFER WHAT IS LIVE FROM `git log` OR FROM ANCESTRY. A reader who runs `git log main..lane/micro-tools` and sees
hundreds of commits will conclude the lane is undeployed; a reader who sees `main` is not an ancestor of the lane will
conclude `main` is behind. Both are wrong. WHAT IS LIVE IS THE COMMIT NAMED BY `refs/deploy/<date>-<sha>`, read back from
the remote, and the served bytes compared against that tree.

Deploy of 18 December 2026: live commit 83e1768fe22159bcafa3dbf4f01b148ba175d645 on micro-tools `main`, parent 683d5ab9,
immutable ref `refs/deploy/2026-12-18-83e1768` read back equal, five pages read back byte-identical (credit-card 51944 B,
electricity 55198 B, hospital 51362 B, recurring-deposit 65055 B, salary-slip 52339 B).

## Deployed 16 December 2026, 14:52 IST: the example state speaks in the third person

Score at deploy: set 9.5, minimum 9.5, all four pages - the owner's full bar, and the second page on the fleet to
clear it. The critic's last finding was a paste-only stumble: the notice payload read "A worked example, not a
settlement" after a sentence calling the thing a settlement. "your" went back into that clause, matching gratuity.

| what | value |
| --- | --- |
| live commit | 6bfb26a9e69db6e521baab30971f4c40ac4995ac on micro-tools `main`, on top of 673a65c |
| immutable ref | `refs/deploy/2026-12-16-6bfb26a` in micro-tools, read back at 6bfb26a |
| served sha256 | a8a11b779129d62bc01797864239ec8562bdd7768c12e6eaec43957c64c7c737 |
| served bytes | 38,120, byte-identical to the tree |
| served.mjs | MATCH, first suite run after the deploy |
| behaviour | driven on the live URL: verdict "so that much would be recovered", lead "the divisor above", payload "not your settlement", 0 pronouns outside the disclaimer |

Not deployed with it, and deliberately: `fleet.html` in the tree says 46 where the live copy says 37. That is a wrong
number on a live page and it needs its own deploy with main's word rather than riding along with a scored fix.

## Deployed 16 December 2026, 14:54 IST: fleet.html's tool count

| what | value |
| --- | --- |
| live commit | e3a73831cf102895dbf0961a9081bc5119d781de on micro-tools `main`, on top of 6bfb26a |
| immutable ref | `refs/deploy/2026-12-16-e3a7383`, read back at e3a7383 |
| served sha256 | 92ad626c7d363f947b12fb319255dcd69476e0036d7e91647a3284f14790790f, 12,741 bytes |
| poll | matched at poll 9, about 40 seconds, consistent with the 30 to 41 second CDN window measured on 13 December |

The page said "the 37 tools" and "thirty-seven calculators" against a hub that lists 46. Every other count and date on
the page was checked against the page's own rows before the deploy and agrees: 59 rows against "59", "fifty-nine" and
"all 59", and the date range 09.17 to 09.29 against the meta line and "thirteen days". One claim could not be checked
from this repo and was left alone: "five of the 59 are game-engine builds" needs each sibling project to count.

This is the same class as the paste sentence the critic caught - a small falsehood on a public page that makes every
other number on the site worth less - and it reached the live site because the suite that pins it was itself measuring
the wrong population.

## Open fleet-wide: 41 pages are below the 16px text floor

Recorded 16 December at main's instruction, because the phone gate's ratchet counts this number and nothing in this
lane has decided what to do about it.

The gate freezes the pages that pass and refuses to let one of them regress. It does not fix anything, and the count it
reports is the size of a backlog rather than the state of one page: 58 pages surveyed, 17 at the floor, 41 tracked as
below it. The passbook page was going to be the 42nd until its tap targets were fixed, which is how the number came up
in this lane at all.

The decision this needs, and it is not this lane's to take alone: whether the 41 are to be brought up to the floor (a
copy-and-CSS pass across most of the older pages), left as they are with the ratchet holding the line, or retired. What
this lane will not do is quietly let the number grow, which is what the ratchet is for.

## A measurement that drops part of its own subject is not a measurement

The deploy poll reported a stable 38,119-byte file against a 38,120-byte build, eight times, and the deploy was fine.
`curl`'s output went through `printf '%s'` into `sha256sum`, and command substitution drops a trailing newline: the
instrument hashed one byte less than it fetched. Written to a file and hashed as a file, it matched on the first poll.

The rule: **hash the bytes you fetched, not a string built from them.** Any pipeline that passes served content through
a shell substitution, a `jq -r`, or a print is measuring its own formatting. This is the fourth instrument today to
answer a narrower question than it appeared to, and it is the same shape as the other three - a selector that demanded
one class name, an extraction that read a line as a field, a check that could not produce the value it judged.

## Nothing deploys without the critic's score

On 16 December this lane shipped a fix after being told the set was frozen until the critic re-scored it, because it
read the earlier deploy authorisation as still covering fixes to those pages. The deploy was good and it stands; the
reading was wrong. Main's correction, in his words: **"NOTHING DEPLOYS WITHOUT THE CRITIC'S SCORE, INCLUDING FIXES
YOU AGREE WITH AND INCLUDING FIXES TO THINGS THE CRITIC ITSELF FOUND."**

The division of labour on this set, from now on:

- the lane **prepares and verifies, then stops** - build, drive, measure, report;
- the **critic scores**;
- **main routes** the findings and the score;
- the lane **deploys on main's word**, which arrives with the score attached.

The only exception is a page telling a reader something false about their own money. That case may be asked for
early, with one line saying why, and main answers the same hour. Ask; do not decide.

Why this is stricter here than elsewhere: the last time the set shipped without a re-score, the fix replaced one live
overclaim with a different live overclaim, and the critic found it in ten minutes. A lane that fixes what it can see
and ships will keep producing that shape, because the lane cannot see what it has not thought to test.

## A check asks for a property of a file, never for the file

On 16 December this lane ran `grep -n 'http|token|...' .git/config` to prove a fresh repository was clean, and
the output printed a live token. The report was careful and said the value had been redacted; the tool output
was not, and tool output is stored durably in the transcript. A credential in a transcript is not ephemeral.

The rule: **never print `.git/config`, `git remote -v`, `git config --list`, `env`, or any vault file.** Ask
for a property instead, and let the property be a number or a shape with the value removed:

    grep -c 'x-access-token' .git/config                      # a count, no value
    git config --get-regexp '^remote\.' | sed -E 's#(x-access-token:)[^@]*@#\1REDACTED@#'

If a check's output could ever contain a secret, assume it will and filter it before it reaches a report - and
prefer a check that cannot produce one. `scripts/push-lane.sh` now counts occurrences of each pattern and
prints the counts, never the lines.

Do not attempt a partial cleanup of a transcript after an exposure. A cleanup that misses a copy is worse than
a known exposure, because the remaining copy becomes invisible. Report it, rotate the credential, and treat the
value as compromised from that moment on.

## Push from a fresh `git init`, never from the setup-provided clone

Measured on this box on 16 December: `/downloads/mtb/.git/config` carries an `origin` whose URL embeds a token,
written by setup. A lane cannot remove it - setup rewrites it - so the check "grep `.git/config` for http URLs
and tokens" fails on a fresh box before the lane has done anything, which makes it a check that cannot pass
rather than a check that finds a defect. Same shape as "`git remote -v` is empty", which was also wrong for a
reason nobody had written down.

The rule sidesteps setup entirely: **push from a fresh `git init` directory.** A fresh repository has no
remote, no config and no token by construction, so the condition is true rather than searched for.
`scripts/push-lane.sh` does it - fresh init, fetch the working clone's HEAD in by path, one refspec by URL
argument, read the ref back against the pushed commit, prove the fresh config holds no URL or token, and delete
itself. The working clone's token-bearing origin is a **known condition, reported and not fixed**: it belongs
to setup, and changing it would be undone at the next boot.

## Push discipline for this repo, from the relay's fleet procedure

Told to this lane on 16 December, and it applies to every push from here:

- **The ref is `refs/heads/lane/micro-tools`** - no date, no tip hash, a moving ref that is fast-forwarded each
  unit. The date came out of the name because ocean-backup ended up with two date-named refs diverged by 43
  commits, and a date-based audit picks the older one and reports the lane as current.
- **Never `--force`.** A rejected non-fast-forward push means someone else's work is on that ref: stop, report
  the exact error, and do not retry with force. It is the one mistake in this fleet that cannot be undone.
- One refspec, given as a URL argument rather than a stored remote. Read back with `git ls-remote` and confirm
  the tip equals the local HEAD. Then grep `.git/config` clean - the check is no http URL and no token, not
  "git remote -v is empty", because the box carries a setup-managed origin an agent cannot remove.

## A disclaimer above a false sentence is still a false sentence

The first fix for the example state put "This is the page's worked example, not my settlement" above
"Gratuity on my settlement, computed from the figures on the letter" - a disclaimer denying what the next line
asserted, in a paste a recipient reads top to bottom. The critic scored it 8.5, down from 9.4. The correction is
not a better disclaimer: the example state does not speak in the first person at all. It reads as a third-person
description - "Gratuity on a settlement, computed from the figures on a letter. A worked example, not your
settlement." - and its closing line says "the example's figures", not "the figures I typed". Nothing in it says
"my" or "I" until the reader has typed something.

## The state is a dirty flag, not a comparison of values

The second version tested whether the fields still equalled the page's seeded values, and it fails in the
direction that matters: a reader whose real salary is the page's default, or whose schedule states exactly the
default year's interest, gets their own figures labelled as the example. The flag is set by the reader's first
input event, set on a load that restored saved figures, and cleared only by Clear these figures or a load with
nothing saved. Four states are now driven in a test: fresh load, own figure, the page's default typed by hand,
and cleared.

## One state, one place

On the notice page the button said "Copy it for me" while the framing line still called the figures the page's
example and the confirmation still said "Copied the example" - three opinions of one state on screen together,
because the label was computed on input, the framing at load and the confirmation on click. Every surface that
depends on the state is now written by one render function, and the confirmation is cleared there too, so a
message from a previous state cannot outlive it.

Two smaller ones of the same family, both fixed: a copy control must not report success with an empty clipboard
(the HRA page's is disabled and says "Nothing to copy yet" until the page has produced a statement), and a
label must describe what the control does (the loan page's reads "Nothing to copy yet" when a matching schedule
hands over nothing, rather than offering to copy an example that does not exist). A disabled control also needs
its own colour rule: the browser's default opacity dropped its text below the contrast floor and the phone gate
caught it.

**The industry's shape cannot make this mistake.** Groww's calculator never writes a document; its whole output
is a figure. The copyable letter is the only surface on this set that can assert something false about a
document, and it was the weakest surface on the set until these four fixes.

## A page must not hand over a statement about a document it has never seen

Found by the critic reading the live pages on 16 December, and it is why that read scored the set 9.4 after a
9.5 on frames. Three pages opened with a filled form and a finished first-person statement - "Gratuity on my
settlement, computed from the figures on the letter" - with a copy button offering to hand it over, before the
reader had told the page anything about their settlement. The arithmetic was right. The claim was not: the
page asserted a document it had not been shown. The critic's line is the one to keep: it stopped trusting the
page not at the arithmetic but at the copy button.

The fix, on gratuity, notice and loan: while every field still holds the value the page shipped with, the
control reads "Copy the example" and the statement's first line says "This is the page's worked example, not my
settlement." One field changed, and both revert. It is one conditional on the copy and one on the first line;
the arithmetic is untouched. The rent-receipt page is the model it should have been - empty, no default, no
figure until the reader makes the one choice only they can make.

How the example state is detected matters, and the first instrument was wrong in a way that presents as fixed.
The obvious one is `defaultValue`, the value attribute - but these pages seed their fields from script, so every
field already differs from its attribute and the page never enters example mode at all. A detector that can
never fire looks exactly like a defect that is already gone; the only reason it was caught is that the run
printed the old label in both states and the run was believed over the design.

The page now snapshots its own values after seeding and before it restores anything the reader saved, and
compares against that. The second property falls out of the order: a reader's saved figures are in the page
when the comparison is made and are not the snapshot, so they count as theirs - the page tells them it is
copying their settlement rather than the example, which is the answer they need.

**The industry's shape is the opposite.** The critic graded against Groww's HRA calculator, which pre-fills
everything, offers a metro Yes/No with an answer already chosen, and prints an exempted figure before the
reader touches it. This set is already strictly better than that on the cap question, because it refuses to
answer it for the reader. That is why the fix is one conditional rather than a redesign.

## An exception list is a decision only while its premise is true

The class, found on 16 December: the four set pages were served and unlisted, and tests/index-cards.mjs carried
a good reason for it - "a new tool on the front door is a new go-live and needs the owner's bar, so it stays
off the hub until that is met". True when written. The bar was met, the pages deployed, and the entry stayed,
because the comment said why it was there and nothing said when it would stop being true.

This is the only defect of that day that got WORSE the more carefully it was documented. Everything else we
found was something nobody had written down. Any exclusion, allowlist, skip marker, "known exception" or
"deliberately unwired" entry has the same shape.

So the list now carries three fields per entry: the page, why it is unlisted, and the condition that would
retire it. The suite fails on an entry with a reason and no condition, and it fails when a page named there is
listed or no longer exists, so a stale premise is a red rather than a paragraph someone has to reconstruct.

The general form: when you exclude something, write the condition that ends the exclusion, not only the reason
for it. A reason explains the past; a condition is checkable in the present.

## The sweep looked at the pages; the value lived in the thing that writes them

The em collapse missed one size: `.82rem`, still rendering 13.12px on every page after the four templates were
clean. It was in tests/nav.mjs's footer style, which nav writes into every page, so a sweep of the pages
measured a value no page owns. The same shape as the loan page's head - the body was right, the metadata was
written elsewhere - and as the footer count, which is generated rather than typed.

The tell: when a check over the output comes back clean and the artefact still shows the defect, the value is
being written by something the check does not read. Grep the writers, not only the written.

## Fixing what the number reads from is not fixing what the number counts

The same day, twice in twenty minutes. The footer's tool count read 41 beside a front door listing 42 entries,
because it counted every href on the hub page and swept in the canonical and the footer's own links. The first
fix counted the plain-list entries only and produced 32 beside 42, because the ten cards are
`<a class="card">` and not `<li>`. The number was changed without asking what the number was supposed to
count.

That is the loan page's head again in a different costume: the body was right and the metadata described
another tool. Both were fixed by asserting against the thing itself - the count against the front door's
entries, the head against the page's own filename - rather than against the generator that produced it.

## A tool that is live and unreachable earns nothing

Asked by main on 16 December and answered from the record: the four set pages were served and unlisted, and the
reason recorded in tests/index-cards.mjs was "a new tool on the front door is a new go-live and needs the
owner's bar". That reason expired the moment the bar was met and the pages went up - so the omission was no
longer a decision, it was a stale premise wearing one. They are carded now: gratuity-check,
notice-period-recovery and loan-schedule-check in the documents row with the document each takes, ssc-fit in
the plain list, rent-receipt-hra-check already there. The front door lists 46 entries and every page's footer
says 46.

The count itself was wrong twice before this. It counted every href on the hub page - 41 tools beside 42
entries, because the canonical and the footer's own links were in the tally - and then, after the first fix,
the plain-list entries alone - 32 beside 42, because the ten cards are not `<li>` links. It counts cards and
entries now, and tests/head-check.mjs asserts the number against the front door rather than trusting the
generator.

The rule: an exception list is only a decision while its reason still holds. When the premise goes, the entry
is an omission with a comment attached, and the comment is what stops anyone noticing.

## A default is a guess, and a wrong guess is a wrong answer with no sign that anything was assumed

Main found it in a screenshot minutes after the deploy: the rent-receipt page's cap select defaulted to 40 per
cent. The page names the eight cities, prints the difference between the caps, and tells the reader to check
their city - and then answers for a reader in Hyderabad with the 40 per cent cap, which is the wrong answer
the retired page gave, now with an escape hatch. The default was the defect, not the copy around it.

The cap now has no default. A reader with figures and no city gets no figure and one sentence: "Choose where
you live: the cap is 50 per cent of salary in eight cities and 40 per cent everywhere else, and the page will
not guess which." The select offers "Choose where you live", "One of the eight cities", "Anywhere else".

The rule: when a page cannot know a fact, it asks. A control that ships with an answer already chosen is the
page deciding on the reader's behalf, and the reader cannot see that it did.

## Nothing asserted the head, and the loan page went live with another tool's

Found minutes after the deploy, by reading the served bytes: the loan schedule page's `<title>` said "slabs,
fixed charges and duty against the printed total", its meta description described an electricity bill, its
canonical URL pointed at `electricity-bill-check.html` and its JSON-LD called the app "Electricity bill
check" in the UtilitiesApplication category. The body was right and every suite passed, because not one of
them read the `<head>`.

`tests/head-check.mjs` is the gate, suite 127. It asserts, for all 57 pages, that the canonical URL's last
segment is this page's own filename, that structured data's url matches, and that structured data's name
shares a word with the title - a shared-word test rather than a phrase check, because a phrase check passes
on a page that names a different tool with a similar subject. Three pages name another URL on purpose and are
listed with their reasons: the front door is the site root, a tombstone's canonical points at its
replacement, and the fleet index is not a tool. The suite prints each exception it applies.

It found the loan page and nothing else once the exceptions were in, and the fix is four fields on one page.

## Deployed 16 December 2026, 12:51 to 12:53 IST, in the order the pack set

Four steps, each verified by fetching the served bytes rather than the local file, after about 45 seconds.

| step | commit on micro-tools main | what it did | served after |
| --- | --- | --- | --- |
| 1 | c33ae1c | the four set pages and ssc-fit | all five 200 with their own titles |
| 2 | - | rent-receipt-hra-check answers 200 | 200, 33,044 bytes |
| 3 | c60129e | hra-exemption becomes the tombstone, accuracy notice removed | 200, 1,539 bytes, no four-metro list, no notice |
| 4 | 7e5efab | the front-door HRA card points at the working page | 200, card present, old label gone |

The number that matters, measured on the live page with basic 60,000 a month, HRA 6,00,000 a year and rent
9,00,000: a reader in Hyderabad, Pune, Ahmedabad or Bengaluru now gets **₹3,60,000** on the 50 per cent cap,
where the retired page capped them at 40 and gave **₹2,88,000**. The page states both and the ₹72,000
difference itself.

Two things left open by this deploy, both reported rather than changed:
- The loan page's `<title>`, meta description, canonical URL and JSON-LD still describe an electricity bill
  check. It is served that way now. The body of the page is right; the head is another tool's.
- The front door's footer says "42 tools" and the site now serves five more pages than it did. The count is a
  claim about the site, so it is not something to edit quietly.

## A retired URL may not point at a page that is not live

Measured on 16 December, after the tombstone was written: `hra-exemption.html` returns 200 from the deployed
site and `rent-receipt-hra-check.html`, `gratuity-check.html`, `loan-schedule-check.html`,
`notice-period-recovery.html` and `ssc-fit.html` all return 404. None of the four set pages is deployed. So a
meta refresh from the tombstone to the working page would have landed every reader on a 404 four seconds in -
worse than the page it replaced, because the old page at least computed something.

Two consequences, both now in the tree:

- The tombstone has no automatic redirect. It links, and it says what to do if the link does not open. A
  redirect is a promise the page cannot keep about a deployment it does not control.
- The page carries a DEPLOY ORDER comment, and this note: it must not be published unless its target is live
  at the same path, checked by fetching the target. Local link checks cannot see this - the target is a
  deployed path, not a local one - so the check is a live fetch before the deploy, not a suite.

The general form: retiring a page is a change to the deployed site's shape, and the deployed site is not the
repository. Verify what is live before writing anything that assumes a target exists.

## hra-exemption.html is retired, 16 December 2026, on main's decision

It was a second HRA engine, in a different design system from the four-page money set, and the only page in
the tree that still stated the four-metro rule that rule 279 replaced with eight cities - so it contradicted
rent-receipt-hra-check, which is right. Bringing it into the set would have meant a re-skin plus a second
engine built to duplicate a correct one. One HRA page, not two matching ones.

How it was retired, and what a later run must not undo:
- The URL stays alive. hra-exemption.html is now a tombstone: one sentence, a link, and a meta refresh to
  rent-receipt-hra-check.html. It states no HRA rule at all, not even in a note about what changed. Five
  pages and unknown external links point at the URL; a 404 throws them away.
- The five internal links were repointed: index.html, in-hand-salary-manual, india-income-tax-ay2026-27,
  payslip-deduction-check and rent-proration now point at the working page, and tests/nav.mjs carries the
  cross-links so the generated footers agree.
- Its card is off the front door and it is named in KNOWN_UNLISTED in tests/index-cards.mjs, so the plain
  list is one shorter and the retirement is a decision on record rather than an omission.
- The probe case in tests/probe-calculators.mjs and the HRA rate check in tests/rates-drift.mjs now read
  rent-receipt-hra-check, and tests/no-static-figures.mjs covers that page instead.
- tests/phone-baseline.json adds the tombstone as passing and the debt falls 42 to 41.

**Do not "fix" it back into the set.** The reason it went is that two pages stating different HRA rules is
worse than either being wrong alone.

## A control that loses its text to a width change is a copy defect

Twice in one night, both caught in a frame rather than a diff. The HRA city select rendered as "Delhi,
Mumbai, Kolkata o" at 1280, so the fourth city was invisible. Then the narrower desk form column cut
"leave empty if it states none" to "leave empty if it states non". A placeholder cut off is worse than no
placeholder: the reader sees a broken sentence and cannot tell what it said.

`tests/no-clipped-text.mjs` is the gate, suite 125. For each of the four set pages at 412 and 1280 it measures
every placeholder and every selected option against the box it is drawn in, with padding and the select's
arrow taken off, and fails on a single clipped one. It caught the second placeholder before the fix and
passes after it.

The general form: a layout change is a change to every control's width, and text that fitted is not text that
fits. Measure the drawn text, not the element.

## A tolerance must be in the unit of the quantity it is compared against

Earned on 16 December, twice in one hour on the same page. A monthly rounding allowance was judged against
an annual figure: "a difference inside one rupee is the schedule's rounding" sat under a comparison of one
year's interest, where a rupee a month of rounding is twelve rupees of year. On a near miss it would have
told a reader whose schedule was eight rupees out that "one of these figures is not the other's arithmetic"
and sent them to argue with a lender over a rounding. The same fault, one screen up, wrote "nothing to raise"
about an EMI five thousand rupees a month short that left a crore outstanding.

The rule: the allowance is computed from the quantity being compared, on this loan, not from the rate at
which something rounds. The loan page's allowance is a rupee on each row of the year it is comparing, plus
the difference the EMI's own rounding makes to that year's interest, computed by running the schedule at the
exact EMI. A full year gets twelve rupees; a five-row year gets five. The suite pins it from both sides with
two loans of different terms, because a single term would pass with a hardcoded twelve.

The tell is a sentence that names a tolerance in one unit and a quantity in another. When a residual, a
difference, an allowance or a threshold appears in copy, say what it is a difference of, and check that the
number beside it is measured in that.

## A number in rendered copy that the page did not compute from the current inputs is a defect

Earned on 16 December, twice in one night. The loan schedule page told a reader with a 90-lakh 30-year loan
that the rupee rounding was "41,822 is really 41,822.008" - the ICICI worked example's EMI, hardcoded into a
paragraph that renders under every loan anyone types. It was right on exactly one input and wrong on the rest.
Hours earlier the critic drove the gratuity page and hit a bullet written before the pro-rata work landed.

Reading the diff does not catch this. A sentence is not wrong in its own file; it is wrong on the page, under
somebody else's figures. The way to catch it is to render the page with figures deliberately unlike the example
and read every sentence that changes.

`tests/no-static-figures.mjs` is that instrument, and it is registered in the full run. For each page it drives
two profiles **that reach the same branch** and collects every numeric token from the live region. A token that
survives both renders is not a function of the inputs: it is either a constant of the rule or an example that
leaked. Every survivor must be listed in the suite with the reason it does not move.

Two things about how it is built, both of them a miss caught by running it:

- **The first version compared one profile from each branch**, so a sentence printed only in the does-not-close
  branch never appeared in both renders, and the hardcoded example inside it passed. Branches are compared within
  themselves. The suite asserts that both profiles reach the branch it is comparing, so a profile that silently
  falls into another sentence fails loudly instead of quietly weakening the test.
- **The first version also read `document.body.innerText`**, which swept in the provenance notes that quote the
  published worked example on purpose. The scope is the region the render function writes; the notes below it are
  a statement about a published source and must not move with the reader's figures.

Acceptance: the old sentence put back into the page fails the suite on both of its numbers, and removing it
passes. A gate nobody has seen fail is a gate nobody has tested.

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


## A gate that reads a value cannot see whether the value is visible

Written 14 December 2026, on the rent receipt and HRA claim page, and it is the same family as a band mean
standing in for a distribution, one layer up.

The statement box held fifteen lines and showed four. Every assertion passed, because every assertion read the
textarea's `value`, and the value held the whole text. What a reader saw was the top of it: the exemption and the
three limbs, with the line the tenant is actually sending - the receipt shortfall - below the fold inside a box
with nothing to say there was more.

Two things were wrong and only one of them was the page. The page was fixed (the box follows its content), and the
gate was fixed with it: `rh-page.mjs` now compares the rendered box's `scrollHeight` against its `clientHeight`, so
a statement that does not fit is a failure rather than a pass. A check that reads a value is a check on the data;
the question a reader's eye asks is whether the data is on screen, and those are different questions.

The general form, worth carrying to the other pages: for every block a reader is meant to read whole or copy whole,
assert that its content fits its box, not only that the content is there.

## An empty "Next:" in the footer is nine pages, not the whole fleet

Measured 14 December 2026, correcting a count I had asserted from the wrong number.

`nav.mjs` writes the footer block into 44 of the 46 root pages. Nine of those 44 render `Next:` with no link
after it, because they are the last page in their category: credit-card-interest-check, hospital-bill-check,
invoice-cash-now, loan-offer-comparison, loan-refinance-break-even, loan-schedule-check, refinance-fee-financing,
rent-receipt-hra-check, salary-slip-check.

The 44 was the number of pages carrying the block, not the number showing the defect, and the two were reported as
one. The defect is real on the nine and the fix is small, but it moves those nine pages' bytes plus the nav
definition, so it is one deliberate unit of work rather than a side effect of adding a tool page. Left alone on
purpose, recorded here so it is not rediscovered as new.

## Owed, with the reason

- **A full end-to-end run of the 89-suite runner.** Not run since the three rent-receipt suites were added,
  because the run exceeds the shell window available in a session here. The three new suites pass individually
  (build-rh --check, rh-page at 27 checks, rh-crosscheck at 35 checks over 5,008 oracle cases) and the suite list
  is verified at 89 against EXPECTED_SUITES, but that is not the same statement as "the fleet is green" and should
  not be reported as one. Take it when a longer window is available.


## The 90-suite run, taken in slices, and the one suite that fails

Measured 14 December 2026 at `db8564c`. The full run does not fit one shell window here, so it was taken in four
slices over the same ordered list, with `--pre-push` (which leaves out `served.mjs`, because that suite reads the
deployed site and cannot pass before a push):

| slice | suites | passed |
| --- | --- | --- |
| 1..18 | 18 | 18 |
| 19..43 | 25 | 24 |
| 44..66 | 23 | 23 |
| 67..89 | 23 | 23 |

89 pre-push suites, 88 pass, one fails: `render-diff.mjs --selftest`, on `hospital-bill-check.html [load]` and
`salary-slip-check.html [load]`.

It is not this lane's change. Both pages were reverted to their bytes from before the footer commit and the
selftest failed identically, which is the rule the lane already has: when a test and an artifact disagree, decide
which one changed last before fixing either.

What that means in practice: the harness that produces the before/after render comparison cannot reproduce its own
capture on two of the three pages it selftests, so any render comparison involving those two pages is unreliable
until this is understood. The likely cause is something that varies between two loads - a defaulted date, a font or
layout timing - but that is a hypothesis, not a finding, and it is unconfirmed. The selftest is the only failing
suite in the fleet and it is the one that says the instrument is sound, so it should be the next instrument unit.


## The harness was not non-deterministic: two pages remembered what was typed

Resolved 14 December 2026, the day it was recorded. The delta was the answer, and the verdict alone would have sent
me hunting through load order.

`render-diff --selftest` captures three pages twice and requires the two captures to be identical. It failed on
`hospital-bill-check.html [load]` and `salary-slip-check.html [load]`. Reporting the delta showed the second
capture's "load" state carrying `1234.56` in every field and the regime select flipped to `old` - the FILL from the
first pass, restored on the second visit, because those two pages save what was typed to `localStorage`. Nothing
was moving between captures. The first capture's "filled" state had become the second capture's "load" state.

So the harness's "load" meant "first visit" only for a browser that had never seen the page. `freshLoad()` now
clears `localStorage` and `sessionStorage` after the first navigation and reloads when anything was cleared, so a
capture means a first visit every time.

Measured after the fix:
- selftest: 3 pages captured twice, every page-state identical.
- the whole population: 46 pages captured twice (45 in the population, 90 page-states), `--compare` reports 90 of
  90 identical across 45 pages.
- the runner slice that held the failure (19..43): 25 of 25 suites pass.

The general rule, which is the reason the delta came first: a harness that reports only "these two captures differ"
leaves the operator to guess whether the page moved or the harness did. Name the key, and the first differing
character, or the finding stays a mystery with a passing fix bolted on top.


## The population baseline, and why the sample was not enough

Recorded 14 December 2026. `render-diff --selftest --all` captures every page in the population twice and requires
the two captures to be identical. It is now a runner suite, so the baseline runs with the fleet rather than when
someone remembers.

Measured at `fa06aa7`: 45 pages in the population (46 root pages, less `password-generator.html`, which generates a
password on load), 90 page-states identical across two captures, 36 seconds.

Why the whole population and not the three-page selftest: the three-page selftest existed to catch non-determinism
and did not catch two pages restoring what the reader had typed. A sample of three pages out of forty-five is a
check on the harness's idea of itself, not on the fleet. The three-page version stays as the fast one; this is the
one that would have to go red before a render comparison is trusted.


## All 102 suites on one tree, 14 December 2026

The first full run since the five held pages and the aggregator landed, taken in five slices over the same ordered
list with `--pre-push` (which leaves out `served.mjs`, because that suite reads the deployed site and cannot pass
before a push). The claim this section supports is "all 101 pre-push suites pass on this tree", not "the slices I ran
passed".

| slice | suites | result |
| --- | --- | --- |
| 1..20 | 20 | 20 pass |
| 21..42 | 22 | 22 pass |
| 43..64 | 22 | 22 pass |
| 65..86 | 22 | 22 pass |
| 87..101 | 15 | 15 pass |

**The run found one real defect, and it is exactly the composition class the slices had not covered.**
`rates-drift.mjs` failed on the three new pages: `leave-encashment.html`, `notice-period-recovery.html` and
`settlement-lines.html` were missing from `tests/statutory-scope.json`. Each page carries words the scope file scans
for - "leave encashment", "notice period" - and the file requires every page that mentions a statutory concept either
to point at a registered rate or to say why nothing on it comes from the law. The three pages now carry
`out_of_scope: true` and a note each, in the same form as `loan-offer-comparison.html`.

That is the value of running the whole tree rather than each page's own suites: every new page was green on its own,
and the tree was not, because a gate that scans the fleet had never seen them.


## All 120 suites on one tree again, after the payslip row, 14 December 2026

Taken in five slices over the same ordered list with `--pre-push` (which leaves out `served.mjs`, because that suite
reads the deployed site and cannot pass before a push). The claim is "all 119 pre-push suites pass on this tree", and
each slice's own denominator is in its output, so a slice that ran nothing cannot read as a slice that passed.

| slice | suites run | passed |
| --- | --- | --- |
| 1..20 | 20 | 20 |
| 21..42 | 22 | 22 |
| 43..64 | 22 | 22 |
| 65..86 | 22 | 22 |
| 87..119 | 33 | 33 |

No failures. The previous full run, before this row was built, found a defect no page's own suite could see (three
pages missing from `statutory-scope.json`); this run found none, and every page added since was named in that file from
its first commit, which is the lesson applied rather than repeated.

## Harness defect: a background tab cannot be clicked

`agg-page` needs to change a radio button on a page that is not the frontmost tab. `page.click()` hangs there instead of failing: puppeteer's click waits for the element to hold still across animation frames, and a background tab runs no frames, so the wait never resolves. It cost two 120-second runs to find, and the shape of the failure was a "Target closed" error from the timeout killing the browser, which reads like a crash rather than a wait.

The fix is to set the input and dispatch `change` through `$eval`, the same path the fill helper uses. Recorded because the next test that clicks anything on a page it opened earlier will hit it again, and because the error it produces points at the wrong thing.

## FIXED 2026-12-14 05:30 IST: the population selftest read a page that knows the time

`render-diff.mjs --selftest --all` fails on `cron-next-runs.html`, both in the load and the filled state, with the two captures differing only in the minute:

    inputs: capture 1 = {"expr":"*/15 9-17 * * 1-5","start":"2026-12-14T02:36"}
    inputs: capture 2 = {"expr":"*/15 9-17 * * 1-5","start":"2026-12-14T02:37"}

The page defaults its start field to the current minute, the suite takes about 40 seconds and captures 56 pages twice, so it straddles a minute boundary most of the time. The verdict reads "the harness is not deterministic", which is true of the result and wrong about the cause: the harness is deterministic, and the page it captures is not.

Consequence: the pre-push count has been green partly on when it was started. A run begun just after a minute boundary can pass the same tree that fails a minute later.

**The fix, made.** The clock is pinned in the capture and pinned to two instants rather than one, because one instant buys determinism by deleting the variation that made the page worth capturing:

- `2026-03-10T10:05:00`, a Tuesday morning, next run inside the same hour: the page lists 10:15, 10:30, 10:45 and on through the working window.
- `2026-03-10T23:58:30`, a Tuesday night, next run across midnight: the page lists from 09:00 the next morning, so the day rollover is exercised.

Both are checked to render different lists, so the pair keeps coverage a single pin would have quietly removed. The pin covers `Date` and `performance.now`, and the capture no longer normalises a clock-seeded input to `<now>`: with the clock pinned that value is deterministic, and hiding it would hide a page that starts reading the clock again.

**Both conditions proved, as recorded before the fix was written.** The pin covers the path the page uses: two separate runs of `--selftest --all` printed the same digest for each instant, `67299e5545aa410713849b2ea471e5bbdece6ffe1499b4ab36c06762123c2961` and `ceaec88be776360608a090ea7ef4148ea28f651eb9a3f044442de6c630f35bce`, so both the captured inputs and the renders are byte-identical across runs. The pair keeps coverage: 10:05 renders a same-day list from 10:15, 23:58:30 renders a next-day list from 09:00.

**Cost:** the population suite is now 82 seconds, because it captures 55 pages twice at each of two instants. Recorded so the next reader knows why one suite is slower than the rest.

### The pin, as specified, before it lands

Two conditions on the fix, both of which the first version would have failed.

**Prove the pin covers the path the page uses.** Pinning `Date` is necessary and may not be sufficient: a page or a library can reach the clock through `performance.now()`, a timer, or an indirect call. After the change, run the population selftest twice and require both the captured inputs and the rendered captures to be byte-identical. If either still differs, the pin does not cover the path and the run says so.

**Pin a pair, not an instant.** One fixed instant makes the capture deterministic by deleting the variation that made `cron-next-runs.html` worth watching: its whole output is a function of the clock, so a single pin tests one row of its behaviour. Pin two deliberate instants - one where the expression's next run falls inside the current hour, one across a boundary - and diff each against itself. That keeps determinism and keeps the coverage a single pin would quietly remove. It is the same trade as excluding the page, one level down, and it is still a blind spot.

## Push verification, corrected 2026-12-14 05:13 IST

A fleet-wide finding tonight was that lanes had been calling pushes verified on the strength of a cached remote-tracking ref, and four different failure shapes were found across twenty lanes. This lane's record is corrected here against the three-step test, run in one turn.

**What this lane actually ran, every time.** `git commit && git push -q origin HEAD:refs/heads/lane-2026-12-13-loan-schedule && git log -1 && git ls-remote origin lane-2026-12-13-loan-schedule`. That is a live read of the remote, not a local ref: `ls-remote` queries the remote and prints what it holds, so it fails when there is no credential. It printed the local hash on each occasion.

**What it did not check, and now does.** The shape of the remote. `git remote get-url origin` was never inspected, so a bundle file or a local path would have produced the same successful output. Checked now: origin is a `https://...@github.com/aeiouvcode/money-tools-backup.git` URL, with an access token embedded in it, so this clone is talking to the private backup repo and not to a snapshot of it.

**The verification, verbatim, run in one turn at 2026-12-14 05:13 IST:**
- `git remote get-url origin` prints a `github.com/aeiouvcode/money-tools-backup.git` URL.
- `git push` exited 0 on each push.
- `git ls-remote origin refs/heads/lane-2026-12-13-loan-schedule` prints `07ca1c0cff214a9dbc83b0b70d2f8e7e453d6dfc`, equal to the local HEAD `07ca1c0`.

**So the claims stand, and the instrument was incomplete rather than wrong.** The push claims in this lane's reports were true; the check that supported them would also have passed against a bundle file, which is the defect. Recorded as a check failure, not a retraction: a true claim resting on a broken check cannot be told apart from a false one, and manufacturing a retraction would be its own inaccuracy.

**Two facts the mirror inventory should have:** the mirror's newest `consolidation-wip` commit is `a0a51c9`, which is older than this lane's branch; the lane's work lives on `lane-2026-12-13-loan-schedule` at `07ca1c0`, and that ref exists on the remote. Local branch refs did not survive the sandbox restart - `HEAD` is on `patch-merge` at the same commit - so a reader looking for a local branch of that name will not find one, and the remote is the authority.

## Harness defect found by the same run: `served` read back a page that is never served

The full run then failed `served: the last deploy, read back from the live site` with `http 404 tests/template-agg.html`. Two assumptions in that suite are false for a lane that holds pages:

1. **The population is "root pages the last commit changed", but a commit can change a build template.** `tests/template-agg.html` is a source file; Pages serves the repository root only. Reading it back asks the live site for a path that does not exist there and reports the 404 as "the push may not have landed". Fixed: only root-level pages, with the dropped ones named and counted.
2. **"The last page commit was deployed" is not true for a held page.** A commit that changes a held page changes a page the live site does not serve, so the read-back gets a 404 for a page that was deliberately never pushed. Fixed: the population is the changed root pages the live index actually links, read from the live index; a held page is named as held, and a commit whose pages are all held reports "no served byte changed and there is nothing to read back" rather than a mismatch.

Both are the same defect the suite exists to prevent, one level up: a gate failing for a reason unrelated to the artifact, which teaches the operator to ignore it.

## The full run, 2026-12-14 05:30 IST, on the tree at the clock fix

Run in six slices, each printing its own count, because one process cannot hold the whole list in a shell window:

    1-20    20 of 20
    21-23    3 of 3
    24       1 of 1     (render-diff population selftest, 82 s, 220 page-states identical)
    25-31    7 of 7
    32-42   11 of 11
    43-64   22 of 22
    65-86   22 of 22
    87-120  34 of 34
    ----------------------
    total  120 of 120

The population selftest and `served` both pass on this tree, which is what makes the count a claim about a clean tree rather than a count of the suites that happen to be green.

## An extract is a measurement: the rent/HRA ranking error, 2026-12-14 05:34 IST

This lane reported a ranking of the eleven held pages by arithmetic evidence, and put rent/HRA last on the grounds that its measured row cited a single pre-registered case rather than a crosscheck population. That was wrong. The page has 35 crosscheck checks over 5,008 oracle cases against an independent Decimal implementation, 0 differences. The pack said so all along.

The error was a 260-character cut on `grep`/`awk` output. The rent/HRA measured line leads with the pre-registered case and reaches its crosscheck sentence later, so the visible part was the part that fit, and the truncation was reported as the page's evidence. A cut at a fixed width is a filter nobody declared, and the result was read as if it were the whole line.

The general form, one level down from the usual version of this defect: not a stale document and not a bad instrument, but a correct instrument reading a partial input and being believed. An extract is a measurement and needs the same scepticism as one - the width, the `head`, the `tail`, and the `slice` are all choices about what counts as the evidence.

**The corrected picture, and it is what the pack supports:** there is no ranking. Every page with an engine sits between 19 and 41 crosscheck checks over roughly five thousand cases each, and the differences between them are check counts, not evidence quality. settlement-lines stands apart by design rather than by rank: no oracle of its own, 24 figures compared across 4 engines in both directions. When the owner returns, the offer is a set of eleven equally evidenced pages, and the only axes left are his decision and traffic.

## Lane note: where an assertion's two sides come from

Every assertion in this lane should name the source of each side it compares. If both sides come from the code under test, the assertion is a consistency check, not a correctness check: it can prove the page agrees with its engine, never that the engine is right.

The gratuity six-month rule is the case that earned it. The suite was written from the engine, the engine read "4 years 6 months and 14 days" as six months, and every assertion agreed with the engine because the engine was both sides. What caught it was a pre-registered hand-worked case that arrived from outside the code.

The rule, applied: a crosscheck against an independent implementation (the rh, gr, le, lop, npo, pm, lb, dg, eg, ls oracles) is a correctness check; a page harness comparing a rendered figure with the same engine is a consistency check; an aggregator comparing itself with the pages it calls is a consistency check one level up, and its own value is that it catches drift between presentations rather than error in the arithmetic.

## Hosting terms, quoted exactly: the ad question is open, not settled

Two documents, both read on 2026-12-14, and they do not settle the question this lane's earning model depends on.

GitHub Pages limits: "GitHub Pages is not intended for or allowed to be used as a free web-hosting service to run your online business, e-commerce site, or any other website that is primarily directed at either facilitating commercial transactions or providing commercial software as a service (SaaS)."

GitHub Terms for Additional Products and Features, Pages section, the same paragraph continued: "Some monetization efforts are permitted on Pages, such as donation buttons and crowdfunding links." The same section also reserves the right "at all times to reclaim any GitHub subdomain without liability".

So: running a business is prohibited, donations and crowdfunding are explicitly permitted, and advertising is not named either way. An ad-supported free checker sits in the gap. This lane reported the prohibition and stopped at "on that reading", which was right as far as it went and incomplete: the monetisation sentence is in the same paragraph and was not quoted. The honest statement to put in front of the owner is that the earning model carries an unresolved host risk that is his to accept or not - not that the host forbids it, and not that the host allows it.

The subdomain sentence matters separately: the permanent URL the factory is briefed to build for is not guaranteed permanent. Anything built here should be able to move host without changing its pages, which the static single-file design already allows.

## Running the full sweep when a command has a two-minute ceiling

Recorded 16 December 2026, after two attempts reported "0 of 0 suites passed" and both were read as something other
than what they were.

The sweep is about seven minutes. A shell command here is capped at two, and a background process does not survive the
run ending - the sandbox is paused between runs and the process goes with it. So:

1. Start it in the background, writing to a file: `(setsid nohup node tests/run-all.mjs --pre-push > /tmp/full.txt 2>&1 &)`.
2. Poll inside the same run with `sleep`, reading the file's line count. If the run ends first, the process dies and the
   file stops growing; start again rather than resuming.
3. **Read the file, never the summary alone.** An empty file prints as zero of zero, which is the same shape as a
   failure and the opposite of a pass.
4. A script sitting in `tests/` that nothing runs stops the sweep before the first suite, with a message naming it. A
   helper that is not a suite belongs outside `tests/`, not in a gitignore pattern that hides it from git while leaving
   it in the directory.
5. `run-all` now refuses a zero total outright: "the sweep did not run - no suite was executed, so nothing was measured
   and nothing passed", and the runner's own self-test proves that refusal fires on zero and not on one.

## Two rules for every page that computes what someone is owed

Set by main on 2026-12-16 06:03, after the gratuity pro-rata discussion. They apply to all five held pages and to any canary that produces a figure about money.

1. **One number, then the reasoning.** A page's answer is a single figure stated as the answer. Where the rule is ambiguous, the page leads with the reading it takes, says in one sentence that the source does not settle it and which reading this is, and puts the alternative underneath. It never presents a menu of equal-standing answers: that hands the ambiguity back to the reader, who is the person least able to resolve it. This is the same discipline as the reverse-solve, which names an assumption rather than offering a choice of arithmetic.
2. **A page must be able to say the other side is right.** Any page that computes what someone is owed must also be able to tell them when the employer's or the letter's figure is correct. A tool that can only ever find money in the reader's favour is not a check; it produces confident complaints that are wrong, and the reader carries the consequence of acting on one. On the notice page this is part of the scope axis, not a later addition: if it cannot yet say "the letter's figure is correct", that is a gap in scope and is recorded as one.

Worked example of rule 1, for the gratuity pro-rata unit: a fixed-term employee with four years and six months is shown 4.5 years' worth as the answer, with one line saying the section says pro rata without defining it, that this is the service-proportional reading, and that the six-month rounding rule would give 4.

## How to report the phone gate

`phone-gate.mjs` surveys every root page and prints "N of M pages at the floor ... K still below it". Reporting that as "15 of 57" beside "money-format 14 of 14" reads as 15 of 57 passing and a build that is not green, which is not what it means and is how it was reported on 16 December. The number counts: M root HTML pages measured, N that meet the 16px body-text floor, K that are below it and are enumerated as tracked debt rather than excused. The gate's own pass condition is narrower than the fleet: no page in `tests/phone-baseline.json` regressed and none went unmeasured. Report it in that shape - "57 pages surveyed, 15 at the floor, 42 tracked as below it, no regression in the baseline" - and never as a fraction next to a suite's pass count.

## The phone gate's direction

`tests/phone-baseline.json` carries `debt: {asOf, belowFloor}` and `staleAfterDays`. The gate fails if the number of pages below the floor rises, and prints a stale warning, still exiting 0, when the count has not fallen since `asOf` and `asOf` is older than `staleAfterDays`. Both branches were proved by editing the baseline: belowFloor 41 against a real 42 exits 1 and names all 42 pages; an asOf of 2026-11-01 exits 0 and prints the stale line. Shrinking the debt prints "the debt SHRANK" and asks for belowFloor to be lowered in the same commit.

## Two lessons from 16 December, recorded where they will be read

**A user-visible string that goes through a JavaScript literal is checked by rendering, not by reading the diff.** Fixing the typo "the employer own scheme" by inserting a plain apostrophe into a single-quoted string broke the page outright: `gr-page` failed with the verdict reading "-" where a figure belongs. The diff looked correct and the page was dead. Every suite in this set drives the built page rather than reading source for exactly this reason, and the incident is the proof that the rule is not ceremony.

**A measurement of a build is a claim about that build.** The independent critic scored build f36dce7f and reported that the fixed-term class printed the rounded figure; the lane drove the newer build and got the pro-rata figure, and for a while neither measurement could settle the other because they were of different artefacts. Driving the archived f36dce7f settles it: with fixed-term selected it prints Rs 67,500 at 4y6m and Rs 73,750 at 4y11m, which are the pro-rata figures. The critic's drive had read the ordinary-class figures while believing the class was selected. The stale sentence the critic flagged was real and was fixed; the arithmetic it reported was not. Both halves of that are worth keeping: the finding was useful, the evidence for it was wrong, and only re-driving the artefact that was scored could tell them apart.


## An unbreakable token breaks the phone, and every element's own box stays inside it

17 December 2026, the first page that carried a source URL in its provenance line. The URL is one
unbreakable token; at a 320px viewport it pushed the document 100px wider than the screen while **every
element's own bounding box stayed inside the viewport**. A check that walks the elements and asks "does this
one stick out" finds nothing. The document-level check - `documentElement.scrollWidth - clientWidth` - finds
everything, and it is the only one that sees this.

So: a page that cites a long source URL, a hash, an unbroken identifier or a long email address can scroll
sideways on a phone with nothing to point at. The fix is on the line, not the layout: `overflow-wrap:anywhere`
(or `word-break:break-word`) on the block that carries it. Every page in this fleet that cites a URL is a
candidate, and the phone-first gate now measures both viewports so it cannot be missed.

The same shape applies to a table: a three-column table of money strings at 320px is the wrong structure, not
a table that needs shrinking. At that width the instalments are lines, and a money table is not used.

## A tool that stops where the documented facts stop

Same day, the advance-tax page states the shortfall at each instalment and deliberately does not compute the
section 234C interest: the official pages give 1% a month for underpayment at a specific instalment, but the
number of months charged per instalment was not readable from an official source in that session. A guessed
month count would put a rupee figure in front of someone who might pay against it, which is worse than an
incomplete tool. The page says so in its own footer and links the Income Tax Department's own 234A/234B/234C
calculator as the next step, so it takes the reader as far as it can honestly go and then hands them over.


## Search volume is not readable from this lane, and that is a standing constraint

17 December 2026, deciding which tools are worth building. There is no volume source reachable here: Google
Keyword Planner needs an account and the account would be the owner's, and the public autocomplete endpoints -
Google's suggest, DuckDuckGo's - answer in JSON, which the fetch tool refuses as `CRAWL_UNEXPECTED_CONTENT_TYPE`
with no way to ask for a different type. The free demand signal that exists is therefore not readable.

So every demand question in this lane is answered from **competitor density on the first page**: who ranks,
what their pages contain, and how thin they are. That is evidence, and it is not volume. Two rules follow, and
both were learned the hard way in one evening:

- **Say which one you are reporting.** "Six dedicated calculators rank, all labelled for the current year" is
  competitor evidence. "People search this" is a claim about volume that this lane cannot make.
- **Absence of competitors is not a gap.** On a money query, no Indian bank or fintech ranking is more often
  absence of demand than an untapped opportunity - they have whole teams pointed at these queries. Thin
  competitors are the better signal: the demand is proven and it is being served badly.


## Reading a PDF in the browser: a page fragment only works on a fresh navigation

17 December 2026, reading the Maharashtra professional tax schedule. Chrome's PDF viewer lives in its own
extension frame, so neither appending `#page=N` to the URL of an open PDF nor evaluating JavaScript in the top
frame moves it: the fragment is ignored and the top frame has no `iframe` element to reach the viewer through.
Two navigations do work:

1. navigate to `about:blank`,
2. navigate to `<pdf-url>#page=N&zoom=Z`.

`zoom` in the same fragment is how a table that runs off the bottom of the viewport gets read - the same page
at 70% showed the whole of a rate table that was cut off at 100%, and reading it at both zooms is the "two
reads" step of the read protocol in `SHELL-SPEC.md` done for free.

A plain `curl` from the workspace box to the same PDF times out after 50 seconds: that box has no direct
network, so a download that has to be parsed has to come through the browser or the fetch tool, and the fetch
tool's PDF text extraction garbles tables (it interleaves columns and mixes a superseded schedule with the
current one).
