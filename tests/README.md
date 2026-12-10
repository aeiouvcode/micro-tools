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
