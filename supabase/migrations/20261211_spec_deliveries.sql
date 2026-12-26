-- Every attempt to hand a saved spec to Caesar: the rep's email, the customer's email, the CRM.
-- Written only by the api Edge Function (service key); the back office reads it through that function.
create table if not exists public.spec_deliveries (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  channel text not null check (channel in ('rep_mail', 'customer_mail', 'crm')),
  ok boolean not null default false,
  detail text,
  at timestamptz not null default now()
);
create index if not exists spec_deliveries_order_idx on public.spec_deliveries (order_id, at desc);
create index if not exists spec_deliveries_recent_idx on public.spec_deliveries (channel, at desc);
alter table public.spec_deliveries enable row level security;
-- Supabase gives anon and authenticated full rights on a new public table; only the service key (the functions) uses this one.
-- (Already true on the shared DB since the 12.12 hardening; here so a rebuilt DB gets the same.)
revoke all on public.spec_deliveries from anon, authenticated;
-- no policies: nobody but the service key can read or write it
comment on table public.spec_deliveries is 'Delivery log of customer specs (rep email, customer email, CRM); written by the api function only.';
