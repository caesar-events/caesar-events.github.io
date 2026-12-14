-- Deletion log: one row each time a customer is deleted ("delete this customer" in the back office, or the nightly
-- keeping period, admin/expire.ts). Only the account id, when, and which of the two. No email, phone or name.
-- Why: a backup made before a deletion still holds that customer. After a restore, tools/restore.mjs deletes again
-- every account in this log (the backup's own copy, and the rows exported from the live project with
-- tools/deletion-log.mjs), so a restore can't bring a deleted customer back (supabase/BACKUP.md, "After a restore").
-- The admin function writes the row before it deletes anything and stops if it can't, so this table must exist before
-- the admin function with the log is deployed: run this first (go-live runbook). Until then "delete customer" answers 500.
-- NOT RUN YET. It is a change to the live database, so it runs only with Noam's yes.
-- Safe to run twice. Undo: drop table if exists public.deletion_log;
-- Keep rows at least as long as the oldest backup (30 days). An id never comes back, so replaying an old row is harmless.
create table if not exists public.deletion_log (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  at timestamptz not null default now(),
  why text not null check (why in ('forget', 'expire'))
);
create index if not exists deletion_log_at on public.deletion_log (at);
alter table public.deletion_log enable row level security;
revoke all on table public.deletion_log from anon, authenticated;
