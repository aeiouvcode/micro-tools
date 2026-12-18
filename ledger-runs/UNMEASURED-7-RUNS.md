# The 7 remaining unmeasured scripts, run once each (18 December)

Every one was executed rather than judged by its name. Exit codes and the last line of each:

| script | exit | last line | what it means |
| --- | --- | --- | --- |
| reflow.mjs | 2 | `usage: node tests/reflow.mjs <before-rev>` | a diagnostic that needs two revisions of the tree; it has nothing to compare on one checkout |
| build-at.mjs | 0 | wrote advance-tax-planner.html (19502 B) | a builder |
| build-cg.mjs | 0 | wrote capital-gains-check.html (19039 B) | a builder |
| build-rb.mjs | 0 | wrote rebate-156-check.html (19371 B) | a builder |
| build-hl.mjs | 0 | wrote home-loan-caps-check.html (19568 B) | a builder |
| build-gates.mjs | 0 | (no output) | a module of gates the builders import, not a script |
| rates-check.mjs | 2 | `wrote nothing; the registry was the only input` | re-reads each rate's source; exit 2 is the third state |

## What running them established, and one thing it caught about the pipeline

THE FOUR BUILDERS STRIP THE PAGE. Running any of them rewrites its page WITHOUT the nav footer and the suite-nav style,
because nav.mjs is what writes those and the documented order is build then nav (DERIVED-ARTEFACTS.md). Running one
standalone therefore leaves four pages 25 lines lighter and the tree key moved off the covered tree - which is exactly what
happened here, and running `node tests/nav.mjs` afterwards restored all four byte-identically (tree key back to 438eb97c).

That is not a defect in the builders, but it is a trap worth naming: A BUILDER RUN WITHOUT NAV LOOKS LIKE A SUCCESSFUL BUILD
AND LEAVES THE TREE IN A STATE NOBODY MEASURED. Anything that runs builders in future runs nav after them, or the ledger is
measuring a tree that is missing the footer it certified.

## Decisions this supports

- The five builders: covered by G2's 32-builder `--check`, and build-gates is imported by three of them. Decided, not
  unmeasured - but the reason belongs in retired.json with the build-then-nav rule beside it.
- reflow.mjs: a diagnostic that requires a before-rev. Decided, and it stays manual for that reason rather than for being
  untrusted.
- rates-check.mjs: exit 2 on an unreachable source. That is the third state, already written down; it is not a pass and not
  a fail.
