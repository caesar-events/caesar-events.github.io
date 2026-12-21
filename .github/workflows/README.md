# .github/workflows/

| Workflow | When | What |
|---|---|---|
| `tests.yml` | every push and PR | all tests, type check, end-to-end flow, catalog health, the server functions' outside code against `tools/deno-lock/deno.lock` |
| `speed.yml` | every PR and push to integration | Lighthouse and axe-core on a slow phone |
| `abuse-probe.yml` | by hand, or a PR that touches the probes | refusals on the test copies and the database permission probe |
| `launch-check.yml` | push to branch `launch-check` | read-only checks for each launch step (`.github/launch-check.txt` names it) |
| `monitor.yml` | every 15 minutes from `main` | health of every function (`docs/monitoring.md`) |
| `expire.yml` | nightly from `main`, only when the variable `CUSTOMER_EXPIRE` is `count` or `on` | customers past the keeping period: counts, or deletes up to 50 (`supabase/functions/admin/expire.ts`) |
| `engine-drift.yml` | engine files reaching `integration`, or by hand after a redeploy | one read-only GET to `api-next`: red when it runs another engine than `engine/` (`tools/engine-drift.mjs`); not a PR check |
| `backup.yml` | nightly from `main`, or by hand | encrypted backup of the app's data, kept 30 days (`supabase/BACKUP.md`); skips until its secrets are set |

Every workflow has a read-only `permissions` block. Only `backup.yml` is given a database key (the service-role key, a repository secret set at go-live), and it only reads with it; no workflow runs it on pull requests.
