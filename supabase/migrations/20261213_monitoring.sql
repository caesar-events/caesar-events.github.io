-- Launch-day monitoring (docs/monitoring.md): one index, so the back office's health_report and the usage caps can
-- read "this event name since this time" without scanning all of events.
-- NOT RUN YET. It is a change to the live database, so it runs only with Noam's yes (go-live runbook, monitoring step).
-- No new table: the screens' errors are rows of the existing events table (name client_error, or client_error_next
-- from the test copies), written through the api's usage-event action with its caps.
-- Safe to run twice. "concurrently" builds it without locking the table; run it on its own, not inside a transaction.
-- Undo: drop index concurrently if exists public.events_name_at_idx;
create index concurrently if not exists events_name_at_idx on public.events (name, at desc);
