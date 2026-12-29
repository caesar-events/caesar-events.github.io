-- Retention: delete data the app no longer needs, every night (privacy pass item 2, privacy.md).
-- NOT RUN YET. It deletes data on the live database, so it runs only with Noam's yes (go-live runbook).
-- Part 1 is a function; part 2 turns on pg_cron and schedules it. Run part 1 alone first if you want to try it:
--   select public.retention_sweep();   -- returns how many rows each step removed
-- Safe to run twice. To undo the schedule: select cron.unschedule('retention-sweep');
-- To undo the function: drop function if exists public.retention_sweep();
--
-- Periods (suggested in privacy.md; Caesar may change them):
--   email_codes      1 day      a sign-up code is useless after 10 minutes
--   spec_deliveries  90 days    the delivery log is only for checking that a spec reached the rep
--   visualizations   13 months  picture-making stats (no personal data, kept for cost history)
--   events           13 months  usage events; the "order" event of a spec that still exists is kept,
--                               because the back office shows the chat's answers from it; so is a lead's
--                               log (lead_change) while its spec exists, and the catalog's change log
-- Not here, on purpose:
--   orders/profiles  Caesar decides how long to keep a customer's specs (suggested 24 months after the event).
--                    Until then a customer who asks is removed with the back office's "delete customer" action.
--   pictures         Files in storage must be removed through the storage API, not with SQL
--                    (deleting storage.objects rows leaves the files behind). Separate step, see privacy.md.
--   brief_log        the CEO's questionnaire answers; Caesar's own data, not customers'.

-- ---- part 1: the sweep
create or replace function public.retention_sweep()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  n_codes int; n_deliveries int; n_viz int; n_events int;
begin
  delete from public.email_codes where sent_at < now() - interval '1 day';
  get diagnostics n_codes = row_count;

  delete from public.spec_deliveries where at < now() - interval '90 days';
  get diagnostics n_deliveries = row_count;

  delete from public.visualizations where at < now() - interval '13 months';
  get diagnostics n_viz = row_count;

  delete from public.events e
   where e.at < now() - interval '13 months'
     and not (
       e.name in ('order', 'order_next')
       and e.props ? 'order_id'
       and exists (select 1 from public.orders o where o.id::text = e.props->>'order_id')
     )
     -- (29.12) a lead's log stays as long as its spec does (the spec's delete takes it, admin "delete customer"), and the
     -- catalog's change log and the stuck-lead limits stay: they are Caesar's own records, with no customer in them
     and not (
       e.name = 'lead_change'
       and exists (select 1 from public.orders o where o.id::text = e.props->>'order')
     )
     and e.name not in ('catalog_change', 'lead_limits');
  get diagnostics n_events = row_count;

  -- a line in the events table, counts only, so the back office can see the job ran
  insert into public.events (session, name, source, props)
  values ('-', 'retention', 'cron', jsonb_build_object('codes', n_codes, 'deliveries', n_deliveries, 'visualizations', n_viz, 'events', n_events));

  return jsonb_build_object('codes', n_codes, 'deliveries', n_deliveries, 'visualizations', n_viz, 'events', n_events);
end;
$$;

-- only the database owner and the scheduler run it; the app's public keys can't
revoke all on function public.retention_sweep() from public, anon, authenticated;
comment on function public.retention_sweep() is 'Nightly retention (privacy.md item 2): old sign-up codes, delivery log, picture stats and usage events.';

-- ---- part 2: run it every night at 01:30 UTC (cron runs in UTC): 03:30 Israel time in winter, 04:30 in summer
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
select cron.unschedule(jobid) from cron.job where jobname = 'retention-sweep';
select cron.schedule('retention-sweep', '30 1 * * *', $cron$select public.retention_sweep()$cron$);
