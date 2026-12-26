#!/bin/sh
# Launch day, guided: see tools/launch/README.md. Always try it first with --dry-run.
cd "$(dirname "$0")/../.." || exit 1
exec node tools/launch/launch.mjs "$@"
