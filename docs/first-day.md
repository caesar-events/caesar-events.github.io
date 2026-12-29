# יום ראשון למפתח · A developer's first day

עמוד אחד שמתחילים ממנו. כל השאר כבר כתוב ב-`handover.md` וב-`ARCHITECTURE.md`, וכאן רק מפנים אליהם.

This is the page to start from. It points into the longer documents instead of repeating them:
`ARCHITECTURE.md` (how the pieces fit, one page) and `handover.md` (every file, table, secret name, test, deploy and rollback).

## 1. Where things are

One folder per subject. One line each, with the full map in `handover.md` §1a and every tool in `tools/README.md`.

| Folder | What it holds |
|---|---|
| `index.html`, `admin.html`, `brief.html` | the customer app, the back office, the CEO's quantity questionnaire (static pages, no build) |
| `chat/` `engine/` `spec/` `viz/` | the conversation, the quantity engine and its rules (plus Caesar's site catalog, `engine/site-catalog.json` from `engine/site/*.tsv`), the spec page and sending, the picture and the photo check (`viz/photo-ask.js`). `viz/seatplan.js` is no longer loaded: the seating diagram was dropped on 25.12 |
| `ui/` `assets/` | every style, and `ui/catalog.js` + `ui/catalog.css` (the whole-catalog sheet, loaded only on the event screen); logo, fonts, icons, product pictures |
| `supabase/functions/` | six server functions, one folder each: `api`, `advise`, `visualize`, `pano`, `admin`, `brief` (`handover.md` §1b) |
| `supabase/migrations/` `supabase/sql/` | database changes by date; one-off SQL |
| `tests/` `tools/` | every test; the scripts that run them, check a deploy, back up, monitor and launch |
| `security/` | the security notes and how to switch the protections on (Turnstile, etc.) |
| `docs/` | these documents; `contract.md` is the data the parts pass each other |
| `.github/workflows/` | CI and the scheduled jobs (`.github/workflows/README.md`) |

## 2. Run every check yourself

Node 22.6 or newer. The tests install nothing; the type check, e2e and speed need `npm ci --ignore-scripts` first (and `npx playwright install chromium` for the last two).

```
sh tools/test.sh                        # every test (CI: "test"). Never push when it says "some tests failed"
sh tools/tsc.sh                         # type check of every server function (CI: "types")
node tools/catalog-health.mjs           # the catalog and rules agree (CI: "catalog-health")
node tools/site-catalog.mjs --check     # the site catalog and the api's copy of it are up to date (the launch script checks it too)
node tools/e2e/flow.mjs http://localhost:8080      # the whole customer flow in a browser (CI: "e2e"); serve the folder first: python3 -m http.server 8080
node tools/perf/walks.mjs http://localhost:8080    # download budgets per screen (CI: "speed"; Lighthouse runs too, see speed.yml)
```

`sh tools/deno-lock.sh` checks the server functions' outside packages against `tools/deno-lock/deno.lock` (CI: "deno-lock"; needs `npm ci --ignore-scripts`). To move a version (say supabase-js), change it in every function and in `tools/deno-lock/deps.ts`, run `sh tools/deno-lock.sh --update`, read the lock's diff, and commit it with the change (`tools/deno-lock/README.md`).

One test alone: `node --experimental-strip-types --no-warnings tests/<name>`. The server tests run the real handler
against `tools/fake-supabase.mts`, with no network. Which test covers which function: `handover.md` §4.

## 3. Test copies and live

- `api`, `advise`, `visualize`, `pano` and `admin` each exist twice: `-next` (test) and live. `brief` exists only live. `viz-compare` is an old test-only function, kept until the owner says to delete it.
- Both share **one database and one set of secrets**. Only the `_NEXT` secret names are separate, and some test copies fall back to the live value when the `_NEXT` one is unset. `handover.md` §3 lists which.
- The live site reads the same secrets, so changing a shared secret changes the live site at once.
- Secret **names** are in `handover.md` §3. Values are never in the repository. The go-live steps live in a runbook outside the repository; ask the project owner.

## 4. How a change gets in

1. A branch and a draft pull request into `integration`, never into `main`.
2. Another team reviews it: server, admin, privacy, security and money changes get a code-and-security review; customer wording gets a wording review.
3. The engine team merges into `integration` once CI and the review agree.
4. `main` is the live site. Nothing reaches `main`, a live function, a live secret or the live database without the project owner's yes.

## 5. Switches that ship off

Each one is off until someone sets it, and none needs a code change. Set them only with the owner's yes, since each touches the live site.

| Switch | Kind | Off means | Read in |
|---|---|---|---|
| `TURNSTILE_SECRET` | function secret (api) | no human check on sign-up. The page key goes in first; steps in `security/README.md` | `api/index.ts`, `api/human.ts` |
| `FLOOR_CHECK` (on unless `off`) | function secret (visualize) | set to `off`: no photo check, so a selfie or a place too small for the guests still gets a picture (the test copy reads `FLOOR_CHECK_NEXT` the same way) | `visualize/floor.ts` |
| `CHAT_PER_DAY` | function secret (advise) | the code's daily chat total (1,500). A number can only lower it; `0` pauses the chat model | `advise/index.ts`, `capOf` in `*/health.ts` |
| `PICTURES_PER_DAY` | function secret (pano) | the code's daily picture total (500). Lower only; `0` pauses it | `pano/index.ts`, `capOf` |
| `SEAT_CHECK` = `off` | function secret (visualize) | this one ships **on**; `off` stops the per-table seat count | `visualize/index.ts` |
| `CUSTOMER_EXPIRE` | repository variable | no nightly deletion job. `count` only counts; `on` deletes, and only if the next row is set | `.github/workflows/expire.yml` |
| `CUSTOMER_KEEP_MONTHS` | function secret (admin) | the admin function refuses to delete anyone for age | `admin/expire.ts`, `admin/index.ts` |
| `MONITOR_COST_EVERY_HOURS` | repository variable | cost check every hour (launch week); set `24` afterwards | `.github/workflows/monitor.yml` |
| `MONITOR_SWEEP` = `on` | repository variable | the 15-minute monitor doesn't re-send specs that never reached the rep (they wait for the next order or "send again") | `tools/monitor.mjs`, `admin_sweep` in `api/index.ts` |
| `STAFF_CODE` | function secret (admin and api) | only the manager's `ADMIN_CODE` opens the back office. Set, 24+ characters and not the manager's, it opens the staff's actions only (no costs, no deletes, no sweep); shorter or equal never opens | `admin/roles.ts`, `adminOk` in `api/index.ts` |
| `LEADS_EXPORT_STAFF` (on unless `off`) | function secret (admin) | set to `off`: only the manager downloads the leads Excel | `admin/leads.ts` `staffMayExport` |
| `SITE_DRAW` | function secret (visualize) | the customer's own site pieces are not drawn in the picture; the request is word for word today's (`SITE_DRAW_NEXT` on the test copy) | `visualize/index.ts` `siteDrawOn` |

The test copies read their own names for the human check and the two daily totals (`TURNSTILE_SECRET_NEXT`, `CHAT_PER_DAY_NEXT`, `PICTURES_PER_DAY_NEXT`), so those can be tried on `-next` first. `FLOOR_CHECK` and `SEAT_CHECK` have test names too (`FLOOR_CHECK_NEXT`, `SEAT_CHECK_NEXT`), which visualize-next reads (it runs the current code since 25.12), so each can be tried on the test copy alone.

Two more, merged on 20.12: `CORS_ORIGINS` (function secret, every function; unset = any site's page may call them, as before; a comma list of origins limits it; read in `*/cors.ts`) and `TICKET_SECRET` / `TICKET_SECRET_PREV` (function secrets, api and advise; unset = tickets are signed with the service-role key, as before; read in `*/ticketkeys.ts`, where the soft switch is described). The storage limits (#622) are a SQL file run once, not a switch.

Two more that are code constants, not secrets, so changing them is a reviewed PR: `ITEM_PRICES = false` in `index.html` and `SHOW_COSTS = false` in `admin.html` (no prices, below), and `PANO_ON = false` in `index.html` (the 360 view, below).

## 6. What changed in the week of 22.12

Read these before you touch the screens, the mails or the catalog.

- **No prices anywhere** (the owner's rule, 22.12: not for customers and not for Caesar's staff). No screen, mail, CRM file or back-office view shows a product price or a total. Since release 10 (28.12, #1022) the public page source holds no price either: the product list `P` has no `p:`, `priceOf()` returns 0 and `totals()` returns zeros, and the live catalog's `price_ils` is never read. `price_ils` is still stored in the products table, closed to the public. The guards are `tests/no-price-in-page.test.js` (the page and the engine files), `tests/no-prices.test.mts` (mails, spec, CRM), `ITEM_PRICES = false` (customer app) and `SHOW_COSTS = false` (back office). Old commits of this public repository still hold the earlier price list; the owner decided not to rewrite the history (28.12).
- **The 360 view is hidden** (21.12). `PANO_ON = false` in `index.html` hides the button. The `pano` function and its code stay, but are not deployed while it is off; the launch script skips them by itself (`tools/launch/README.md`).
- **Caesar's whole site catalog** (22.12–23.12): 972 pieces from caesarevents.com (1,070 listings, twins once), no prices.
  - Built by `node tools/site-catalog.mjs` from `engine/site/*.tsv`; never edit `engine/site-catalog.json` by hand (`engine/README.md`).
  - The api names and counts them from its own slim copy, `supabase/functions/api/engine/site.json`, written by `sh tools/sync-engine.sh`. The phone sends ids and numbers only (`contract.md`, "site").
  - On the phone: a short add list plus the whole-catalog sheet (`ui/catalog.js`), and "another model" for the dining table or chair. The server counts a model from the engine's seated guests (`api/lines.ts`).
  - Pictures (25.12, with the owner's yes): 896 of the 901 the app shows are copied into `assets/products/site/` (`<id>.jpg` large, opened from an item, and `t/<id>.webp` 160 px, in the list and the spec rows). `tools/site-images.mjs` copies them on a computer that can reach caesarevents.com; `--check` checks what was copied without the network (`engine/README.md`).
- **"לבן", never "יווני"** (the owner's rule, 21.12): the Greek-style pieces read "white" everywhere the customer or the rep reads a name (`whiteName` in `spec/spec.js`, `api/deliver.ts` and `viz/viz.js`).

## 6a. What changed on 25.12

- **No seating diagram.** The owner dropped it (it did not look good): it is gone from the spec page, the print, the downloaded file and both mails. The list still says how many tables and seats.
- **Saving the spec on a phone.** The save button prints where it can, shares the page as a file where printing does nothing (an in-app browser), and otherwise shows one help line (`spec/spec.js`, `PAGE_HELP`). The downloaded page is a company document: letterhead, "made on" date, the three next steps. `tools/e2e/spec-doc.mjs` (CI: "e2e") prints it in four languages and keeps it to two A4 pages at most (a 70-line order to three; Hebrew prints on one today).
- **The rep's first screen.** The rep mail and the desk open with "מה חריג במפרט:" (`oddLines` in `api/deliver.ts`, `askLines` in `admin.html`): what did not fit, what may not fit, unchecked orders and the recommendations, with all tableware as one entry. Item names that hold a comma are joined with "; " (`joinNames`), so one name never reads as two.
- **The photo check.** When the photo is mostly people, a selfie, no place or a place too small for the guests, no picture is made and the customer is asked to photograph again (`visualize/floor.ts`, `viz/photo-ask.js`); the rep sees why. Live needs `FLOOR_CHECK` = `on` (above).

## 6b. The launch on 26.12

- **Live since 26.12 about 13:47 Israel.** `main` is the merge of the launch commit `ab539d0f`; GitHub Pages serves it at the root. A rollback of the site is `git revert -m 1` of that merge, never a force-push.
- **How the live functions are deployed now.** Each live function is one small `index.ts` that imports the function's own `index.ts` from this repository at a full 40-character commit sha (raw.githubusercontent.com). Supabase bundles it once at deploy, so the running code is exactly that commit's files. `tools/launch/slim.mjs <fn> --commit <sha> --check` writes it and checks every pinned file byte for byte. This is how a deploy fits one Supabase connector call, with no computer and no CLI. Check a deploy by reading it back (one file whose import names the sha), a GET (its version stamp) and its health (`?health=1`, `missing` empty).
- **Live database additions on 26.12:** `deletion_log`, `spec_resends`, `order_followups` (the reps' tracking table) and the index `events_name_at_idx`, all closed to the public (RLS on, no policies). The public can no longer read `products.price_ils` (column grants, `20261224_products_no_public_price.sql`).
- **Sign-up waits for Caesar's mail domain.** Until `MAIL_FROM` is set to a verified sender on caesarevents.co.il, mail goes out from Resend's test sender, which only reaches the Resend account's owner. Everyone else gets `503 {"error":"mail_off"}` from `join`, and the app shows "ההרשמה תיפתח בקרוב". Nobody gets a ticket without the code, so no picture or chat is spent.
- **When the domain is verified (with the owner's yes, in this order):** a first backup (`backup.yml`), then the nightly cleanup (`20261213_retention.sql`), then `MAIL_FROM` and `REP_EMAIL`. The privacy notice promises codes deleted after a day and pictures after 30 days or 12 months from the moment customers sign up, so the cleanup runs from that day and the picture sweep (back office, "תמונות ישנות באחסון") becomes a weekly routine with its first run the same day. It has no scheduled runner: `MONITOR_SWEEP` is a different thing, the re-send of specs stuck on the way to the rep. The full order is in the owner's domain-day runbook, outside the repository.
- **A phone that loses the network** (the owner's phone test, 26.12: 87 s without network after coming back from the mail app): sign-up, the code and sending the spec wait for the network and try once more by themselves (`netWait`, `spec/order-send.js`). A right code whose answer is lost still needs a new code: the server deletes a code once it is used. The safe fix is waiting in #861 and #863, with a database step.
- **`LEGACY_BEFORE`** in `api/index.ts` and `admin/viz.ts` is the launch hour, 26.12 15:00 Israel: only orders made before it may use the old top-level picture path.

## 6c. Releases 26.12 to 29.12, and how a release goes now

Live since 26.12, in twelve releases. The full list, with every version and its undo, is the release log in the project folder (ask the owner). **Live on 29.12 morning (release 12):** `main` 1f9ab923 (a `--no-ff` merge of `4ff497f5`); `api` v19, `admin` v11 and `visualize` v33 pinned to `4ff497f5`; `advise` v12 (`573c4d44`, release 11); `pano` v4 (the 360 view is hidden); `brief` v4. The `SEAT_LABEL` setting is not set, so the picture request is the same as in release 11.

**A release, step by step** (the same each time):
1. Teams open draft PRs into `integration`; each change gets its review (section 4). The engine team merges.
2. **Freeze:** one commit on `integration` (also pushed as `releaseN-frozen`). The code team runs a full pass on that exact sha: `sh tools/test.sh`, the no-price test, `node tools/launch/slim.mjs <fn> --commit <sha> --check` for every function that changes, a check that every commit sits inside a reviewed head, and an undo dry run (merge `--no-ff` into `main`, `git revert -m 1`, the tree must equal `main` again). The UX team walks the frozen commit on the test copies.
3. **The owner's yes**, in words, for that release by name. Nothing goes live without it.
4. **Live, one step at a time:** the server functions that changed first (each deployed as a one-line wrapper pinned to the frozen sha, section 6b), then the site (merge the frozen sha into `main` with `--no-ff`). After each step the code team checks it live (read the wrapper back, `?health=1` with `missing` empty, the GET version stamp, bad JSON 400, PUT 405, the function logs) and says GO or UNDO before the next.
5. **Undo:** the previous wrapper for each function (saved next to the release plan in the project folder), and `git revert -m 1 <merge>` on `main`. Never a force-push.

**What changed in releases 7 to 10 (27.12–28.12)**, read before you touch these parts:
- **Pictures:** a cheaper, better image model since 27.12, with the owner's yes: `IMAGE_MODEL` in `visualize/index.ts` and `pano/index.ts` (the `GEMINI_IMAGE_MODEL` secret overrides it when set). One weak picture may be redrawn once (#970). The picture request now leaves out a table or chair the customer set to 0 and sends `dining:false`, so the server's seat count check is skipped (#1038).
- **The list screen is a shop:** product cards with − / +, sideways rows to add more, a fixed "לסיום ההזמנה" bar. A count the customer sets by hand (`S.hq`, by product id) wins over the engine. Since release 10 a dining table or chair can go to 0, which takes it off the list and adds a line for the rep (#1034, #1035).
- **Dates:** an approximate date in the phone's calendar ("עוד לא יודעים" is fine), then "מתי ביום?" (morning, noon, evening). There is no season question. The time of day stays when the date or the guests change from the summary (#1033).
- **More than one event:** "להתחיל אירוע חדש" on the opening screen parks the current event in a short list on the phone (up to 3, 7 days, no photo, no address). Every new, restarted or resumed event goes through one reset, `clearEvent()` with its key list `EV_FRESH` in `index.html`. Add every new per-event key there, or one event's counts leak into the next (code's finding, 28.12). Each event has its own id (`S.evId`), sent with the order, so the rep's mail says "update" for the same event and "another event" for a new one (#1030, `api/deliver.ts`).
- **Languages:** Caesar's 972 site pieces are named in English, Russian and Arabic in `chat/site-names.js` (data only). It loads after `chat/lang.js` and redraws the screen when it lands (#1031).
- **Monitoring as it runs today:** `monitor.yml` is set for every 15 minutes, but GitHub runs scheduled jobs late and often skips them (two runs on 28.12). Its problems report is skipped until `MONITOR_ADMIN_CODE` is set. `backup.yml` skips every night until `SUPABASE_SERVICE_ROLE_KEY` and `BACKUP_KEY` are set as GitHub secrets, so there is no daily backup yet. The nightly cleanup isn't scheduled yet (it waits for Caesar's mail domain, section 6b).
**What changed in releases 11 and 12 (28.12 night – 29.12 morning):**
- **Sign-up comes first** (release 11, the owner's request): right after the opening screen's brown button, before the photo. A customer who is already signed in skips it. The sign-up shows in the language picked on the opening screen, and has the language row again under it (#1056).
- **A new sample place** (release 11): a wide lawn with a hedge, `assets/venue.jpg`; the link preview `share.jpg` has no photo. The old seaside photo is gone from every published file.
- **The new short chat** (release 12, #1053): one question at a time, then a summary the customer can change. What the chat chose by itself is sent as `event.guessed` (only `setting` and `seating`).
- **A guessed place** (release 12, #1054): heaters and umbrellas that hang on the place come back in the engine's `offers` list and are not added; the rep's mail and the back office ask the question for the call (#1052). Said or read from the photo, the CEO's ratios apply as written.
- **Counts:** − and + work on a line up to 5000 units (#1046), and on pieces from Caesar's site list (#1057, `input.site` q 1 to 5000).
- **The customer's own mail** in their language (#1064): the page sends the names it showed (`order.lines_l`); the server keeps them only for its own lines, plain, short and with no Hebrew, for the customer's copy alone.
- **Seats per table in the picture** (#973): behind `SEAT_LABEL` (`SEAT_LABEL_NEXT` on the test copy), off. `tests/viz-request-same.test.mts` proves that off is word for word the release 11 request.

## 6d. The back office from release 17 (29.12), read before you touch admin or the catalog

- **Two codes.** `ADMIN_CODE` is the manager's (the owner, and the CEO when he gives it to him). `STAFF_CODE` is for Caesar's staff. The server checks the role on every action against one allow-list, `STAFF_ACTIONS` in `admin/roles.ts`, so anything not listed is the manager's: costs, deletes, the sweep, the import, restoring a whole save. Staff never see money (`staffStats`). Each person types their name once on the page, and every change is logged with that name and the role.
- **The catalog is a file, not a table.** Caesar's staff add, rename, re-photograph and hide pieces in the back office. That writes one JSON file, `products/catalog/live.json` in storage (`next.json` from the test copies), with a version number. The page and the api read it through one loader, `engine/catalog-source.js` (copies in `supabase/functions/api/engine/` and `admin/engine/`, kept equal by tests). With no file, or a broken or slow one, the repo's list stands, so the app behaves as before. Every check on what the staff type is in the loader's `check()` and `mergeApp()`, and again in `admin/catalog.ts`. Photos are JPEG only, re-encoded on the phone (`ui/photo-prep.js`), with EXIF cut on the server and stored as `catalog/img/<uuid>.jpg`. A piece the rules count (35, `guard()`) can't be hidden.
- **Leads.** The list, the customer card and the Excel files are in `admin/leads.js` and `admin/leads.ts`, on the existing `orders` and `order_followups` tables (no new table). Excel files are built in the answer (`admin/xlsx.ts`) and never stored. Every cell that could run as a formula is quote-prefixed, and each download is logged without customer details. A customer delete (`admin/forget.ts`) also removes the lead notes.
- **Preview.** `admin.html?demo` on raw.githack.com or localhost shows made-up customers and answers every call inside the page. It never loads on the live address.
- **The pass list** for a release that touches these parts: `release-17-pass-list.md` in the project folder, and `tests/r17-pass.test.mts`.

## 7. First-day checklist

- [ ] Read `ARCHITECTURE.md`, then `handover.md` §1 to §5.
- [ ] Clone, run `sh tools/test.sh` and `sh tools/tsc.sh`, and see both pass.
- [ ] Open the app at any commit: `https://raw.githack.com/caesar-events/caesar-events.github.io/<commit>/index.html` (demo, nothing is sent).
- [ ] Open `tools/preview/` pages for the screens you will touch (`tools/preview/README.md`).
- [ ] Read `contract.md` before changing what the engine, chat, spec or picture pass each other.
- [ ] Read `data-map.md` before storing anything about a customer, and `security/README.md` before touching sign-up or limits.
- [ ] Read `monitoring.md`: what wakes someone up after launch.
- [ ] Read `tools/e2e/README.md` for the browser checks CI runs besides the flow (spec document, waits, picture strip, zoom, errors, languages).
- [ ] Open a first small draft PR into `integration` and watch all seven CI checks (test, types, catalog-health, e2e, speed, deno-lock, lang-sweep).
- [ ] Before you change words a customer reads, read `ux-glossary.md` (one name per thing, and how to go back and close). Before a release, walk `picky-walk.md`.
- [ ] Open items: `handover.md` §8.
