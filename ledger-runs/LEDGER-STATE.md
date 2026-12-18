# Where a re-key resumes from

The rows a re-key accumulates live in the repository, not in /downloads. /downloads is per-agent and temporary: a resume
that depends on a file there is a hope, not a resume.

`ledger-runs/ledger-rows-<statekey>.json` is the runner state for that tree, committed as it is produced. To resume:

    P=$(git diff --name-only origin/main..HEAD | grep -E '^[^/]+\.html$' | paste -sd, -)
    node tests/gate-ledger.mjs --base origin/main --pages "$P" --runner-slices 4 --suites-only \
      --runner-state ledger-runs/ledger-rows-<statekey>.json

and when the rows are complete, capture frames and run the same command without --suites-only.

The file is inside ledger-runs/, which the tree key EXCLUDES, so committing it does not move the key it describes. That
is the same exclusion that lets a verdict be recorded without invalidating itself, used here for the state that produces
the verdict.

If the file is ever too large to commit, commit a manifest of finished suite names plus the command above and prove the
regeneration once - an untested regeneration is the same hope in a different shape.
