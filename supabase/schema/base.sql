-- The app's base database, as it stood on the live project on 29.12.2026, read from its catalog (read-only).
-- Before this file the base tables existed only in the live project: a fresh project (a restore drill, a new copy) could
-- not be built from this repository. Order for a fresh project, in the Supabase SQL editor:
--   1. this file   2. supabase/migrations/*.sql in date order   3. supabase/sql/2026-12-11-catalog.sql
-- (supabase/schema/README.md). Safe to run twice. Never run it against live: it changes nothing there, but it is not needed.
-- No data and no secrets here. The tables that migrations make (spec_deliveries, order_followups, deletion_log,
-- spec_resends) and their indexes and rights are left to the migrations.

-- tables
create table if not exists public.products (
  id text not null,
  kind text not null,
  name text not null,
  short_name text,
  description text,
  price_ils integer not null,
  width_m numeric,
  depth_m numeric,
  height_m numeric,
  seats integer,
  image_url text,
  sprite_key text,
  model_glb_url text,
  model_usdz_url text,
  colors jsonb default '[]'::jsonb not null,
  style_tags text[] default '{}'::text[] not null,
  source_url text,
  active boolean default true not null,
  sort integer default 100 not null,
  updated_at timestamp with time zone default now() not null,
  constraint products_pkey primary key (id),
  constraint products_kind_check check (kind = any (array['chair'::text, 'table'::text, 'extra'::text, 'addon'::text])),
  constraint products_price_ils_check check (price_ils >= 0)
);
create table if not exists public.profiles (
  id uuid not null,
  email text,
  phone text,
  created_at timestamp with time zone default now() not null,
  verified boolean default false not null,
  constraint profiles_pkey primary key (id),
  constraint profiles_id_fkey foreign key (id) references auth.users(id) on delete cascade
);
create table if not exists public.admins (
  user_id uuid not null,
  constraint admins_pkey primary key (user_id),
  constraint admins_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade
);
create table if not exists public.orders (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  created_at timestamp with time zone default now() not null,
  guests integer not null,
  area text,
  address text,
  event_date date,
  style text,
  lines jsonb not null,
  subtotal_ils integer not null, -- always 0 since release 10 (no prices anywhere, the owner's rule of 22.12)
  vat_ils integer not null,
  total_ils integer not null,
  pay_method text,
  status text default 'new'::text not null,
  visualization_url text,
  crm_ref text,
  note text,
  constraint orders_pkey primary key (id),
  constraint orders_user_id_fkey foreign key (user_id) references auth.users(id),
  constraint orders_guests_check check (guests >= 1 and guests <= 1000),
  constraint orders_status_check check (status = any (array['new'::text, 'confirmed'::text, 'paid'::text, 'cancelled'::text]))
);
create table if not exists public.email_codes (
  email text not null,
  code_hash text not null,
  phone text,
  sent_at timestamp with time zone default now() not null,
  tries integer default 0 not null,
  constraint email_codes_pkey primary key (email)
);
create table if not exists public.events (
  id bigint generated always as identity not null,
  at timestamp with time zone default now() not null,
  session text not null,
  user_id uuid,
  name text not null,
  props jsonb default '{}'::jsonb not null,
  source text,
  constraint events_pkey primary key (id),
  constraint events_name_check check (char_length(name) <= 40)
);
create table if not exists public.visualizations (
  id bigint generated always as identity not null,
  at timestamp with time zone default now() not null,
  who text not null,
  provider text not null,
  ms integer,
  ok boolean default false not null,
  constraint visualizations_pkey primary key (id)
);
create table if not exists public.brief (
  key_hash text not null,
  label text,
  answers jsonb default '{}'::jsonb not null,
  files jsonb default '[]'::jsonb not null,
  done boolean default false not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint brief_pkey primary key (key_hash)
);
create table if not exists public.brief_log (
  id bigint generated always as identity not null,
  key_hash text not null,
  answers jsonb not null,
  done boolean,
  at timestamp with time zone default now() not null,
  constraint brief_log_pkey primary key (id)
);

-- indexes
create index if not exists events_at_idx on public.events using btree (at);
create index if not exists events_name_idx on public.events using btree (name);
create index if not exists orders_user_idx on public.orders using btree (user_id);
create index if not exists visualizations_at_idx on public.visualizations using btree (at);
create index if not exists brief_log_key_at on public.brief_log using btree (key_hash, at desc);

-- functions (every one runs as its owner with an empty search_path)
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path to ''
as $function$ select exists (select 1 from public.admins a where a.user_id = (select auth.uid())) $function$;

create or replace function public.brief_keep() returns trigger language plpgsql security definer set search_path to ''
as $function$
begin
  if tg_op = 'UPDATE' and new.answers is not distinct from old.answers and new.done is not distinct from old.done then return new; end if;
  insert into public.brief_log(key_hash, answers, done) values (new.key_hash, new.answers, new.done);
  return new;
end $function$;

create or replace function public.brief_patch(h text, p jsonb, d boolean default null::boolean) returns boolean language plpgsql security definer set search_path to ''
as $function$
begin
  update public.brief set answers = answers || p, done = coalesce(d, done), updated_at = now() where key_hash = h;
  return found;
end $function$;

create or replace function public.admin_stats(days integer default 30) returns json language sql stable security definer set search_path to ''
as $function$
  with w as (select now() - make_interval(days => greatest(1, least(days, 365))) as since)
  select json_build_object(
    'days', greatest(1, least(days, 365)),
    'sessions', (select count(distinct session) from public.events, w where at > w.since and name like 'screen\_%'),
    'funnel', (select coalesce(json_object_agg(name, n), '{}'::json) from (select name, count(distinct session) n from public.events, w where at > w.since and name like 'screen\_%' group by name) f),
    'joins', (select count(*) from public.events, w where at > w.since and name = 'join'),
    'orders', (select count(*) from public.orders, w where created_at > w.since),
    'revenue', (select coalesce(sum(total_ils), 0) from public.orders, w where created_at > w.since),
    'realistic', (select count(*) from public.visualizations, w where at > w.since and ok),
    'by_day', (select coalesce(json_agg(json_build_object('d', d, 'n', n, 't', t) order by d), '[]'::json) from (select created_at::date d, count(*) n, sum(total_ils) t from public.orders, w where created_at > w.since group by 1) x),
    'top', (select coalesce(json_agg(json_build_object('id', id, 'n', n) order by n desc), '[]'::json) from (select l->>'id' id, count(*) n from public.orders o cross join lateral jsonb_array_elements(o.lines) l, w where o.created_at > w.since group by 1 order by 2 desc limit 8) t)
  );
$function$;

create or replace function public.admin_costs(days integer default 30, image_ils numeric default 0.41, chat_ils numeric default 0.03) returns json language sql stable security definer set search_path to ''
as $function$
  with w as (select now() - make_interval(days => greatest(1, least(days, 365))) as since),
  v as (select at, who from public.visualizations, w where ok and at > w.since),
  c as (select at, user_id from public.events, w where name = 'advise' and at > w.since),
  d as (select coalesce(a.d, b.d) d, coalesce(a.n, 0) images, coalesce(b.n, 0) chats
        from (select at::date d, count(*) n from v group by 1) a full join (select at::date d, count(*) n from c group by 1) b on a.d = b.d),
  u as (select coalesce(a.who, b.who) who, coalesce(a.n, 0) images, coalesce(b.n, 0) chats
        from (select who, count(*) n from v group by 1) a
        full join (select 'user:' || user_id::text who, count(*) n from c where user_id is not null group by 1) b on a.who = b.who)
  select json_build_object(
    'days', greatest(1, least(days, 365)), 'image_ils', image_ils, 'chat_ils', chat_ils,
    'images', (select count(*) from v), 'chats', (select count(*) from c),
    'total_ils', round((select count(*) from v) * image_ils + (select count(*) from c) * chat_ils, 2),
    'customers', (select count(*) from u where who like 'user:%'),
    'specs', (select count(*) from public.orders, w where created_at > w.since),
    'by_day', (select coalesce(json_agg(json_build_object('d', d, 'images', images, 'chats', chats, 'ils', round(images * image_ils + chats * chat_ils, 2)) order by d desc), '[]'::json) from d),
    'by_customer', (select coalesce(json_agg(x order by (x->>'ils')::numeric desc), '[]'::json) from (
        select json_build_object('who', coalesce(p.email, case when u.who like 'user:%' then 'לקוח רשום' else 'לא רשום (לפני חובת הרשמה)' end), 'images', u.images, 'chats', u.chats, 'ils', round(u.images * image_ils + u.chats * chat_ils, 2)) x
        from u left join public.profiles p on u.who = 'user:' || p.id::text order by u.images desc limit 30) t)
  );
$function$;

drop trigger if exists brief_keep on public.brief;
create trigger brief_keep after insert or update on public.brief for each row execute function public.brief_keep();

-- rights, as on live: the back-office functions only for the server, the brief and the logs never for the browser
revoke all on function public.admin_costs(integer, numeric, numeric), public.admin_stats(integer), public.brief_keep(), public.brief_patch(text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
revoke all on table public.brief, public.brief_log, public.email_codes, public.visualizations from anon, authenticated;
revoke all on table public.events from anon, authenticated;
grant select on table public.events to authenticated;
revoke all on table public.admins, public.profiles from anon, authenticated;
grant select on table public.admins, public.profiles to anon, authenticated;
revoke all on table public.orders from anon, authenticated;
grant select on table public.orders to anon;
grant select, update on table public.orders to authenticated;
revoke all on table public.products from anon, authenticated;
grant insert, update, delete on table public.products to authenticated; -- reading products, without the price, is migration 20261224
-- (live also shows the MAINTAIN right for anon and authenticated on admins, orders, profiles and products; it does nothing here and is left out)

-- row level security: every table is on, and only these policies open anything
alter table public.products enable row level security;
alter table public.profiles enable row level security;
alter table public.admins enable row level security;
alter table public.orders enable row level security;
alter table public.email_codes enable row level security;
alter table public.events enable row level security;
alter table public.visualizations enable row level security;
alter table public.brief enable row level security;
alter table public.brief_log enable row level security;
drop policy if exists "anyone reads active products" on public.products;
create policy "anyone reads active products" on public.products for select to anon, authenticated using (active or (select public.is_admin()));
drop policy if exists "admins add products" on public.products;
create policy "admins add products" on public.products for insert to authenticated with check ((select public.is_admin()));
drop policy if exists "admins change products" on public.products;
create policy "admins change products" on public.products for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "admins remove products" on public.products;
create policy "admins remove products" on public.products for delete to authenticated using ((select public.is_admin()));
drop policy if exists "admins see admins" on public.admins;
create policy "admins see admins" on public.admins for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "admins read events" on public.events;
create policy "admins read events" on public.events for select to authenticated using ((select public.is_admin()));
drop policy if exists "own orders read" on public.orders;
create policy "own orders read" on public.orders for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "admins update orders" on public.orders;
create policy "admins update orders" on public.orders for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles for select to authenticated using (id = (select auth.uid()) or (select public.is_admin()));

-- storage: pictures and the CEO's files are private, product pictures are public. Storage has no extra policies on live;
-- the functions reach the private buckets with the service key. The size limits are migration 20261220.
insert into storage.buckets (id, name, public, file_size_limit) values ('brief', 'brief', false, 10485760) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('products', 'products', true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('viz', 'viz', false) on conflict (id) do nothing;
