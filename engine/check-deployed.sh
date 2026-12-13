#!/bin/sh
# One command after a redeploy: does the deployed api run this checkout's engine? Read-only, no secrets.
#   sh engine/check-deployed.sh          api-next (the test copy)
#   sh engine/check-deployed.sh live     the live api (only after the go-live deploy; red until then)
# It compares the function's "engine" stamp (plain GET) with tools/engine-stamp.mjs on engine/. Exit 0 same, 1 different
# (redeploy from this commit), 2 the function can't be reached from here: then, where gh is signed in, it starts the
# read-only GitHub job .github/workflows/engine-drift.yml on integration, which asks from GitHub's side.
cd "$(dirname "$0")/.." || exit 1
node tools/engine-drift.mjs "${1:-next}"; rc=$?
if [ "$rc" = 2 ] && command -v gh >/dev/null 2>&1; then
  echo "asking GitHub to run the engine-drift job on integration instead..."
  gh api -X POST repos/caesar-events/caesar-events.github.io/actions/workflows/engine-drift.yml/dispatches -f ref=integration >/dev/null \
    && echo "started: its result is under Actions, engine-drift (green = same engine)"
fi
exit "$rc"
