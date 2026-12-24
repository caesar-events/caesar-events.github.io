-- No prices for the public (Noam, 22.12: "גם ללקוח וגם לא לצוות קיסר בשלב הזה אין מחירים באתר נקודה").
-- The screens and the back office already show no price, but the public key can still ask the products list for its
-- price column, which holds the old site's prices. After this change the public roles read every column but price_ils;
-- the price stays stored, and the functions (service role) still read it.
-- RUN ONLY AFTER the new site is live (runbook step 13): the old site reads price_ils with the public key and would show
-- no prices from then on. It is a change to the live database, so it runs only with Noam's yes. Safe to run twice.
-- Undo: grant select on public.products to anon, authenticated;
revoke select on public.products from anon, authenticated;
grant select (id, kind, name, short_name, description, width_m, depth_m, height_m, seats, image_url, sprite_key,
  model_glb_url, model_usdz_url, colors, style_tags, source_url, active, sort, updated_at)
  on public.products to anon, authenticated;
-- Check (both false): select has_column_privilege('anon', 'public.products', 'price_ils', 'select'),
--   has_column_privilege('authenticated', 'public.products', 'price_ils', 'select');
-- Check (true): select has_column_privilege('anon', 'public.products', 'sort', 'select');
