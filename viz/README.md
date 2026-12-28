# The event picture (visualization) · handover

**בקצרה:** הלקוח מצלם את המקום, בוחר ציוד, ומקבל תמונה של האירוע שלו במקום הזה, עם הציוד של קיסר. התמונה נבנית בשרת (פונקציית `visualize`) בעזרת מודל התמונות של Google. כל תמונה עולה כ-15 סנט, ולכל לקוח יש 15 תמונות ביום. אם משהו נכשל, יש תמיד תרשים הושבה חינמי, ואפשר לשלוח את המפרט גם בלי תמונה. המפרט לנציג נבנה תמיד מהבחירות של הלקוח, אף פעם לא מהתמונה.

Written by the visualization team on 13.12.2026 against integration `92ef202`, for a developer who picks this up cold. Secret names only, never values. The whole system is in `docs/handover.md`. The data the teams pass to each other is in `docs/contract.md`. The launch steps are in the go-live runbook (kept with the project files, not in the repo).

## At a glance

```
phone (index.html)                       server (supabase/functions)                    slot kind
sign-up done → startClear()      ──────▶ visualize {clear}  → empties the place          clear
result screen → realistic()      ──────▶ visualize {base}   → the event picture          styled
                                          └ count check sees too few → one more try       styled-fix
colour/model/extra changed       ──────▶ visualize {prev}   → edits the picture on screen update
dropped connection, reload       ──────▶ visualize {fetch}  → the stored picture         (free)
"מבט מסביב" button → pano()      ──────▶ pano               → 360° of the stored picture  360
```

- **Every slot** is claimed as a row in `visualizations` before Google is called, then settled. One customer gets **15 slots in any 24 hours** (rolling, not from midnight). The whole site gets **500**. A usual order uses 2 to 3 slots, about $0.45. Details in §4 and §5.
- **When it fails**, the customer always has a way on: the free seating diagram, "try again", or "continue without a picture". The spec never waits for the picture (§6).
- **The model** is one word in each of two files. §9 has the steps to switch it and how the current one was chosen.

## 1. What it does

The customer's venue photo and their equipment list go in. One picture comes out: the same place, seen from the same camera, set up for the event with Caesar's own catalog pieces. It's for showing the idea, not a plan to scale. Optionally, a 360° view of that picture follows (beta). The seating diagram (`viz/seatplan.js`) is a separate, free sketch drawn on the phone. It's always there, including when a picture fails or the day's pictures are used up.

## 2. Where the code is

| Part | File | What it holds |
|---|---|---|
| Request builder | `viz/viz.js` | Which pieces are pictured, from the engine's `pictured` lines. Dining tables with the guests who really sit there, chairs per table. At most 12 product photos, ranked big pieces first, and 690 characters of order text. Pure, no DOM. |
| Room check | `viz/room.js` | Is the list big for the photographed room? Floor the furniture takes (`engine/floor-sizes.json` plus room to sit and walk) against the photo check's floor; above 0.9 of it the customer reads a quiet line, the rep gets both rough numbers and the request asks for tables and chairs first. Loaded late, only once a floor is measured. Section 10 has ten hard rooms (`tools/viz-hard-rooms.js`). |
| Seating diagram | `viz/seatplan.js` | SVG sketch of tables, buffets, bars and lounge. No AI, no quota. It also goes to the rep as a PNG. |
| 3D tables | `viz/model-viewer.min.js`, `viz/models/` (`m-*.glb`, `m-*.usdz`) | Product preview, not part of the picture. Vendored Google model-viewer 4.4.0 (BSD-3), byte for byte the npm package's `dist/model-viewer.min.js` (sha256 `18b2e711…5ed5`, checked by `tests/deps-pinned.test.mjs`); it holds three.js r183 and Lit 3. It loads nothing from outside unless a model uses Draco or KTX2 compression, which none of ours do (the same test checks). |
| Phone side | `index.html`, the functions below | Everything that talks to the server and shows the result. |
| Server | `supabase/functions/visualize/` | `index.ts` (all of it), `words.ts` (product names in plain picture words, style words), `floor.ts` (the photo check, on unless `FLOOR_CHECK=off`), `ticket.ts` (sign-up ticket check), `picture.ts` (is this really a JPEG/PNG/WebP), `health.ts` (`?health=1`). |
| 360° | `supabase/functions/pano/` | `index.ts`, `ticket.ts`, `health.ts`. |
| Tests | `tests/viz-*.test.js`, `tests/viz-*.test.mts`, `tests/viz.test.js`, `tests/seatplan*.test.js`, `tests/reception-sketch.test.js`, `tests/seat-served.test.js`, `tests/pano-states.test.js`, `tests/ticket-viz.test.mts`, `tests/admin-viz.test.mts`, the result part of `tests/screens.test.js` | Run with `sh tools/test.sh`. Server tests use `tools/fake-supabase.mts`. |

Phone-side functions in `index.html`, in the order a run uses them:
- `placeOf()` / `placeNow()`: crop black bars, pick the nearest of 9 aspect ratios, and make the JPEG the server gets. A small copy goes out for speed.
- `startClear()`: right after sign-up, while the customer answers the chat, the place is **emptied** (step 1 below). The result is waited for at most 16 s when the picture is asked for.
- `vizBody()` / `vizBodyEngine()`: build the request from `viz/viz.js`, with product photos as data or as `caesarevents.com` addresses.
- `realistic(again)`: asks for the picture. It runs on its own when the result screen opens. `again` = another take of the same choices.
- `pullViz(id)` / `recover(id,key,tries)`: fetch a stored picture by its name. Used after a dropped connection, a locked phone or a reload, because the server goes on and stores the picture anyway.
- `shot('toggle')`: draws the result frame: waiting box, picture, compare with the photo, save or share, another take, 360°, and the notices.
- `vizFails()`: counts failures in a row that another try could fix. After 2, "continue without a picture" is offered beside "try again".
- `roomNeed()`: the m² the list takes when it is big for the measured floor, else 0 (loads `viz/room.js`); it drives the line under the picture, the room note on tables and chairs, `app_notes.room` and the request's `full`.
- `pano()` / `panoOk()`: the 360° view, only for a picture the live server stored.

## 3. How one picture is made (server)

Two steps, because one step kept leaving the venue's own furniture in the picture.

1. **Empty the place** `{ticket, clear: true, job, place, aspect}`. Loose furniture and people are taken out, and everything built stays. The result is stored as `<uid>/<job>.jpg`. Slot kind `clear`.
2. **Set up the event** `{ticket, job, base: <id of the emptied photo>, place, refs, items, style, note, aspect, reception?, dining?, preview?}`. The chosen pieces are placed on the emptied photo. If that photo is missing, the original is used and the model is told to clear it too. Slot kind `styled`.
   - **Change instead of new picture** `{prev: <id on screen>}`: after a change of colour, model or extra, the picture on screen is edited in place, keeping the camera and every unchanged piece. Slot kind `update`.
   - **Count check** (new pictures only, off with `SEAT_CHECK=off` on live, `SEAT_CHECK_NEXT=off` on the test copy): a fast vision model counts the dining tables and chairs. Only when it clearly sees too few is the picture made once more with a correction note, and the second one is kept only if it shows more. Slot kind `styled-fix`. It never removes furniture and never blocks a picture.
   - **Large events** (the largest quantity in the order is 40 or more) are shot from a moderately raised view. Otherwise the camera doesn't move.
3. **Fetch** `{ticket, fetch: <job>, size?: "preview"}`: returns the stored picture, or 404 while it isn't there yet. With `preview`, a copy of at most 1024 px at JPEG quality 80 is made once and kept as `<job>.p.jpg`. That's about a sixth of the download.

**The prompt** is built in `index.ts` (`BUILT`, `LOOSE`, `RAISED`, the numbered rules and the FORBIDDEN list). The order of priority when things compete: 1) the place stays as photographed, 2) only catalog furniture, each a faithful copy of its own catalog photo, 3) the quantities. Style words change only flowers, textiles and lighting. Keep these rules when editing; most of them come from a picture that went wrong.

**Models:** `gemini-3-pro-image` at 1K (the `GEMINI_IMAGE_MODEL` and `GEMINI_IMAGE_SIZE` secrets override). The model is named once in each function, as `IMAGE_MODEL` at the top of `visualize/index.ts` and `pano/index.ts`; `tests/viz-cost-guards.test.mts` keeps the two equal, so a model switch is that one word in each file plus a deploy. It is tried in the photo's own aspect ratio, then with fewer settings, then with the fallback `gemini-3.1-flash-image`. A refused request (400/404) moves on to the next try. Any other provider error stops. The count check uses `gemini-2.5-flash`. With no `GEMINI_API_KEY`, or `VISUALIZE_PROVIDER` set to anything but `gemini`, the provider is `mock`, which makes no picture, and the phone treats it as pictures off.

**Who may ask:** only a signed-up, verified customer: a sign-up ticket checked in `ticket.ts` (an HMAC signed with the service-role key, 90 days; the format is in the project file `ticket.md`), plus `profiles.verified = true`. Anything else gets 401 and the phone sends the customer back to sign up.

**Stored where:** the private `viz` bucket, in the customer's own folder: `<uid>/<job>.jpg`, its small copy `<uid>/<job>.p.jpg`, its 360° `<uid>/<job>-pano.jpg`. Each picture is stored as the engine sent it first, then (after the reply) stored again smaller under the same name: at most 1600 px at JPEG quality 82, a 360° view at most 4096 px at quality 85, kept only when it saves a sixth (`smaller.ts`, the same file in `visualize/` and `pano/`). The emptied photo stays as it came, since every event picture is made from it. If that step fails, the original stays. The rep's mail links to the picture, and that link works for 30 days. The back office's sweep (`supabase/functions/admin/sweep.ts`) keeps a picture that belongs to a sent spec for 12 months, and a picture that belongs to no spec for 30 days.

**Photo check (Noam 25.12; on in the test copy, on live from the launch step "photo-check"):** `floor.ts`. Before a photo is emptied, a fast vision model reads it once: is it a place at all, do people near the camera hide it, is there floor, and how big could the whole place be. The phone's own reading (`askPlan` in `index.html`, the same question in `viz/photo-ask.js`) runs only inside Claude, never on the site.

| `why` | When | What the customer reads |
|---|---|---|
| `small` | the place, at the largest it could reasonably be, has less than 0.7 m² for each guest (`M2_GUEST`, the same on both sides). Comes before the others | "המקום נראה קטן ל־60 אורחים", and to photograph the whole area |
| `people` | people near the camera hide much of the place (a selfie, a portrait, a group) | "בתמונה רואים בעיקר אנשים, ולא את המקום" |
| `place` | no place in the photo (an object, a document, a screen) | "לא רואים בתמונה מקום לאירוע" |
| `floor` | no floor or ground to stand anything on | `NOFLOOR_T` |

- **Server:** the reply is `{cleared: false, usable: false, why, size}`, nothing is emptied, and the slot comes back (the same give-back as a Google outage, at most 5 a day). A good photo is emptied, and `floor` (numbers only, with `size`) goes back.
- **Phone:** `S.read` keeps the reading, `photoStop()` gives the reason and works out `small` again each time from the guest count, and `stopSay()` has the words, all in one place. `stopPic(why)` stops the picture and shows the words on the result screen; a refusal that comes back from the server after drawing uses `stopPic('small', 1)`, so there is one text for both. Where it shows: the guests screen (`stopBox`), the photo screen after the questions (`analyze`), and the result screen. The main button is another photo. A customer who goes on gets the list with no picture, and the rep reads why (`app_notes.photo`).
- **Any doubt passes:** no answer, a timeout (12 s), an odd answer, a person at the edge, a size the model can't tell. The photo is then emptied as before.
- **Switch:** both copies run it unless their own secret says `off`: `FLOOR_CHECK` for live, `FLOOR_CHECK_NEXT` for the test copy (Noam's yes for live, 26.12; before that live needed `FLOOR_CHECK=on`). A copy deployed before 25.12 has no check at all.
- **Model:** `FLOOR_MODELS`, tried in order when Google refuses a name (`gemini-2.5-flash` was retired on 1.12.2026). A fraction of a cent for each photo.
- **Tests:** `tests/viz-floor.test.mts`, `tests/floor-phone.test.js`, and the floor block in `tests/visualize-handler.test.mts`. All readings there are made up.

## 4. Limits

| Limit | Value | Where |
|---|---|---|
| Pictures per customer per day, live | **15** in any 24 hours, counted back from now, not from midnight (Noam, 11.12.2026). Every slot counts: clear, styled, fix, update, 360°. A usual run uses 2 to 3. | `PER_PERSON_PER_DAY` in `visualize/index.ts` and `pano/index.ts` |
| Pictures per customer per day, test copies | 30. Taken from the address (`-next`), not a secret. | `TEST_PER_PERSON_PER_DAY` |
| Pictures per day, whole site | 500 in any 24 hours. The test copies count apart from live (rows named `next:…`). | `ALL_PER_DAY` |
| Request size | 14 MB body, 6 MB photo, 900 KB per product photo, 12 product photos | `MAX_BODY`, `MAX_PIC`, `MAX_REF`, `MAX_REFS` |
| Product photos fetched by the server | only from `caesarevents.com`, at most 4 MB each | `PHOTO_HOSTS`, `MAX_FETCHED` |
| Same thing twice | A job id that already has a stored picture is answered from storage (`stored: true`), never made again. A 360° still being made (its pending row is named `gemini:pano:pending:<picture>`) answers a second ask with **202** `{pending:true}`; the phone then asks with `wait:true`, which only picks it up (409 if that run failed, so nothing new is paid for by itself). | `IN_FLIGHT_MS` (180 s) in `pano/index.ts` All engine tries of one 360 end within 165 s, inside the 180 s window. Known rare gap: two asks in the very same moment can both pay; a unique index on pending 360 rows closes it (`supabase/migrations/20261213_pano_pending_unique.sql`, launch step pano-index, Noam's yes). With the index, a second claim gets Postgres 23505: a pending row younger than 180 s answers 202, an older one (a crash) is renamed `gemini:pano:stale`, still counted toward the day, and the claim is tried once more. |

The slot is claimed in the `visualizations` table **before** the model is called, and settled afterwards with its time and `ok`, so two quick requests can't both pass the limit. When Google answers 5xx on every try that reached it and nothing in that slot was billed, the customer gets the slot back: the row stays as `returned:user:<id>` (`next:returned:…` on the test copy), so it still counts toward the 500 a day and the cost report, but not toward the customer's 15. At most 5 slots come back to one customer in 24 hours; after that a 5xx counts as usual, so a long outage cannot let one customer drain the 500 (`tests/viz-slot-back.test.mts`). `tests/smoke-paths.test.mjs` checks that the smoke check expects the same limits as the code.

## 5. Cost

Google's paid prices as read on 11.12.2026; details in the project file `viz-cost.md`.
- One picture slot: about **$0.15** (clear $0.137, styled $0.154, fix $0.157, update $0.155, 360° at 2K $0.135). The count check is about $0.003.
- A usual order (clear + styled, sometimes a fix or a change): about **$0.45**.
- At most for one customer in a day (15 slots): about $2.30. Whole site at the 500 cap: about $77 a day.
- A refused request isn't billed. A reply without a picture can bill its input, about 2 cents.
- Don't use 4K ($0.24). Keep `GEMINI_IMAGE_SIZE` at 1K or 2K.

## 6. When it fails

Every failure leaves the customer a way forward, and nothing is lost.

| What happens | Server answer | What the customer sees |
|---|---|---|
| Day's pictures used up | 429 | "נגמרו ההדמיות להיום" in calm gold, with "להמשיך למפרט". No retry. |
| The photo can't be used (people, faces, signs; the model blocked it) | 422 | "אי אפשר להכין הדמיה מהתמונה הזו", with "תמונה אחרת" and "להמשיך בלי הדמיה". |
| Not signed up, or the ticket ran out | 401 | Back to sign-up, then on. |
| Model or storage error, or the mock provider | 502 / 503 / mock | "ההדמיה לא נוצרה הפעם" with "לנסות שוב". After 2 in a row, "להמשיך בלי הדמיה" too. |
| The phone dropped the request (app switched, screen locked) or it took over 170 s | none | The server goes on and stores the picture. The phone looks for it by name (`recover`, about 90 s), and on a reload too. |
| No connection | none | "אין חיבור לאינטרנט כרגע". |
| Slow picture | none | The waiting box changes its line after 45 s (90 s on a slow network). The seating diagram is there meanwhile. |

The spec, the rep mail and the order never wait for the picture.

## 7. Demo mode

On a link that isn't live (no `?live=1` and not `*.github.io`), nothing is sent. Today the result screen shows cut-out furniture over the photo. PR #387 (once merged) can show a real picture made earlier for the sample place, marked "הדמיה לדוגמה", after the real waiting box. It's switched on by putting the file in `assets/` and its path in `DEMO_VIZ`.

## 8. Test copies, redeploy and roll back

Live and test share one Supabase project (`kizbawgcjjyhyvwvudgg`) and one database. The test copies are separate functions named `visualize-next` and `pano-next`. The site uses them with `?live=1&api=api-next&vizfn=visualize-next&chatfn=advise-next`.

**Redeploy a test copy** (needs no one's yes; live is untouched):
1. Take the files from the integration commit you mean. `node tools/deploy-files.mjs visualize` prints the list (today `index.ts health.ts picture.ts ticket.ts words.ts`), and `node tools/deploy-files.mjs pano` prints `index.ts health.ts ticket.ts`. A deploy that leaves one out fails to start.
2. Deploy each with entrypoint `index.ts` and verify_jwt **off** (the function checks its own ticket), as `visualize-next` / `pano-next`. The Supabase CLI or the dashboard both work.
3. Read the deployed copy back and compare every file byte for byte with the commit.
4. Check `GET …/visualize-next?health=1` (`ok: true`) and a plain GET (`provider: "gemini"`, limit 30). `node tools/monitor.mjs next` or `sh tools/smoke.sh next --only visualize,pano` do the same.

**Roll back a test copy:** deploy the same function again from the previous integration commit, the same way.

**Live** (`visualize`, `pano`) is changed only on Noam's yes, as step 3 of the go-live runbook. The live copies that are running now are saved with the project files (`live-limit-15/visualize/index.ts`, `live-limit-15/pano/index.ts`, with their sha256 in the runbook). Rolling back live means deploying those files as `visualize` and `pano`. Pictures made in between stay in the customers' folders.

**Secrets** the functions read (names only): `GEMINI_API_KEY`, `GEMINI_IMAGE_MODEL`, `GEMINI_IMAGE_SIZE`, `SEAT_CHECK`, `FLOOR_CHECK` (live: on unless `off`), `VISUALIZE_PROVIDER`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (also the key that signs tickets). Live and test share them, except the two switches: visualize-next reads only `SEAT_CHECK_NEXT` and `FLOOR_CHECK_NEXT`, and live only the plain names.

## 9. Switching the picture model

**Today (27.12):** `gemini-nano-banana-3`, with `gemini-3-pro-image` as the second model when it is refused; named once as `IMAGE_MODEL` near the top of `supabase/functions/visualize/index.ts` and of `supabase/functions/pano/index.ts`. `tests/viz-cost-guards.test.mts` fails if the two differ. The second model (`SECOND_MODEL`, Pro), the fast one after it (`gemini-3.1-flash-image`) and the count check (`gemini-2.5-flash`) are separate and stay as they are.

**The secret wins over the code.** visualize's plain GET answer says `model_setting_overrides: true` when it is set (never its value). If the `GEMINI_IMAGE_MODEL` secret is set, both functions use it and ignore `IMAGE_MODEL`. Live and the test copies share secrets, so setting it switches all four functions at once, with no test step in between. So first check whether it is set, read-only: Supabase dashboard > Edge Functions > Secrets (it shows names, not values), or `supabase secrets list`.

**To switch (secret not set):**
1. Change `IMAGE_MODEL` in both files, and the price line in §5 and in the project file `viz-cost.md`.
2. Run `sh tools/test.sh`. Open a PR and get it reviewed (code reviews `supabase/`).
3. Redeploy `visualize-next` and `pano-next` from that commit (§8) and make a few pictures through the test link: the sample place, a 120-guest event, a change of colour, and a 360°.
4. Live (`visualize`, `pano`) only on Noam's yes. Rolling back means putting the old word back and deploying again.

**If the secret is set:** either remove it (then the code's word is used), or change it on Noam's yes, knowing that live switches the same moment.

**How the model was chosen:** the side-by-side comparison of 13.12 (project file `model-compare-13-12.md`) runs the same requests on both models. They are judged blind on five checks with `tools/preview/model-compare.html`: counts right, looks like Caesar's catalog, venue kept, no made-up text, no extra items. The deciding rule was written down before the run. Do the same before any later switch: a new model that looks better on one picture can still lose the venue or invent text on another.

## What the page sends

The event picture: the engine gets the empty venue photo, a product photo of every chosen piece and the list
of pieces with quantities, and photographs the place set up for the event. (Our own paste-up no longer goes along:
the picture server never read it, and on a phone network it was the largest part of the upload.)

The venue photo as the engine gets it: black bars cut, at most 1600 px, and the nearest shape the engine supports.
crossOrigin on every picture the page reads back: a test host may send the files from another address (raw.githack.com sends them from raw.githubusercontent.com),
and without it the browser refuses to read the picture. On the real site the files are on the same address and nothing changes.

viz 26.12: the sample venue never goes through the emptying step (that needs a photo of the customer's own), so its own long tables under the
pergola stayed in the picture and took the place of ordered ones. Its picture is set up on an emptied copy made once (SAMPLE_EMPTY); while
that file is missing, or fails to load, the photo itself is sent as before. The screen always shows the photo itself.

## 10. Ten hard rooms (round 4, 26.12)

These are the request texts that `plan()` builds for ten hard rooms. The floor is the photo check's reading, the furniture is what viz/room.js counts with room to sit and walk, and "flagged" means the customer reads the small-room line and the rep gets both numbers (furniture above 0.9 of the floor). No picture was made, so "what could go wrong" is a reading of the rules, not a seen result. To rebuild the texts, run `node tools/viz-hard-rooms.js`.

| Room | Floor / guests | Furniture | Flagged | What the request says | What could go wrong |
|---|---|---|---|---|---|
| Small living room, standing birthday with bars and a sofa corner (Noam's) | 35 m² / 30 | 55 m² | yes | 3 oval tables, 21 chairs, the 9 others at the lounge and bar tables; true sizes, floor about 35 m² | Squeezing everything in at a smaller size, as in his 15:17 picture. The seat check catches too few chairs only; too many waits for #852. Release 4 (#876) asks for tables and chairs first. |
| Narrow balcony, family dinner | 12 m² / 10 | 12 m² | yes | 1 long table with 10 chairs, 4 per side and 1 at each end | A wider balcony than the photo has, or a new railing or screen. The rule against a bigger floor is live; the rule against new fences is in #852. The list also adds a reception stand and bins for 10 people at home (engine's sweep). |
| Sloped garden, outdoor wedding | 220 m² / 80 | 99 m² | no | 10 round tables, 8 chairs each; count all 16 fans and 16 bins | Nothing in the request mentions the slope, so tables may stand tilted or float. The ground rule forbids building a terrace under them. This is a gap: one sentence ("on a slope, keep every table on the flattest part") would need a paid check. |
| Dark hall, evening wedding | 300 m² / 150 | 188 m² | no | 19 round tables, 150 chairs | The photo check reads the brightness, but the request doesn't use it, and the rule keeps the light as it is. Furniture in a dim hall can come out dark and hard to see, or the model may brighten the room against the rule. |
| Pool deck, outdoor birthday | 80 m² / 40 | 47 m² | no | 4 round tables, 30 chairs, the 10 others at bar and lounge pieces | Pools must stay as they are, but no rule says "never place furniture in or over the water". This is a gap: one sentence in the server's place rules, through visualize-next and a paid check. |
| Roof terrace, standing company event | 60 m² / 40 | 68 m² | yes | 4 round tables, 28 chairs, bars and lounge; tables and chairs first (release 4) | An invented fence or wall at the edge (a bamboo fence once appeared on the sample venue). The fix is in #852, not live. |
| Office with built-in desks | 25 m² / 12 | 24 m² | yes | 2 long tables, 12 chairs, 3 per side | Built-in pieces stay by rule. Free-standing desks should be cleared, but a desk that looks fixed may stay and crowd the tables. The rep sees the flag. |
| Beach with no edges | none / 100 | 127 m² | no measure | 13 round tables, 100 chairs; count all 20 fans and 20 bins | There's no floor number, so there's no room check and no small-room words. The ground rule keeps the sand with no deck. Low risk. |
| Long narrow hall, family dinner in rows | 60 m² / 50 | 53 m² | no | 4 long tables with a walkway, 35 chairs, the 15 others at lounge and bar pieces | Close to the line. Separate tables across a narrow hall leave little room to pass, and a long table would suit better, but that's the customer's layout choice. |
| Big empty hall, wedding | 600 m² / 400 | 487 m² | no | 50 round tables, 400 chairs, 20 bars, 80 fans, 80 bins | 400 chairs can't be counted in one picture, so the seat check's count is rough here. The picture shows the feel, not each table. |

Fixed from this table: with the first rule (furniture above half the floor), ordinary halls were flagged, because the count already holds the room around each piece. Examples: 150 guests in 300 m² and 400 guests in 600 m². The rule is now 0.9 of the floor (FULL in viz/room.js). Still open: the slope and pool sentences (server, paid check), and the light (a product question).

## 11. The prompt, read as the model reads it (round 4, 26.12)

`tests/viz-requests.test.mts` builds the full picture prompt for ten kinds of event through the real server code, with the picture engine faked and nothing paid. The ten are: small and large, indoors and outdoors, summer and winter, standing, one long table, mixed seating, a measured small room, and a list with pieces from Caesar's site. It checks that:
- there is no "יווני" or "Greek";
- the table, chair and piece counts are the list's;
- every piece keeps its own description, cut only at a word;
- the cloth colour is in English;
- a standing event gets no dining counts, and a seated one is never told it has none;
- a long table isn't asked for rows.

`VIZ_PRINT=<folder>` writes every prompt to a file to read.

Fixed from this reading: a list over 200 pieces reached the model as 200 (a 250-guest wedding read "200 chairs"); the cloth colour arrived in Hebrew ("a לבן tablecloth"); a table's own description could end mid-word; and the layout line asked for "tidy rows" when the order joins the tables into one long table.

These need one real picture each before anyone can say more:
- The order's own counts arrive about 10,000 to 12,000 characters into a prompt of 17,000 to 20,000, after the rules and the product photos. Moving "The full order" up next to Rule 4 might help the counts. That's a guess, worth one paid try.
- Whether the model follows "all tables and chairs first, then what fits" in a small room (#876), and the slope and water rules (#884).
- Fixed too: the six styles the page offers (and the words a customer uses for them) now reach the model in English, and any "יווני"/"Greek" reads as "all white" (visualize/words.ts styleEn). A style of the customer's own still goes as written.
