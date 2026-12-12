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
