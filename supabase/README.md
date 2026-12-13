# supabase/

Everything that runs on the Supabase project.

- `functions/`: the six Edge Functions, one folder each (table in `functions/README.md`).
- `migrations/`: database changes by date, run by hand in the SQL editor. Each file has its undo. Which ones have run is in `docs/handover.md`, section 2.
- `sql/`: one-off SQL (the catalog load of 11.12.2026).
- `BACKUP.md`: how the app's data is backed up and restored.

Supabase grants the public roles full rights on every new table and function in `public`. So every migration that creates one also revokes them; `tests/rls-probe-tables.test.js` checks it.
