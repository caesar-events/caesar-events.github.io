# supabase/functions/api/

Edge Function `api`: sign-up (email codes, `verify.ts`), signed tickets (`ticket.ts`), usage events, and orders: `lines.ts` rebuilds each order with the server's copy of the engine (`engine/`: engine.js, rules.json and catalog.json copied from the repo's `engine/`, plus `stamp.ts`, their fingerprint that GET answers; all four written by `tools/sync-engine.sh`, never edited by hand), `once.ts` makes one order per key, `chatbrief.ts` turns the chat into the rep's short Hebrew brief (fixed word lists, no model), `human.ts` checks the sign-up human check (off until `TURNSTILE_SECRET` is set), and `deliver.ts` + `mail.ts` send it to the rep, the customer and the CRM and log each delivery.

Deploy: by folder name (`api`; test copy `api-next`). `node tools/deploy-files.mjs api` lists the files the deploy needs. Every function but brief answers `GET ?health=1` (`health.ts`). Secrets it reads: `docs/handover.md`, section 3.

Test copy (`api-next`): it mails only `REP_EMAIL_NEXT` / `TEST_EMAILS_NEXT`, and saves test orders cancelled and marked `[בדיקה]`. Where those two secrets are not set, `TEST_FALLBACK` in `index.ts` gives the test address. It stays `""` in git and is filled in only in the copy being deployed, so it has to be filled again on every `api-next` deploy. Never set it in a deploy under the live name `api`.
