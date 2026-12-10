# Harnesses for the move-out settlement page

None of these ship to the reader. They sit in the repository so that anyone who opens
the artifact can see what it was checked against, rather than taking a claim on trust.

| File | Needs | What it proves |
| --- | --- | --- |
| `oracle.py` | python3 | A second implementation in exact `fractions.Fraction`, written from the definitions rather than ported from the page. Writes 20,000 cases and their expected values to `/tmp/oracle-cases.json`. |
| `crosscheck.mjs` | node | Compares that oracle against two copies of the engine: `settlement.mjs` and the copy embedded in the page. Also checks P1 (lines add to the net), P2 (drift), P3 (part month equals the proration engine in `rent-proration.html`), P5, P6, P11. |
| `fixtures.mjs` | node | Six settlements with the arithmetic written out beside each expected figure, so a reader can check the numbers by hand. |
| `page-paths.mjs` | node, Chrome | Drives the page's own DOM for every invalid path and both directions of the net, and reads back what a reader would see. |
| `copy-path.mjs` | node, Chrome | What the copy control hands over, character for character; the no-clipboard-API fallback; and that a refused clipboard is announced rather than silent. |
| `copy-real.mjs` | node, Chrome, `puppeteer-core` | A trusted click, a granted clipboard, and a read-back that must equal the rendered statement. |
| `layout.mjs` | node, Chrome, `puppeteer-core` | At 320, 393, 430, 431 and 900px: the card figure, the Net row amount, a line amount, the copy button and the statement box are all rendered (computed display, visibility and a non-zero box), and the page does not scroll sideways. Text assertions alone miss a cell that holds the right number and is `display:none`, which is how the Net row was lost at phone widths. |

Run, in this order:

    python3 tests/oracle.py && node tests/crosscheck.mjs
    node tests/fixtures.mjs
    node tests/page-paths.mjs
    node tests/copy-path.mjs
    node tests/layout.mjs
    node tests/copy-real.mjs      # needs puppeteer-core

`puppeteer-core` is needed for the last two because a real viewport and a trusted click
cannot be produced from Chrome's command line: headless Chrome clamps `--window-size`
to 500px, so a 320 or 393px layout has to be set through the DevTools protocol.

## The page is generated, and the generator refuses to emit a wrong one

    node tests/build.mjs

`tests/template.html` plus `settlement.mjs` produce `move-out-settlement.html`. Running
it on a clean checkout reproduces the served page byte for byte; if it does not, the
template and the page have drifted and that is a bug in its own right. The build fails
loudly rather than writing a page whose engine is missing named functions, whose script
tags do not line up, or whose font is missing.

## Nothing here depends on a directory outside the repository

Scratch files go to the operating system's temp directory, the oracle case file defaults
to the same place and takes a path as its first argument, and the two browser harnesses
serve and read the page relative to their own location. A harness that cannot find its
fixture says so and stops; none of them pass quietly when something is missing.

# Harnesses for the full-and-final settlement page

The same discipline, one page further on. The shared functions on this page are not a second
implementation: `tests/build-ff.mjs` lifts `dailyRate`, `partMonthCharge`, `noticeCharge`,
`roundFraction`, `formatMoney` and the rest out of `settlement.mjs` verbatim, and refuses to
write a page whose copy is not a byte-identical slice of that file.

| File | Needs | What it proves |
| --- | --- | --- |
| `ff-oracle.py` | python3 | An independent full-and-final oracle in exact `fractions.Fraction`, written from the definitions rather than ported from the page. Writes 20,000 cases and their expected values to `/tmp/ff-cases.json`. |
| `ff-crosscheck.mjs` | node | Compares that oracle against two copies of the engine: `full-and-final.mjs` and the copy embedded in the page. Also P1, P2, P3 with its mutated positive control, P5 with its three constructed guard cases, P6, P10, P11, P15. |
| `ff-page.mjs` | node, Chrome, `puppeteer-core` | Ten invalid paths, each with its own message and the statement cleared; the statement's contents; the clipboard read-back on a trusted click; accessible names, heading order and the contrast of every pair the page uses. |
| `ff-layout.mjs` | node, Chrome, `puppeteer-core` | At 320, 393, 430, 431 and 900px in both directions: the card figure, the Net row amount, a line amount, the copy button and the statement are rendered (computed display, visibility, non-zero box), the statement does not scroll sideways, and the rendered figures equal the engine's. |

Run, in this order:

    python3 tests/ff-oracle.py && node tests/ff-crosscheck.mjs
    node tests/ff-page.mjs
    node tests/ff-layout.mjs

    node tests/build-ff.mjs        # regenerates full-and-final-settlement.html

Two things about the controls, because they are the point of the file. The fork detector carries
a deliberately mutated copy of the notice function and requires the comparison to FAIL on it: a
check that cannot go red has proved nothing. The guard case is constructed rather than sampled,
because a 30-day basis with a last working day on the 31st of a 31-day month makes the guard bind,
and that is the one path on the page that silently changes an answer.

# Harnesses for the front door, and for the page nobody had checked

| File | Needs | What it proves |
| --- | --- | --- |
| `index-cards.mjs` | node, Chrome, `puppeteer-core` | Every card's RENDERED title, read from `textContent`, against a pinned table; no card renders a literal entity sequence; every href points at a file that exists; the hrefs are in alphabetical order; no page is missing from the front door without being named in the harness; no sideways scroll at 320, 393 and 900. Two cards once displayed the characters "&amp;" to every reader because their source carried a double escape, and a source-level assertion would have passed on it. One disclosure: the pinned table was read off the rendered page and reviewed against screenshots, so it locks the wording against accidental change but cannot catch a wrong wording that was already there. |
| `csv-reconciliation.mjs` | node, Chrome, `puppeteer-core` | `csv-money-reconciliation.html`, which had no harness before it went on the front door: five inputs with the arithmetic written out beside each expectation, an error path, the widths, and the download control's actual CSV read out of the blob, with every ID including the matches and the signed difference the page displays. |
