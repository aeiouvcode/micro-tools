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
