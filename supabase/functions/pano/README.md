# supabase/functions/pano/

Edge Function `pano`: the 360° picture made from a saved visualization (Google Gemini). `ticket.ts` checks the customer's ticket, `picture.ts` checks the model sent back a real image (the same file as visualize's), and `smaller.ts` stores each picture again smaller (the same file as visualize's).

Deploy: by folder name (`pano`; test copy `pano-next`). `node tools/deploy-files.mjs pano` lists the files the deploy needs. Every function but brief answers `GET ?health=1` (`health.ts`). Secrets it reads: `docs/handover.md`, section 3.

Limits: 15 per customer per day on live, 30 on the -next copy, 500 site-wide. Details, redeploy and rollback: `viz/README.md`.
