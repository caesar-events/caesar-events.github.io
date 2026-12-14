-- One 360 at a time per picture (viz/README.md, "Same thing twice"): while a 360 is being made, pano keeps a row named
-- gemini:pano:pending:<picture>. Two asks in the very same moment could each look before the other's row was saved,
-- and both pay. With this index the second insert is refused by the database, so only one is paid for.
-- NOT RUN YET. It is a change to the live database, so it runs only with Noam's yes (launch script step pano-index).
-- Run it only once the live pano handles a refused insert (Postgres code 23505): a row that a crash left pending
-- must not block that picture's 360 for good. Live had 0 pending rows and no duplicates on 13.12, so it builds cleanly.
-- Safe to run twice. "concurrently" builds it without locking the table; run it on its own, not inside a transaction.
-- Undo: drop index concurrently if exists public.visualizations_pano_pending_uq;
create unique index concurrently if not exists visualizations_pano_pending_uq on public.visualizations (who, provider) where provider like 'gemini:pano:pending:%';
