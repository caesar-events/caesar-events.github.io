#!/bin/sh
# Step 0 of launch day, read-only: what the launch needs, by name, present or missing. See tools/launch/preflight.mjs.
#   sh tools/launch/preflight.sh --list    names only, no request
cd "$(dirname "$0")/../.." || exit 1
exec node tools/launch/preflight.mjs "$@"
