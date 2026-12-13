# .github/workflows/

| Workflow | When | What |
|---|---|---|
| `tests.yml` | every push and PR | all tests, type check, end-to-end flow, catalog health |
| `speed.yml` | every PR and push to integration | Lighthouse and axe-core on a slow phone |
| `abuse-probe.yml` | by hand, or a PR that touches the probes | refusals on the test copies and the database permission probe |
| `launch-check.yml` | push to branch `launch-check` | read-only checks for each launch step (`.github/launch-check.txt` names it) |
| `monitor.yml` | every 15 minutes from `main` | health of every function (`docs/monitoring.md`) |

Every workflow has a read-only `permissions` block, and none holds a write key.
