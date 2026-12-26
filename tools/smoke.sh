#!/bin/sh
# Post-deploy check, read-only (no POST, no email). Run it after every deploy step:
#   sh tools/smoke.sh next                    test copies + test site
#   sh tools/smoke.sh live --only api         one live function
#   sh tools/smoke.sh live                    everything live
# Details and options: tools/smoke.mjs. Exit code 0 = all fine, 1 = something failed (roll that step back).
cd "$(dirname "$0")/.." || exit 1
exec node tools/smoke.mjs "$@"
