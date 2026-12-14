# caesar/ (in the repository)

Only `chat-test/`: the chat team's written test reports (what was tried, what failed, what was fixed), one Markdown file per round, dated in its name. No code reads these files and no page serves them on purpose.

Not to be confused with the project's shared folder of the same name (`/mnt/project-files/caesar/`, outside git), which holds the go-live runbook, the rollback copies and the other launch papers. `README.md` at the top says which of those a new developer asks Noam for.

The tests these reports describe are `tests/chat-*`, run with the harness in `tools/chat-harness.js` (`chat/README.md`).
