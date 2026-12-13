# supabase/functions/advise/

Edge Function `advise`: the chat's model answers and the end-of-chat advice (Google Gemini). `limit.ts` holds the daily caps, `guard.ts` stops prices, discounts and availability promises in the model's answer before the customer sees it, `picture.ts` checks uploads are real pictures (the same file as in `visualize/`), and `ticket.ts` checks the customer's ticket.

Deploy: by folder name (`advise`; test copy `advise-next`). `node tools/deploy-files.mjs advise` lists the files the deploy needs. Every function but brief answers `GET ?health=1` (`health.ts`). Secrets it reads: `docs/handover.md`, section 3.
