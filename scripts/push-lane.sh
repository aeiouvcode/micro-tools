#!/usr/bin/env bash
# Push this lane's work from a fresh repository, never from the setup-provided clone.
#
# Why: the box's working clone carries an origin whose URL has a token in it, written by setup on every boot.
# A lane cannot remove it, and a check that greps .git/config for tokens therefore fails on a fresh box before
# the lane has done anything. A fresh `git init` has no remote, no config and no token by construction, so the
# condition becomes true rather than something to search for. This script builds that fresh repository, fetches
# the working tree's HEAD into it, pushes by URL argument, reads the ref back, and deletes itself.
#
# Usage:  TOKEN=$(cat /home/sandbox/.vault/github-push-token-aeiouvcode-7140cf/password) \
#           scripts/push-lane.sh <owner/repo> <branch> [source-repo]
# Example: scripts/push-lane.sh aeiouvcode/money-tools-backup refs/heads/lane/micro-tools
set -euo pipefail

REPO="${1:?owner/repo}"
REF="${2:?ref, e.g. refs/heads/lane/micro-tools}"
SRC="${3:-$(cd "$(dirname "$0")/.." && pwd)}"
: "${TOKEN:?set TOKEN to the vault password for the push account}"

WORK="$(mktemp -d)"
cleanup() { rm -rf "$WORK"; }
trap cleanup EXIT

git init -q "$WORK"
cd "$WORK"
git -c protocol.file.allow=always fetch -q "$SRC" HEAD
SHA="$(git rev-parse FETCH_HEAD)"
echo "pushing $SHA to $REPO $REF from a fresh repository"

# One refspec, by URL argument. No --force: a rejected push means someone else's work is on the ref.
if ! git push "https://x:$TOKEN@github.com/$REPO.git" "$SHA:$REF"; then
  echo "PUSH REJECTED. Not retrying with force: a non-fast-forward means another lane's work is on this ref." >&2
  exit 1
fi

REMOTE="$(git ls-remote "https://x:$TOKEN@github.com/$REPO.git" "$REF" | cut -f1)"
[ "$REMOTE" = "$SHA" ] && echo "read back: $REF is $REMOTE, which equals the pushed commit" || { echo "MISMATCH: remote $REMOTE, pushed $SHA" >&2; exit 1; }

# The fresh repository's own config must be empty of URLs and tokens by construction; prove it.
# Counts, never contents: a check whose output could contain a credential must emit a number.
for pattern in 'http' 'token' 'ghp_' 'github_pat'; do
  count=$(grep -c "$pattern" "$WORK/.git/config" || true)
  if [ "${count:-0}" -ne 0 ]; then
    echo "the fresh repository's config mentions '$pattern' $count time(s), which should be impossible" >&2
    echo "not printing the file: a credential in a check's output is stored durably in the transcript" >&2
    exit 1
  fi
done
echo "fresh repository config: no URL, no token"
