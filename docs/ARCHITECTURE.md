# Architecture · Caesar Studio

How the pieces fit, in one read. The full reference (every file, table, secret name and test) is `docs/handover.md`. This page is the map. It links to the details rather than repeating them.

## The system in one picture

```
 Phone or desktop browser                                   GitHub
 ┌──────────────────────────────────────────┐   ┌──────────────────────────────────────┐
 │ index.html  customer app (static, no      │   │ repo caesar-events.github.io         │
 │             build): chat/ engine/ viz/    │   │   main         = the live site        │
 │             spec/ ui/ assets/             │   │   integration  = the shared test      │
 │ admin.html  back office (admin code)      │   │                  branch (PRs go here) │
 │ brief.html  CEO questionnaire (closed)    │   │ Pages serves main; Actions runs CI    │
 └───────────────┬──────────────────────────┘   └──────────────────────────────────────┘
                 │ HTTPS + JSON, only to the Supabase project (the page's CSP allows nothing else)
 Supabase project (one database, shared by live, the test copies and the old site)
 ┌───────────────┴──────────────────────────────────────────────────────────────────────┐
 │ Edge Functions (Deno), one folder each in supabase/functions/                         │
 │   api        sign-up, email codes, tickets, usage events, orders, delivery to the rep │
 │   advise     chat answers and end-of-chat advice                ──► Google Gemini     │
 │   visualize  the furnished picture of the venue                 ──► Google Gemini     │
 │   pano       the 360° picture                                   ──► Google Gemini     │
 │   admin      back office actions for admin.html                                       │
 │   brief      the CEO questionnaire (live only, closed 11.12)                          │
 │ Postgres: RLS on every table; the functions use the server key                        │
 │ Storage: viz (private) · brief (private) · products (public pictures)                 │
 └───────────────┬──────────────────────────────────────────────────────────────────────┘
                 ├──► Resend (sign-up code mail, the spec to the rep and the customer)
                 └──► CRM webhook (optional, not connected yet; payload in docs/crm.md)
```

## Where the trust line is

- **The browser is never trusted.** The page runs the quantity engine so the customer sees the list at once. The `api` function then rebuilds every order line with its own copy of the same engine (`supabase/functions/api/lines.ts`), and that copy is what reaches the rep. After any change in `engine/`, run `sh tools/sync-engine.sh`. A test fails if the two copies drift apart.
- **Two keys.** The page carries only the public (publishable) Supabase key. With it, anyone can read active products and nothing else. They can't write any table or call the back office's database functions. `tools/rls-probe.mjs` proves this from outside in CI. Everything else goes through a function, which holds the server key. The server key also signs the sign-up tickets, so rotating it signs every customer out.
- **Customers** sign up with an email code (`api`, `verify.ts`) and get a signed ticket (`ticket.ts`, the same format in api, advise, visualize and pano). Every paid call (chat, picture, 360°, order) needs that ticket and is held to per-customer and daily caps.
- **Staff** use `admin.html` with one shared admin code, sent in a header on each call and kept only in the open tab. There are no cookies.
- **Mail** goes only to the verified customer and to the rep addresses in the server's settings, never to an address typed into a request.

## A customer run, end to end

1. `index.html`: photo of the venue → guests → chat (`chat/`, with model answers from `advise`).
2. Sign-up: `api` mails a code, checks it and hands back a ticket.
3. Equipment list from `engine/` (rules from the CEO's questionnaire, `engine/rules.json`).
4. Picture of the furnished venue from `visualize`, saved in the private `viz` bucket. Optional 360° from `pano`.
5. Spec page (`spec/`). Sending calls `api` `order`: the server recomputes the lines, saves the order, mails the rep and the customer (`deliver.ts`), and logs each delivery in `spec_deliveries`.
6. The rep sees the spec by mail and in `admin.html` (orders, status, resend).

The data passed between engine, chat, spec and visualization is fixed in `docs/contract.md`.

## The main parts, in their teams' words

**Chat (`chat/`, `supabase/functions/advise`).** The chat asks the customer a few short questions: kind of event, when, indoors or out, how the food is served, how guests sit, style, and their own words. It turns the answers into `S.event`, the quantity engine's input (`docs/contract.md`), plus a note for the representative. `words.js` reads free text (Hebrew and English, typos, number words), `questions.js` holds the fixed questions, `lang.js` holds their English, Russian and Arabic lines (loaded only for a chat in another language), and `chat.js` runs the conversation. That includes re-asks (at most twice), side questions such as price or delivery (a fixed reply, passed on to the rep), and saving across a reload. For a signed-up customer, the `advise` function adds up to two model questions about fitting the guests into the photographed place, then picks a chair, table and extras from the live catalog. The server checks every pick against the catalog and never sends a price, discount or delivery promise (`guard.ts`). Without a ticket, or if the model fails, the page's own style rules (`ruleAdvice`) finish the chat. Quantities and prices are never the chat's. Details: `chat/README.md`.

**Quantity engine (`engine/`).** `engine.js` with `rules.json` and `catalog.json` turns the event answers (guests, kind, date or season, setting, time, food, seating, style, picks) into the equipment list. That covers who sits (the seated share by kind; small events and served meals seat everyone), dining tables and chairs, lounge and bar tables for standing guests, ratio items (buffets, bars, bins, umbrellas, heaters, fans, reception), and cloths and tableware per diner. Each line has a Hebrew reason, plus notes for the rep. The same files run in the browser and in the `api` function, which keeps a copy in `supabase/functions/api/engine` made identical by `tools/sync-engine.sh` and tests, so the server recomputes every order. Numbers come from the CEO's questionnaire and kits; the team's own assumptions are listed in `engine/README.md`. Fields: `docs/contract.md`.

**Event picture (`viz/`, `supabase/functions/visualize`, `supabase/functions/pano`).** After sign-up, the phone sends the venue photo to `visualize`, which empties the place of loose furniture and people while the customer answers the chat. On the result screen the phone sends the equipment list: `viz/viz.js` picks up to 12 catalog photos and 700 characters of order text. `visualize` then asks Google's image model to set up the event on the emptied photo, keeping the place and the camera and using only catalog pieces. A small change edits the picture on screen instead of making a new one. A one-sided count check redoes a picture that clearly shows too few tables. Pictures are stored in the private `viz` bucket under the customer's folder and fetched by name, so a dropped connection or a locked phone loses nothing. Only verified, signed-up customers can ask (`ticket.ts`). Each slot is claimed in the `visualizations` table before the model is called: 15 per customer a day on live, 30 on the test copies, 500 site-wide. `pano` turns a stored picture into a 360° view, with the same limits. Every failure leaves a way forward: try again, use another photo, or send without a picture. The free seating diagram (`viz/seatplan.js`) is always there, and the spec to the rep is built from the customer's choices, never from the picture. Details, redeploy and rollback: `viz/README.md`.

## Environments

| | Site | Functions | Secrets | Database |
|---|---|---|---|---|
| **Live** | `main` on GitHub Pages | `api`, `advise`, `visualize`, `pano`, `admin`, `brief` | live names | shared |
| **Test** | any commit through raw.githack with `?live=1&api=api-next&vizfn=visualize-next&chatfn=advise-next` | `api-next`, `advise-next`, `visualize-next`, `pano-next`, `admin-next` | `_NEXT` names where they exist | shared |
| **Demo** | any other host without `?live=1` | none (nothing is sent or saved) | none | none |

The test copies run the same source under a `-next` name, with their own counters. They only mail test addresses, and the back-office copy shows only test specs. They share the database and the non-`_NEXT` secrets with live and the old site. So a secret change is a live change. Details: handover section 5.

## Deploy

- **Site:** a PR into `integration` (CI green, reviewed by a second team) → the engine team merges → at launch, the chosen `integration` commit is merged into `main`. Pages serves it within minutes.
- **Function:** deployed by folder name with the Supabase CLI. A test copy is a copy of the folder deployed under the `-next` name. `node tools/deploy-files.mjs <name>` lists the files a deploy needs. After a deploy, `sh tools/smoke.sh next` (or `live`) does a read-only check. Commands: handover section 6.
- **Database:** `supabase/migrations/`, run by hand in the SQL editor. Each file says whether it has run and has its undo next to it (handover section 2). Supabase grants the public roles full rights on every new public table and function, so every migration revokes them (a test checks it).
- **Launch order and checks:** the go-live runbook in the project folder (not in this public repo): mail settings → api → visualize and pano → advise → admin → site. After each step, run the launch-check workflow.

## Rollback

- **Site:** revert the go-live merge on `main`.
- **Functions:** redeploy the saved pre-launch copy under the live name (copies and checksums are in the runbook, outside the repo).
- **Database:** the undo line beside each launch SQL step. Deleted rows don't come back (no daily backups on the free plan).
- **Order:** if `advise` is rolled back after the site went live, roll the site back first.

Details: handover section 6a.

## CI (`.github/workflows/`)

| Workflow | When | What |
|---|---|---|
| tests | every push and PR | `sh tools/test.sh` (unit, and handler tests against an in-memory database), the type check, the end-to-end flow in a headless browser (`tools/e2e/`), and the catalog health report |
| speed | every PR and push to integration | Lighthouse and axe-core on a slow phone, 3 runs per page |
| abuse-probe | by hand, or a PR touching the probes | requests that the test copies must refuse, plus the database permission probe |
| launch-check | push to branch `launch-check` | read-only checks of the step being launched, live or next |
| monitor | every 15 minutes from `main` (after launch) | health of every function and the back office's problems report (`docs/monitoring.md`) |
| engine-drift | engine files reaching `integration`, or by hand after a redeploy | asks `api-next` which engine it runs and turns red if it isn't the one in `engine/` (read-only, one GET) |
| backup | nightly from `main`, or by hand | encrypted backup of the app's data (`supabase/BACKUP.md`); skips until its secrets are set at go-live |

None of them holds a write key. The monitor reads the admin code from a repository secret, set only at launch. The backup reads (never writes) with the server key, also a repository secret set at go-live. Details: `.github/workflows/README.md`.

## Where to go next

- Every file and folder: `docs/handover.md` 1a and 1b, and the README in each folder.
- Tables, buckets, migrations: handover 2. Secret names: handover 3. Tests: handover 4.
- Team contract: `docs/contract.md`. CRM payload: `docs/crm.md`. Monitoring: `docs/monitoring.md`.
- Look and words: `docs/style-guide.md`, `docs/ux-glossary.md`.
- What is still open before and after launch: handover 8.
