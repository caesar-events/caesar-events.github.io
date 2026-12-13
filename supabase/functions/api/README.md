# supabase/functions/api/

Edge Function `api`: sign-up (email codes, `verify.ts`), signed tickets (`ticket.ts`), usage events, and orders: `lines.ts` rebuilds each order with the server's copy of the engine (`engine/`, kept in step by `tools/sync-engine.sh`), `once.ts` makes one order per key, and `deliver.ts` + `mail.ts` send it to the rep, the customer and the CRM and log each delivery.

Deploy: by folder name (`api`; test copy `api-next`). `node tools/deploy-files.mjs api` lists the files the deploy needs. Every function but brief answers `GET ?health=1` (`health.ts`). Secrets it reads: `docs/handover.md`, section 3.
