-- Rep follow-up on each spec: who is handling it, where the call stands, when to call back, a short note.
-- NOT RUN YET. It goes on the live database only with Noam's yes (noam-decisions.md, item 6).
-- Until it runs, the admin function sees the table missing and the back office shows specs without these controls.
-- A table of its own, not columns on orders: customers can read their own orders rows, and these notes are staff-only.
-- Safe to run twice. To undo: drop table if exists public.order_followups;
create table if not exists public.order_followups (
  order_id uuid primary key references public.orders(id) on delete cascade,
  handler text check (handler is null or char_length(handler) between 1 and 40),
  follow_up text check (follow_up is null or follow_up in ('in_talk', 'no_answer')),
  callback_on date,
  rep_note text check (rep_note is null or char_length(rep_note) <= 300),
  updated_at timestamptz not null default now()
);
create index if not exists order_followups_callback_idx on public.order_followups (callback_on) where callback_on is not null;
alter table public.order_followups enable row level security;
-- no policies and no grants: nobody but the service key (the admin function) can read or write it
revoke all on public.order_followups from anon, authenticated;
comment on table public.order_followups is 'Rep follow-up per spec (handler, call state, callback date, note); written by the admin function only.';
