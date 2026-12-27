# Edge functions

Each folder is one Supabase Edge Function, deployed by its folder name. Test copies are deployed from the same folder under the name with `-next` (for example `api` → `api-next`); the live name is deployed only on Noam's yes.

| Folder | Live name | Test name | What it does |
|---|---|---|---|
| api | api | api-next | sign-up, email codes, orders, the spec sent to the rep |
| advise | advise | advise-next | the chat's model answers and the end-of-chat advice |
| visualize | visualize | visualize-next | the furnished picture of the venue |
| pano | pano | pano-next | the wide picture |
| place-check | place-check | place-check-next | is a picture still the customer's place? called only by visualize, with the service key; stores and logs no pictures |
| admin | admin | - | back office for admin.html (needs ADMIN_CODE) |
| brief | brief | - | the CEO questionnaire behind brief.html |

`admin` and `brief` were copied on 11.12.2026 from the deployed versions (admin v5, brief v4) so the code is in git; they were not changed or redeployed.

Every function except brief answers `GET ?health=1` (health.ts, the same file in each folder; docs/monitoring.md).

## Files copied on purpose

A deploy carries only its own folder, so a helper two functions share lives in each of them as an identical copy. Change one, then copy it to the others in the same commit; `tests/shared-copies.test.mjs` fails while they differ.

| File | Same in |
|---|---|
| `cors.ts` | admin, advise, api, brief, pano, visualize |
| `health.ts` | admin, advise, api, pano, place-check, visualize |
| `picture.ts` | admin, advise, pano, place-check, visualize |
| `smaller.ts` | pano, visualize |
| `ticket.ts` | pano, visualize (api's and advise's are their own: api issues tickets, advise only reads them) |

`api/engine/` is a copy of the repo's `engine/`, written by `tools/sync-engine.sh` and checked by its own tests; never edit it by hand.
