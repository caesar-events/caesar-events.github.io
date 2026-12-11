-- Security review, 11.12.2026: the app writes orders, profiles and events only through its server functions
-- (service key, which RLS does not limit). These four policies let anyone with the public key write those
-- tables directly, skipping every server check. Nothing in the live site or the branches uses them
-- (the only direct call is the public read of products, which stays).
drop policy if exists "anyone logs events" on public.events;     -- anon could insert unlimited rows
drop policy if exists "own orders insert" on public.orders;      -- a signed-in user could insert an order with no checks
drop policy if exists "own profile insert" on public.profiles;
drop policy if exists "own profile update" on public.profiles;   -- a signed-in user could set verified = true

-- To undo (restores exactly what was there):
-- create policy "anyone logs events" on public.events for insert to anon, authenticated with check ((user_id is null) or (user_id = (select auth.uid())));
-- create policy "own orders insert" on public.orders for insert to authenticated with check (user_id = (select auth.uid()));
-- create policy "own profile insert" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
-- create policy "own profile update" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
