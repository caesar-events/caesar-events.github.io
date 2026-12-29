# supabase/schema/

`base.sql` is the app's base database (tables, functions, rights, row level security, buckets), read from the live
project's catalog on 29.12.2026. It holds no data and no secrets.

A fresh project, for a restore drill or a new copy, in the Supabase SQL editor:
1. `supabase/schema/base.sql`
2. every file in `supabase/migrations/` in date order (the retention file's part 2 needs pg_cron; leave it out for a drill)
3. `supabase/sql/2026-12-11-catalog.sql`

Then `tools/restore.mjs --into` can write a backup into it (`supabase/BACKUP.md`). When a migration adds or changes a
table, the file stays as it is: base plus the migrations is the whole database.
