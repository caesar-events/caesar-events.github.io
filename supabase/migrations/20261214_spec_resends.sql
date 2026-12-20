-- "Send again" on the rep desk, safe across servers (#602 follow-up, 14.12). The api keeps one row here per spec while it
-- sends that spec again. Two presses that land on two different edge servers at the same moment both try to insert; the
-- primary key refuses the second (Postgres 23505), and that press answers "busy" instead of mailing a second copy.
-- The row is deleted when the send ends; a row older than 2 minutes (a server that stopped mid-send) is cleared by the next press.
-- Until this runs, the api falls back to the guard it already has (one server at a time, and "already" within 10 minutes).
-- NOT RUN YET. It is a change to the live database, so it runs only with Noam's yes. Safe to run twice.
-- Undo: drop table if exists public.spec_resends;
create table if not exists public.spec_resends (
  order_id uuid primary key,
  at timestamptz not null default now()
);
alter table public.spec_resends enable row level security;
revoke all on table public.spec_resends from anon, authenticated;
