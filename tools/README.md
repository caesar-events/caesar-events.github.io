# tools/

Scripts for developers and CI. None of them holds a key beyond the public one; the backup scripts read a key from the environment.

| File | What it does |
|---|---|
| `test.sh` | runs every test in `tests/` |
| `tsc.sh`, `tsc/` | type check of the six functions (CI installs the pinned TypeScript) |
| `smoke.sh`, `smoke.mjs` | read-only check after a deploy (`next` or `live`) |
| `monitor.mjs` | health checks and the back office's problems report (`docs/monitoring.md`) |
| `abuse-probe.mjs` | requests the test copies must refuse before anything costs money |
| `rls-probe.mjs` | what the public key can and can't do in the database |
| `deploy-files.mjs` | the files a function's deploy needs |
| `sync-engine.sh` | copies `engine/` into the `api` function |
| `rules-from-brief.mjs` | turns the CEO's questionnaire answers into `engine/rules.json` |
| `catalog-health.mjs` | report of products with no price, picture, size or category (never fails the build) |
| `caesar-answers/` | loads Caesar's price answers: checks his filled file, writes a Hebrew diff, the products SQL with a rollback (for approval) and the light-set prices (see its README) |
| `backup.mjs`, `restore.mjs`, `backup-lib.mjs` | encrypted backup of the app's data, and its check and restore (`supabase/BACKUP.md`) |
| `engine-stamp.mjs`, `engine-drift.mjs`, `engine-readback.mjs` | the engine's version stamp, the check that the live api runs the same engine as `engine/`, and a read-back of a deployed api against the repo |
| `fake-supabase.mts` | the in-memory database the server tests use |
| `coverage.sh` | which server and engine lines the tests run |
| `e2e/` | the whole customer flow on 360, 390 and 414 px phones, the resume flow and the rep page's main actions, in a headless browser with fake server replies (CI job `e2e`) |
| `perf/` | speed and accessibility on a slow phone (`speed` workflow) |
| `preview/` | developer pages for screens, mails and the seat plan |
| `launch-prep.mjs` | the two one-line code changes the go-live runbook makes on the launch commit |
| `launch/` | launch day as one guided script: checks, then each live step after a typed yes, with its read-back and rollback (`--dry-run` touches nothing) |
| `sweep.js` | runs the engine across every event type, guest count, season and layout |
| `chat-*` | chat test cases and the harness that runs them |
