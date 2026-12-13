# supabase/functions/advise/

Edge Function `advise`: the chat's model answers and the end-of-chat advice (Google Gemini). `limit.ts` holds the daily caps, `guard.ts` stops prices, discounts and availability promises in the model's answer before the customer sees it, `picture.ts` checks uploads are real pictures (the same file as in `visualize/`), and `ticket.ts` checks the customer's ticket.

`guard.ts` also marks a customer turn that tries to give the model orders, so the model reads it as a quote. `limit.ts` caps each customer at 30 pictures or advice requests and 200 chat turns a day, and the whole app at 1,500 a day. `advise-next` counts under its own names (`chat_turn_next`, ...), so tests never use up the live total.

Deploy: by folder name (`advise`; test copy `advise-next`). `node tools/deploy-files.mjs advise` lists the files the deploy needs. Every function but brief answers `GET ?health=1` (`health.ts`). Secrets it reads: `docs/handover.md`, section 3.
