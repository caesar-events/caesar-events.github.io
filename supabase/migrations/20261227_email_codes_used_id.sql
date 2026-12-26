-- (26.12, code team) A right sign-up code is kept for the rest of its 10 minutes, marked with a hash of the page's verify id,
-- so the same code screen can get its ticket again after the network lost the first answer. Anyone else still finds it spent.
-- Run BEFORE the api deploy that reads used_id (the api selects the column). Undo: alter table public.email_codes drop column used_id;
-- The 1-day retention (20261213_retention.sql) still deletes these rows.
alter table public.email_codes add column if not exists used_id text;
