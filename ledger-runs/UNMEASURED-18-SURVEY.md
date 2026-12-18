# The 18 UNMEASURED scripts, surveyed before any of them is classified

Generated 18 December from tests/retired.json's `unmeasured` section (17 + rates-check.mjs). A classification made
from filenames is a guess: the question for each script is not what it is called but whether anything RUNS it, and a
mention in a comment is not a run. The mechanical column below is the evidence; the decision column is deliberately
empty, because every decision needs the script run first (note 27: UNMEASURED is a third state, and folding an entry
into pass is the only outcome that would make the count a lie).

`kind` is measured, not judged: **imported** means some file does import/require it, **mentioned** means only a string
occurrence, **unreferenced** means nothing in tests/ names it at all. A mention is the weakest evidence there is -
`by=` lists who mentions it, which is a lead for the run, not a verdict.

| script | kind | named by | bytes | its own first comment | decision |
| --- | --- | --- | --- | --- | --- |
| copy-real.mjs | mentioned | copy-path.mjs, lq-letter.mjs | 4608 | Real end-to-end copy test: a trusted click, a granted clipboard, a rea | |
| dm-oracle.py | mentioned | dm-crosscheck.mjs | 2412 | - | |
| eb-hash.mjs | mentioned | eb-crosscheck.mjs | 988 | Prints the sha256 of 200 sampled bill statements. Run under three TZ v | |
| eb-oracle.py | mentioned | eb-crosscheck.mjs, eb-hash.mjs | 7182 | - | |
| ff-oracle.py | mentioned | ff-crosscheck.mjs | 7298 | - | |
| hh-hash.mjs | mentioned | hh-crosscheck.mjs | 1031 | Prints the sha256 of 200 sampled statements. Run under three TZ values | |
| hh-oracle.py | mentioned | hh-crosscheck.mjs, hh-hash.mjs | 7161 | - | |
| hh-page.mjs | mentioned | hh-crosscheck.mjs | 11006 | The household split on the rendered page: the cases that must produce  | |
| lq-oracle.py | mentioned | lq-crosscheck.mjs | 4424 | - | |
| rd-oracle.py | mentioned | rd-crosscheck.mjs | 3240 | - | |
| review-2026-12-16.mjs | unreferenced | - | 4994 | A phone and desktop design review that leaves evidence in the reposito | |
| reflow.mjs | unreferenced | - | 8055 | Reflow check: when a text size goes up, what actually moved? | |
| build-cg.mjs | unreferenced | - | 5965 | Regenerate capital-gains-check.html from tests/template-cg.html and th | |
| build-at.mjs | unreferenced | - | 6093 | Regenerate advance-tax-planner.html from tests/template-at.html and th | |
| build-gates.mjs | imported | build-at.mjs, build-cg.mjs, build-hl.mjs | 1815 | The two gates every money page passes before it is written, on the par | |
| build-rb.mjs | unreferenced | - | 6077 | Regenerate rebate-156-check.html from tests/template-rb.html and the e | |
| build-hl.mjs | unreferenced | - | 6120 | Regenerate home-loan-caps-check.html from tests/template-hl.html and t | |
| rates-check.mjs | mentioned | rates.mjs | 8673 | Re-read every source the rate registry cites and say what has moved. | |

## What the survey already settles without running anything

- **build-gates.mjs** is imported by three builders, so it is a gate every builder passes rather than a script a
  suite runs: a decided helper, and now confirmed by import rather than by mention.
- **Six oracles** (dm, eb, ff, hh, lq, rd) and the two hash printers (eb-hash, hh-hash) are named only by their
  crosscheck suites. Whether that name is a spawn or a comment is the next measurement, and it decides whether they
  are run by a suite through a subprocess (measured) or unmeasured with an oracle sitting on disk (not).
- **Five builders** (build-at, build-cg, build-rb, build-hl, build-gates) are checked through G2's 32 builders
  with --check, which is where the builder decisions belong; **three diagnostics** (review-2026-12-16, reflow,
  copy-real) are unreferenced or mentioned only, and a diagnostic needs a written reason for staying manual.
- **rates-check.mjs** is mentioned by rates.mjs, and its own note says it exits 2 with an unverified rate source.
  Exit 2 is neither a pass nor a fail: it is the third state, and this is the one entry here whose reason is already
  written down.

The next step is mechanical: for each mentioned row, read the mentioning file and record whether it SPAWNS the
script or only names it. That converts the table into imported / spawned / referenced-only, and only the
referenced-only rows need a judgement.

## The spawn-versus-mention read, done

Every "mentioned" row was opened at the line that names it, and the line is classified as CODE (it appears in an
expression that runs the script) or COMMENT. The result splits the 18 into three groups that a filename pass would have
merged:

**SPAWNED - measured through a subprocess, so the entry is stale rather than unmeasured.** dm-oracle, eb-oracle,
ff-oracle, hh-oracle, lq-oracle, rd-oracle (each `execFileSync`/`spawnSync('python3', [...])` inside its own crosscheck
suite), eb-hash and hh-hash (`execFileSync('node', [new URL('eb-hash.mjs', ...)])`, run under three TZ values). Eight of
the eighteen are therefore already run by a suite that the ledger counts - the unmeasured list is describing an earlier
tree. They come off the list the run their suites pass, which is the rule the list itself states.

**NAMED IN A COMMENT ONLY.** hh-page.mjs is named at hh-crosscheck.mjs:2 - "The rendered page is checked in
tests/hh-page.mjs" - and nothing spawns it. Run by hand on 18 December it prints "all checks passed", so it is a live,
green check that no suite runs: the promotion case, not the red case. It goes on the promotion list beside lq-page,
rd-page and packet-check, and it is the reason this read had to happen before any judgement.

**DECIDED, NOT UNMEASURED.** build-gates.mjs is imported by three builders; the five builders are covered by G2's
32-builder `--check`; rates-check.mjs exits 2 with an unverified rate source, which is the third state and is already
written down.

**STILL NEED A JUDGEMENT.** copy-real.mjs (named in copy-path.mjs only in a comment and a log line; its own comment says
it is the trusted-click clipboard read-back), review-2026-12-16.mjs and reflow.mjs (unreferenced by anything).

One line of the read was worth the whole pass: a mention is not a run, and the difference between the eight that are
spawned and the one that is named in a comment is invisible to any check that greps for the filename.
