# supabase/functions/visualize/

Edge Function `visualize`: the furnished picture of the venue (Google Gemini). `words.ts` turns product names into picture words, `picture.ts` checks uploads are real pictures, `ticket.ts` checks the customer's ticket, `smaller.ts` stores each picture again smaller after the reply has gone (the free storage plan), and `floor.ts` is the photo check (live: off unless `FLOOR_CHECK` is on; viz/README.md). Pictures go to the private `viz` bucket.

Deploy: by folder name (`visualize`; test copy `visualize-next`). `node tools/deploy-files.mjs visualize` lists the files the deploy needs. Every function but brief answers `GET ?health=1` (`health.ts`). Secrets it reads: `docs/handover.md`, section 3.

Limits: 15 per customer per day on live, 30 on the -next copy, 500 site-wide. Details, redeploy and rollback: `viz/README.md`.
