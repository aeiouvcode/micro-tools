# Decision, 18 December 2026: the copied letter carries a sentence pointing at the working

## The decision

settlementMessage() in move-out-settlement.html gains one sentence before the closing, in the letter's own register,
pointing at the page that holds the arithmetic:

    The working is at https://aeiouvcode.github.io/micro-tools/move-out-settlement.html if you want to check any line.

A SENTENCE, NOT A BARE URL ON ITS OWN LINE. A URL after "Thank you," reads as a footer or a signature block and invites
the recipient to think they are being pointed at a website rather than at the arithmetic. One short sentence does the same
work and reads as an offer. Plain, courteous, no marketing, nothing that sounds like the tool selling itself.

## Why

The letter asks the landlord to check the arithmetic and did not give them the arithmetic: "Could you confirm whether
this agrees with your calculation, and if a line differs, tell me which line and on what basis?" was the last thing in it,
and the URL existed only in the statement the reader sees, not in the 725 characters the button hands over. So the reader
who copies it could not be verified by the person it is addressed to.

That is the same complaint this page already fixed once from the other side: lq-page's statement carried a DIFFERS
verdict and no sentence to send, and the fix was to give the reader something to send. Here the reader had something to
send and the recipient had no way to check it.

Nothing in the tree recorded a decision either way - a grep of DELIVERY.md and PRE-REGISTRATION.md for the letter's
design turned up only disclaimers on other pages and a deposit-letter test demanding an exact string - which is why it
was raised as a question rather than changed quietly.

## Status: decided, not yet applied, and the reason is the cost

The edit is one line but it moves the tree key, which would invalidate the 8-of-8 verdict at tree af78efff and cost a
re-key to re-cover. A re-key must not be spent on a comment-sized change: it is folded into the next commit that moves
the tree for another reason, and that commit re-keys once for both. This file lives in ledger-runs/, which the tree key
excludes, so recording the decision does not itself move the key.

## What the check must then assert

tests/copy-real.mjs (suite 163) asserts the letter's shape. When the sentence lands, it gains an assertion that the
letter contains "The working is at https://aeiouvcode.github.io/micro-tools/move-out-settlement.html if you want to check
any line." - the exact sentence, so a reworded or truncated copy fails rather than passing on a substring.

## Known gap, recorded rather than left unexamined (18 December)

The tree key excludes ledger-runs/, which is right - evidence is not app, and a key that moved every time a note changed
would be a key nobody could use. But the exclusion has a consequence worth writing down: THE EVIDENCE IS NOT COVERED BY
THE KEY IT CERTIFIES. The ledger can be edited, the verdict it records can be rewritten, and the gate at af78efff will
still pass, because the gate hashes the app and not the account of the app.

The fix is cheap and is not applied yet, deliberately: hash the ledger directory once and print that hash beside the tree
key in every verdict line - two hashes, one for the artifact and one for the account of it, so a reader can see whether
either moved. It lands with the next verdict line the key next moves; until then this is a written gap rather than an
unexamined exclusion.

## Applied, 18 December

The sentence is in settlementMessage() and tests/copy-real.mjs asserts it exactly. The letter went from 725 to 841
characters and copy-real passes with the assertion in place, so the check now fails if the sentence is dropped, reworded
or truncated. The ledger hash landed in the same change: the verdict line now prints app tree, gate hash, ledger hash and
frame tree, so the account of the artifact is covered by a number of its own beside the artifact's.
