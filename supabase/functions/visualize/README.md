# supabase/functions/visualize/

Edge Function `visualize`: the furnished picture of the venue (Google Gemini). `words.ts` turns product names into picture words, `picture.ts` checks uploads are real pictures, and `ticket.ts` checks the customer's ticket. Pictures go to the private `viz` bucket.

Deploy: by folder name (`visualize`; test copy `visualize-next`). `node tools/deploy-files.mjs visualize` lists the files the deploy needs. Every function but brief answers `GET ?health=1` (`health.ts`). Secrets it reads: `docs/handover.md`, section 3.
