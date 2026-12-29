# העברה למפתח · Developer handover

**עברית למטה · English below**

Written by the code team on 11.12.2026 and brought up to date on 13.12.2026 (integration 09b8ae2), for a developer who picks this up without having been part of the work.
Secret names only, never values. The team contract (the data the engine, chat, spec and visualization pass to each other) is in `docs/contract.md`; the CRM payload is in `docs/crm.md`; the history of the folder moves is in `docs/structure.md`; the look (colours, type, spacing, components, motion) is in `docs/style-guide.md`.

---

## English

### 1. How the parts fit (one page)

```
 Phone browser
 ┌──────────────────────────────────────────────────────────────────────────────┐
 │ index.html (customer app, GitHub Pages)                                      │
 │   chat/      words.js · questions.js · lang.js · chat.js  (the conversation) │
 │   engine/    engine.js + rules.json + catalog.json (quantities, runs here    │
 │              and again on the server)                                        │
 │   viz/       seat plan, model-viewer 3D (.glb in viz/models)                 │
 │   spec/      spec page, download, sending the order                          │
 │   ui/ui.css  styles          assets/  pictures                               │
 │ admin.html  (back office)      brief.html  (CEO questionnaire, secret link)  │
 └──────────────┬───────────────────────────────────────────────────────────────┘
                │ HTTPS POST (JSON), only to the Supabase project
 Supabase project kizbawgcjjyhyvwvudgg (one database for live AND test)
 ┌──────────────┴───────────────────────────────────────────────────────────────┐
 │ Edge Functions (supabase/functions/<name>, Deno)                             │
 │   api        sign-up, email codes, tickets, events, orders, the spec to the  │
 │              rep (deliver.ts), runs engine/ again (copy in api/engine)       │
 │   advise     chat model answers and end-of-chat advice ──► Google Gemini     │
 │   visualize  the furnished picture of the venue ──────────► Google Gemini    │
 │   pano       the 360° picture from a stored visualization ─► Google Gemini   │
 │   admin      back office for admin.html (x-admin-code header)                │
 │   brief      the CEO questionnaire behind brief.html                         │
 │ Postgres (RLS on every table; functions use the service key)                 │
 │ Storage buckets: viz (private) · brief (private) · products (public)         │
 └──────────────┬───────────────────────────────────────────────────────────────┘
                │ deliver.ts
                ├──► Resend (email: sign-up code, rep copy, customer copy)
                └──► CRM webhook (optional, not connected yet)
```

A customer run: photo → guests → chat questions → sign-up (email code from `api`) → equipment list (engine) → picture (`visualize`), optional 360° (`pano`) → send to rep (`api` order: the server recomputes every line with its own engine copy, saves the order, mails the rep and the customer, logs each attempt in `spec_deliveries`).

The page runs **live** on `*.github.io`, on a host containing `keisar`, or with `?live=1`. Anywhere else (for example a raw.githack test link without `live=1`) it is a **demo**: nothing is sent or saved.

### 1a. Folder map

```
index.html            the customer app; the screen flow is the script inside it
admin.html            back office (talks to the admin function)
brief.html            the CEO's quantity questionnaire (talks to the brief function)
chat/                 words.js (reading what was typed) · questions.js (the fixed questions) · lang.js (English, Russian, Arabic; loaded only when needed) · chat.js (the conversation)
engine/               engine.js + rules.json + catalog.json: quantities from guests and answers
spec/                 spec.js (the spec page and download) · order-send.js (sending the order)
viz/                  viz.js (picture screen) · seatplan.js (seat plan, unused since 25.12) · model-viewer.min.js + models/ (3D)
ui/ui.css             every style
security/             human-check.js: the sign-up human check (off until its key is set; its README)
assets/               logo, fonts, icons, products/ (one picture per product)
supabase/functions/   the six server functions, one folder each (table in section 1b)
supabase/migrations/  database changes, by date (section 2)
supabase/sql/         one-off SQL (the catalog load of 11.12)
tests/                every test; tools/test.sh runs them all
tools/                test.sh · smoke.sh/smoke.mjs (read-only check after a deploy) · sync-engine.sh ·
                      fake-supabase.mts (the stand-in database the server tests use) · sweep.js ·
                      rules-from-brief.mjs (turns the CEO's answers into rules.json) · preview/ (developer pages) ·
                      e2e/ · perf/ · tsc/ · launch/ · backup, monitor and probe scripts (every file: tools/README.md)
caesar/chat-test/     the chat team's written test reports (text only; caesar/README.md)
docs/                 this file, ARCHITECTURE.md (the one-page map), contract.md, crm.md, data-map.md, monitoring.md,
                      style-guide.md + style-guide/, ux-glossary.md, structure.md (record of the 11-12.12 moves)
.github/workflows/    CI: tests, speed, abuse-probe, launch-check, monitor, engine-drift, backup, expire (its README)
```

### 1b. The server functions, file by file

| Function | Files | Notes |
|---|---|---|
| api | `index.ts` (every action: `join`, `verify`, `event`, `order`, `object`, `admin_deliveries`, `admin_redeliver`) · `verify.ts` (email codes) · `human.ts` (the sign-up human check, off until `TURNSTILE_SECRET` is set) · `chatbrief.ts` (the rep's short Hebrew brief of the chat, no model) · `ticket.ts` (signed sign-up tickets) · `once.ts` (one order per click) · `lines.ts` (rebuilds the order lines with the server's engine) · `deliver.ts` (mail to the rep and customer, CRM webhook, delivery log) · `mail.ts` (the look every mail shares: page, card, dark colours, buttons; previews in `tools/preview/mail`) · `engine/` (copy of `engine/`, refreshed by `tools/sync-engine.sh`) | runs as `api` (live) and `api-next` (test); `-next` keeps its own counters and mails only test addresses |
| advise | `index.ts` (chat answers and end advice) · `limit.ts` (daily caps) · `guard.ts` (words the customer must never read from the model: prices, promises) · `picture.ts` · `ticket.ts` | its prompt repeats the seating words of `chat/words.js`; keep them in step |
| visualize | `index.ts` (the furnished picture, with an optional seat check) · `words.ts` (product names to picture words) · `picture.ts` (an upload is a real picture) · `smaller.ts` (each picture stored again smaller) · `floor.ts` (the photo check, on live only with `FLOOR_CHECK` = `on`) · `ticket.ts` | pictures are saved in the private `viz` bucket under the customer's folder |
| pano | `index.ts` (360° from a saved picture) · `smaller.ts` · `ticket.ts` | |
| admin | `index.ts` (actions `stats`, `costs`, `orders`, `order_status`, `order_track`, `customer_forget`, `pictures_sweep`, `products`, `product_create`, `product_update`, `product_delete`, `products_template`, `products_import`) · `forget.ts` (delete one customer on request) · `sweep.ts` (which old pictures to delete) · `import.ts` (prices and pictures from a CSV file) · `track.ts` (rep follow-ups) · `extras.ts` · `viz.ts` (picture paths) · `testcopy.ts` (what the test copy may do) · `expire.ts` (the customer keeping period, off until `CUSTOMER_KEEP_MONTHS`) · `funnel.ts` (the stats tab's customer funnel) · `picture.ts` | runs as `admin` (live) and `admin-next` (test, opened with `admin.html?admin=admin-next&api=api-next`; it lists only test specs and refuses every write the real back office would see); every call needs the `x-admin-code` header |
| brief | `index.ts` | live only; the questionnaire is closed (11.12) |

Every function but brief also has `health.ts` (`GET ?health=1`). Files with the same name in several functions are identical copies on purpose (`supabase/functions/README.md`, checked by `tests/shared-copies.test.mjs`). The four `ticket.ts` files must agree on the ticket format; `tests/ticket-viz.test.mts` and `tests/api-ticket.test.mts` check that.

### 2. Database and storage

**A fresh project** (a restore drill, a new copy) is built in three steps, in the Supabase SQL editor: `supabase/schema/base.sql` first, then every file in `supabase/migrations/` in date order, then `supabase/sql/2026-12-11-catalog.sql` (`supabase/schema/README.md`).

| Table | Written by | What it holds |
|---|---|---|
| `profiles` | api | one row per signed-up customer: email, phone, `verified` |
| `email_codes` | api | hashed sign-in codes, 10-minute life |
| `events` | api, advise | usage counters (chat turns and the like), used for daily caps |
| `orders` | api | each order sent to a rep |
| `spec_deliveries` | api | every delivery attempt (rep email, customer email, CRM); the back office can resend from it |
| `order_followups` | admin | the rep's follow-up notes per order. **Not on the live database yet** (migration 20261212, launch runbook step 5b) |
| `visualizations` | visualize, pano | usage log for picture caps |
| `products` | admin | the catalog the page reads (anon can read active rows only) |
| `admins` | (by hand) | who may use the admin page |
| `brief`, `brief_log` | brief | the CEO questionnaire answers and their history |

Database functions: `admin_stats`, `admin_costs` (admin page), `brief_patch`, `brief_keep` (questionnaire), `is_admin`. None can be called by anonymous users.
Buckets: `viz` (generated pictures, private), `brief` (questionnaire files, private), `products` (product pictures, public).
Migrations (`supabase/migrations/`), and whether each has run on the shared database:

| File | What it does | On the database? |
|---|---|---|
| `20261211_spec_deliveries.sql` | the delivery log | yes |
| `20261212_order_followups.sql` | rep follow-ups | no, launch day, Noam's yes |
| `20261213_monitoring.sql` | one index on `events (name, at)` for the health report and the usage caps | no, launch day, Noam's yes |
| `20261213_pano_pending_unique.sql` | one 360 at a time per picture (unique index on pending 360 rows) | no, launch day, Noam's yes, only once pano handles a refused insert |
| `20261213_retention.sql` | nightly cleanup: sign-up codes after 1 day, delivery log after 90 days, usage after 13 months | no, launch day, Noam's yes (it deletes data) |
| `20261214_deletion_log.sql` | deletion log (account id + time) so a restore deletes deleted customers again | no, launch day, Noam's yes, before the admin function that writes it |
| `20261220_storage_limits.sql` | size and type limits on the viz, products and brief buckets (`tests/storage-limits.test.mjs` keeps them above what the functions write) | no, launch day, Noam's yes |
| `20261224_products_no_public_price.sql` | the public key reads every products column but `price_ils` (no prices, Noam 22.12; `tests/products-public-columns.test.js` keeps the site's read covered) | no, launch day after the site step (the old site reads the price), Noam's yes |
| `20261214_spec_resends.sql` | one row while a spec is sent again, so two "send again" presses on two servers mail one copy | no, Noam's yes; the api works without it (one server at a time) |

Pictures in storage are not cleaned by SQL: the back office's `pictures_sweep` deletes pictures of unsent specs after 30 days and of sent specs after 12 months (`admin/sweep.ts`). The privacy notice in `index.html` quotes these periods, and `tests/privacy-notice.test.js` fails if they drift apart.
One-off SQL: `supabase/sql/`.

### 3. Secret names each function reads

Set in Supabase → Edge Functions → Secrets. `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided by Supabase to every function.

| Function | Secrets |
|---|---|
| api | `ADMIN_CODE`, `MAIL_FROM`, `REP_EMAIL`, `RESEND_API_KEY`, `CRM_WEBHOOK_URL`, `CRM_WEBHOOK_KEY`, `TURNSTILE_SECRET` (human check; unset = off). The test copy (`env()` in `api/index.ts`): for `REP_EMAIL` and the CRM it reads only `REP_EMAIL_NEXT`, `CRM_WEBHOOK_URL_NEXT`, `CRM_WEBHOOK_KEY_NEXT`, so a test spec never reaches a real rep; for `MAIL_FROM` and `RESEND_API_KEY` it reads the `_NEXT` name when set and **otherwise the live value**, so setting the live `MAIL_FROM` also changes the test copy's sender; it also reads `TEST_EMAILS_NEXT`. `ADMIN_CODE` is shared and has no `_NEXT` |
| advise | `GEMINI_API_KEY`, `GEMINI_TEXT_MODEL` |
| visualize | `GEMINI_API_KEY`, `GEMINI_IMAGE_MODEL`, `GEMINI_IMAGE_SIZE`, `VISUALIZE_PROVIDER`, `SEAT_CHECK`, `FLOOR_CHECK`, `PICTURES_PER_DAY`. The test copy reads `SEAT_CHECK_NEXT`, `FLOOR_CHECK_NEXT` and `PICTURES_PER_DAY_NEXT` instead of those three, never the live names |
| pano | `GEMINI_API_KEY`, `GEMINI_IMAGE_MODEL` |
| admin | `ADMIN_CODE`, `CUSTOMER_KEEP_MONTHS` (keeping period; unset = off) |
| brief | (only the two Supabase ones) |
| all six | `CORS_ORIGINS` (optional): a comma list of the sites whose pages may call the functions from a browser, e.g. `https://caesar-events.github.io,https://caesarevents.co.il`. Unset = any site (today). The test copies stay open. `*/cors.ts` |

The service key also signs the sign-up tickets (`*/ticket.ts`) until `TICKET_SECRET` (32+ characters) is set on api, advise, pano and visualize; from then that secret signs them, so changing it signs customers out without touching the service key. `TICKET_SECRET_PREV` keeps a previous key's tickets valid during a switch (`service` = the service key). `*/ticketkeys.ts`, `caesar/ticket.md`.

### 4. Tests

```
sh tools/test.sh          # or: npm test. Node 22.6+, installs nothing
sh tools/smoke.sh next    # after a deploy: read-only check of the -next functions and site files (or: live)
sh tools/sync-engine.sh   # after any change in engine/: copies it into supabase/functions/api/engine
sh tools/coverage.sh      # which lines of the server functions and engine/ the tests run (fetches c8 with npx)
```

Never push when `test.sh` prints "some tests failed". `tests/security-guards.test.js` fails if a security fix is undone; `tests/csp.test.js` fails if a page loads an outside script or talks to an address its security policy doesn't list.

Which test covers which server function (they run the real handler against `tools/fake-supabase.mts`, with no network):

| Function | Tests |
|---|---|
| api | `api-handler`, `api-spec-paths`, `api-ticket`, `verify`, `once`, `lines`, `deliver`, `admin-viz` |
| advise | `advise-handler`, `advise-chat`, `advise-limit`, `advise-ticket` |
| visualize, pano | `visualize-handler`, `ticket-viz`, `viz-words`, `viz-matrix` |
| api, advise and visualize together | `golden-path`: one customer from sign-up code to the rep's mail, in Hebrew and English |
| admin | `admin-handler`, `admin-actions`, `admin-forget`, `admin-sweep`, `admin-track`, `admin-extras`, `catalog-import` |
| the pages | everything else in `tests/` (chat, engine, screens, spec, viz, security policy, accessibility) |

To run one: `node --experimental-strip-types --no-warnings tests/api-handler.test.mts`.

**Speed and accessibility** (`.github/workflows/speed.yml`, on every pull request): Lighthouse on a simulated slow phone for `index.html`, `admin.html` and `brief.html`, then `tools/perf/steps.mjs` walks the whole customer flow on a throttled phone and runs axe-core on each screen. The job log is the report. Each page is measured three times and the floors in `tools/perf/summary.mjs` apply to the middle score, because the shared runner sometimes stalls one run. It fails under those floors or on a serious accessibility problem. Raise the floors as pages get faster; don't lower them quietly.

**After go-live:** errors from the customer screens, a health check on every function, and a monitor every 15 minutes. See `docs/monitoring.md`.

### 5. Test copies (-next) and live

- **Site:** `main` is live (GitHub Pages, caesar-events.github.io). `integration` is the shared test branch; teams open PRs into it and the engine team merges. Any commit can be opened at `https://raw.githack.com/caesar-events/caesar-events.github.io/<commit>/index.html` (demo), or with `?live=1&api=api-next&vizfn=visualize-next&chatfn=advise-next` against the test functions.
- **Functions:** `api`, `advise`, `visualize`, `pano` and `admin` each exist twice: the test copy (`-next`) and the live one. `brief` exists only live.
- **Shared:** live and test share one database and one set of secrets. Only the `-next` functions and the `_NEXT` secrets are separate. The test copies keep their own counters and mail only test addresses.
- **Warning:** setting `MAIL_FROM` to a verified sender opens sign-up to everyone at once (today mail reaches only the Resend account's owner, and others see "ההרשמה תיפתח בקרוב").
- **Rule:** nothing reaches `main`, a live function or a live secret without Noam's yes.

### 6. Deploying

**How it is done since 26.12 (no computer, no CLI).** Each function is deployed as one small `index.ts` that imports the function's own `index.ts` from this repository at a full 40-character commit sha (raw.githubusercontent.com). Supabase bundles it once at deploy, so the running code is exactly that commit's files.

```
node tools/launch/slim.mjs api --commit <sha> --out /tmp/api-wrap --check   # writes the wrapper and checks every pinned file byte for byte
```

Deploy the wrapper under the function's name (`api-next` for the test copy, `api` for live) with JWT verification off, as all functions run today. After a deploy:
- read the function back (one file whose import names the sha);
- a GET returns its version stamp (`engine` for `api`);
- `?health=1` answers `ok: true` with `missing` empty;
- bad JSON gives 400 and PUT gives 405;
- the function logs show no errors.

`api-next`'s engine stamp must match the commit, or CI's `api-next` job fails on engine drift: redeploy `api-next` from the commit first. The old CLI way (`npx supabase functions deploy <name> --no-verify-jwt` from a copy of the folder) still works from a computer.

The site goes live by merging the frozen `integration` commit into `main` with `git merge --no-ff`; GitHub Pages serves it within minutes. Every release since 26.12 went this way: see `first-day.md` §6c.

### 6a. Rollbacks

- **Site:** `git revert -m 1 <the release merge>` on `main`. Never a force-push. Release 12's merge is `1f9ab923` (release 11's `a569cf0e`).
- **Functions:** before each live step, the previous wrapper (pinned to the earlier sha) is saved next to that release's plan in the project folder (ask the owner). It is not in this public repository. Deploying it brings the earlier code back in seconds. Release 10's is the `api` wrapper pinned to `5cfb3a79` (v16).
- **Database:** each database change has its undo in its migration file (`supabase/migrations/`, a drop or unschedule line). Deleted rows don't come back until the daily backup runs: it needs two GitHub secrets (`SUPABASE_SERVICE_ROLE_KEY`, `BACKUP_KEY`), and `supabase/BACKUP.md` has the restore.
- **Secrets:** wrong mail settings are fixed by changing the secret and resending stuck specs from the back office. No code rollback is needed.
- **Order:** roll back in the reverse order of the release: the site first, then the functions.

### 7. Going live

The app is live since 26.12 at caesar-events.github.io. Each later change is a release (`first-day.md` §6c): freeze, a full code pass on the frozen sha, a UX walk, the owner's yes in words, then the functions that changed and the site, each checked live before the next.

What still waits, in the project folder (ask the owner), is the domain-day list: what is switched on, and in which order, once Caesar's mail domain is verified. In short:
1. A first backup.
2. The nightly cleanup.
3. `MAIL_FROM`.
4. The owner's own test.
5. `REP_EMAIL`.
6. The first old-pictures sweep, then weekly.

Each step needs the owner's yes by name.

### 8. Known open items

| Item | Owner |
|---|---|
| Caesar's mail domain: three DNS records for `send.caesarevents.co.il`, then the domain-day list (§7) | Caesar's domain manager, then the owner |
| The privacy notice and accessibility statement details that are still missing: the company address, a privacy contact email, how long data is kept, and an accessibility contact. The live pages are worded without them, with no blanks. | Caesar, through the owner |
| The daily backup: two GitHub secrets (`SUPABASE_SERVICE_ROLE_KEY`, `BACKUP_KEY`), then a restore drill | the owner |
| A new long random `ADMIN_CODE` (24+ characters), and the same value as the GitHub secret `MONITOR_ADMIN_CODE` | the owner |
| Supabase's public sign-up switched off (the app doesn't use it) | the owner |
| A spending alert on Google Cloud, and the Google AI key confirmed on a paid plan | the owner |
| One column for the sign-up codes (#861), then #986 | the owner's yes, then the spec team |
| The site on caesarevents.co.il: a DNS record from Caesar, and the new address added to `CORS_ORIGINS` in the same step | Caesar, then the owner |
| A separate ticket signing secret (`TICKET_SECRET`), after launch | spec team, the owner's yes |
| Connect the CRM, or decide on a rep inbox | the owner, with Caesar's programmer |
| Move the inline `onclick` handlers into script files, so the policy can drop `'unsafe-inline'` | UI team, after launch |
| Deleting the test-only `viz-compare` function and old branches | the owner's yes |

---|---|
| A real rep email address, and the sending domain verified in Resend | Noam, with Caesar |
| The privacy notice blanks (how long data is kept, contact email, marketing) | Caesar, through Noam |
| The Google AI key on a paid plan, so customer photos aren't used by Google | Noam |
| A long random `ADMIN_CODE` before launch | Noam |
| Set `LEGACY_BEFORE` to the go-live hour in `api/index.ts` and `admin/viz.ts` | spec team, launch day |
| Run the products SQL together with the go-live merge | engine team, Noam's yes |
| Run the follow-up table and nightly cleanup migrations, and schedule the weekly picture sweep | launch day, Noam's yes |
| A separate ticket signing secret (`TICKET_SECRET`), after launch | spec team |
| Connect the CRM, or decide on a rep inbox | Noam, with Caesar's programmer |
| Move the inline `onclick` handlers into script files, so the policy can drop `'unsafe-inline'` | UI team, after launch |
| Quantity decisions (standing share, high ratios, small events, light refreshments) | Noam |

---

## עברית

### 1. איך החלקים מתחברים

התרשים למעלה (בחלק האנגלי) מראה את כל החלקים. במילים:

- **בטלפון:** `index.html` היא האפליקציה ללקוח. הצ'אט בתיקייה `chat/`, מנוע הכמויות ב-`engine/` (רץ גם בטלפון וגם שוב בשרת), התלת־ממד ותרשים ההושבה ב-`viz/`, דף המפרט ב-`spec/`, העיצוב ב-`ui/ui.css`. לצידה `admin.html` (דף הניהול) ו-`brief.html` (שאלון המנכ"ל, בקישור סודי).
- **בשרת (Supabase):** שש פונקציות, כל אחת בתיקייה `supabase/functions/<שם>`:
  - `api`: הרשמה, קוד במייל, הזמנות, שליחת המפרט לנציג. מחשב מחדש כל שורה עם עותק של המנוע.
  - `advise`: תשובות הצ'אט.
  - `visualize`: ההדמיה.
  - `pano`: מבט 360°.
  - `admin`: דף הניהול.
  - `brief`: השאלון.
- **שירותים בחוץ:** Google Gemini (צ'אט ותמונות), Resend (מיילים), CRM (עוד לא מחובר).
- הדף רץ **באמת** בכתובת `github.io` או עם `?live=1`. בכל כתובת אחרת הוא **דמו** ולא שולח ולא שומר כלום.

### מפת התיקיות והפונקציות

סעיפים 1a ו-1b בחלק האנגלי מראים מה יש בכל תיקייה, ומה עושה כל קובץ בכל אחת משש הפונקציות בשרת.

### 2. מסד הנתונים והאחסון

הטבלאות, הפונקציות במסד ושלושת המאגרים (`viz` ו-`brief` פרטיים, `products` ציבורי) מפורטים בטבלה בחלק האנגלי. בכל טבלה יש הגנת שורות (RLS), ומשתמש אנונימי יכול לקרוא רק מוצרים פעילים.

### 3. שמות הסודות

שמות בלבד, בלי ערכים. הרשימה המלאה לכל פונקציה נמצאת בטבלה בחלק האנגלי. הסודות שמורים ב-Supabase ← Edge Functions ← Secrets.

### 4. בדיקות

- `sh tools/test.sh` מריץ את כל הבדיקות. לא מעלים כלום כשבדיקה נכשלת.
- בדיקת המהירות והנגישות (speed.yml) רצה על כל בקשת שינוי: מודדת את הדפים בטלפון איטי ובודקת נגישות בכל מסך. היא נכשלת מתחת לרף שב-tools/perf/summary.mjs.
- `sh tools/smoke.sh next` הוא בדיקה אחרי העלאה. הוא רק קורא, ולא שולח מיילים.
- `sh tools/sync-engine.sh` מריצים אחרי כל שינוי במנוע.

### 5. גרסת בדיקה מול גרסה חיה

- `main` הוא האתר החי. `integration` הוא ענף הבדיקה.
- לכל פונקציה, חוץ מ-`brief`, יש גרסת בדיקה שהשם שלה נגמר ב-`-next`.
- **שימו לב:** מסד הנתונים והסודות משותפים לבדיקה ולאתר החי. כשמגדירים את `MAIL_FROM` לכתובת מאומתת, ההרשמה נפתחת מיד לכולם.
- שום דבר לא עולה לאתר החי בלי אישור של נועם.

### 6. העלאה

הפרטים בסעיף 6 בחלק האנגלי.

- כל פונקציה עולה כקובץ קטן אחד, שמייבא את הקוד מהמאגר בגרסה קבועה (sha מלא). `tools/launch/slim.mjs` כותב אותו ובודק אותו.
- אחרי כל העלאה בודקים:
  - שהקובץ שעלה מצביע על אותה גרסה;
  - את `?health=1`;
  - את חותמת הגרסה;
  - שאין שגיאות ביומנים.
- האתר עולה לאוויר כשממזגים את הגרסה הקפואה לתוך `main` עם `--no-ff`.

### חזרה לגרסה קודמת

סעיף 6a בחלק האנגלי מסביר איך חוזרים אחורה בכל חלק:
- באתר: `git revert -m 1` של המיזוג, ולא force-push.
- בפונקציות: הקובץ הקודם, ששמור ליד תוכנית הגרסה בתיקיית הפרויקט ולא במאגר הציבורי.
- במסד הנתונים: שורת הביטול שבכל קובץ שינוי.

### 7. עלייה לאוויר

האפליקציה באוויר מ-26.12. כל שינוי מאז עולה כגרסה:
1. הקפאה.
2. בדיקה מלאה של הקוד.
3. מעבר של צוות חוויית המשתמש.
4. אישור של נועם במילים.
5. הפונקציות שהשתנו, ואז האתר, ובדיקה בין צעד לצעד.

מה שעוד מחכה הוא רשימת יום הדומיין, בתיקיית הפרויקט. היא מתחילה ברגע שהדומיין של קיסר מאומת לשליחת מיילים.

### 8. מה עוד פתוח

הרשימה המלאה, עם האחראי על כל פריט, נמצאת בטבלה בחלק האנגלי. אלה הפריטים העיקריים:

- שלוש רשומות DNS מקיסר, ואחריהן רשימת יום הדומיין.
- הפרטים שחסרים בהודעת הפרטיות ובהצהרת הנגישות: כתובת, מייל לפניות, זמן שמירה ורכז נגישות.
- גיבוי יומי: שני סודות ב-GitHub.
- קוד ניהול חדש, וגם `MONITOR_ADMIN_CODE`.
- לכבות ב-Supabase פתיחת חשבונות ריקים.
- התראת תקציב ב-Google, ומפתח בתוכנית בתשלום.
- חיבור ל-CRM.
