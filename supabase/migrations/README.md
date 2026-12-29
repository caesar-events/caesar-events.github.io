# supabase/migrations/

On a fresh project, run `supabase/schema/base.sql` first: these files change the base tables it makes.

Database changes, one file per change, named by date. They are run by hand in the Supabase SQL editor, never automatically. Each file says what it does and has its undo line.

Whether each has run on the shared database: `docs/handover.md`, section 2. A new table or function must revoke the rights Supabase gives the public roles by default (`tests/rls-probe-tables.test.js`).
