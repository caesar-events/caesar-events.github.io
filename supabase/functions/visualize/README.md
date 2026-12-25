# supabase/functions/visualize/

Edge Function `visualize`: the furnished picture of the venue (Google Gemini). `words.ts` turns product names into picture words, `picture.ts` checks uploads are real pictures, `ticket.ts` checks the customer's ticket, `smaller.ts` stores each picture again smaller after the reply has gone (the free storage plan), and `floor.ts` is the photo check (live: off unless `FLOOR_CHECK` is on; viz/README.md). Pictures go to the private `viz` bucket.

Deploy: by folder name (`visualize`; test copy `visualize-next`). `node tools/deploy-files.mjs visualize` lists the files the deploy needs. Every function but brief answers `GET ?health=1` (`health.ts`). Secrets it reads: `docs/handover.md`, section 3.

Limits: 15 per customer per day on live, 30 on the -next copy, 500 site-wide. Details, redeploy and rollback: `viz/README.md`.

The real place (viz 25.12): after a new dining picture, one fast check (`seats`, gemini-2.5-flash, about a tenth of a cent) counts the tables and chairs and compares the picture with the customer's photo by 4 fixed landmarks (`SAME_ASK`, `samePlace`: the place counts as kept only with at least 3 clear yes, no "no" and no "unsure"). The words "only what fits" are only in the second try after another place; a normal venue is asked for its full order. A picture of another, bigger place gets one more try that keeps the real place; if that try changes the place too, no picture is shown or stored, the customer's pictures are given back, and the answer is 422 `place` (the phone asks for another photo). A picture with clearly fewer tables or chairs than ordered comes with `few_seats`, and the phone says under it that the spec holds all the equipment. Off with SEAT_CHECK=off (live) or SEAT_CHECK_NEXT=off (test copy), as before.
