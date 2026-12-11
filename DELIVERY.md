# How a bundle leaves this clone

Rules that came from a mistake, kept here so they outlive the unit that made them.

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

The generator lives with the page, not here: /downloads/fleet-index/gen2.py with NOTES.md beside it and
the durable copy of the page at /downloads/fleet-index/fleet.html. The page carries no script and makes no
request: the count is baked at generation time in two places, the back link label ("35 tools") and the
row's prose ("thirty-five calculators"), so there is no runtime fallback and regenerating is the only
thing that keeps it true. If a later version ever fetches the count at runtime, it must print no number
at all rather than a stale one when the fetch fails.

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
