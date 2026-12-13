# supabase/functions/pano/

Edge Function `pano`: the 360° picture made from a saved visualization (Google Gemini). `ticket.ts` checks the customer's ticket.

Deploy: by folder name (`pano`; test copy `pano-next`). `node tools/deploy-files.mjs pano` lists the files the deploy needs. Every function but brief answers `GET ?health=1` (`health.ts`). Secrets it reads: `docs/handover.md`, section 3.
