# העברה למפתח · Developer handover

**עברית למטה · English below**

Written by the code team on 11.12.2026 for a developer who picks this up without having been part of the work.
Secret names only, never values. Folder by folder detail is in `README.md` and `docs/structure.md`; the team contract (the data the engine, chat, spec and visualization pass to each other) is in `docs/contract.md`.

---

## English

### 1. How the parts fit (one page)

```
 Phone browser
 ┌──────────────────────────────────────────────────────────────────────────────┐
 │ index.html (customer app, GitHub Pages)                                      │
 │   chat/      words.js · questions.js · chat.js   (the conversation)          │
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

### 2. Database and storage

| Table | Written by | What it holds |
|---|---|---|
| `profiles` | api | one row per signed-up customer: email, phone, `verified` |
| `email_codes` | api | hashed sign-in codes, 10-minute life |
| `events` | api, advise | usage counters (chat turns and the like), used for daily caps |
| `orders` | api | each order sent to a rep |
| `spec_deliveries` | api | every delivery attempt (rep email, customer email, CRM) |
| `visualizations` | visualize, pano | usage log for picture caps |
| `products` | admin | the catalog the page reads (anon can read active rows only) |
| `admins` | (by hand) | who may use the admin page |
| `brief`, `brief_log` | brief | the CEO questionnaire answers and their history |

Database functions: `admin_stats`, `admin_costs` (admin page), `brief_patch`, `brief_keep` (questionnaire), `is_admin`. None can be called by anonymous users.
Buckets: `viz` (generated pictures, private), `brief` (questionnaire files, private), `products` (product pictures, public).
Migrations: `supabase/migrations/`. One-off SQL: `supabase/sql/`.

### 3. Secret names each function reads

Set in Supabase → Edge Functions → Secrets. `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided by Supabase to every function.

| Function | Secrets |
|---|---|
| api | `ADMIN_CODE`, `MAIL_FROM`, `REP_EMAIL`, `RESEND_API_KEY`, `CRM_WEBHOOK_URL`, `CRM_WEBHOOK_KEY`; the test copy reads `MAIL_FROM_NEXT`, `REP_EMAIL_NEXT`, `RESEND_API_KEY_NEXT`, `TEST_EMAILS_NEXT`, `CRM_WEBHOOK_URL_NEXT` instead |
| advise | `GEMINI_API_KEY`, `GEMINI_TEXT_MODEL` |
| visualize | `GEMINI_API_KEY`, `GEMINI_IMAGE_MODEL`, `GEMINI_IMAGE_SIZE`, `VISUALIZE_PROVIDER`, `SEAT_CHECK` |
| pano | `GEMINI_API_KEY`, `GEMINI_IMAGE_MODEL` |
| admin | `ADMIN_CODE` |
| brief | (only the two Supabase ones) |

The service key also signs the sign-up tickets (`*/ticket.ts`), so rotating it signs every customer out.

### 4. Tests

```
sh tools/test.sh          # or: npm test. Node 22.6+, installs nothing
sh tools/smoke.sh next    # after a deploy: read-only check of the -next functions and site files (or: live)
sh tools/sync-engine.sh   # after any change in engine/: copies it into supabase/functions/api/engine
```

Never push when `test.sh` prints "some tests failed". `tests/security-guards.test.js` fails if a security fix is undone; `tests/csp.test.js` fails if a page loads an outside script or talks to an address its security policy doesn't list.

### 5. Test copies (-next) and live

- **Site:** `main` is live (GitHub Pages, caesar-events.github.io). `integration` is the shared test branch; teams open PRs into it and the engine team merges. Any commit can be opened at `https://raw.githack.com/caesar-events/caesar-events.github.io/<commit>/index.html` (demo), or with `?live=1&api=api-next&vizfn=visualize-next&chatfn=advise-next` against the test functions.
- **Functions:** `api`, `advise`, `visualize`, `pano` each exist twice: the test copy (`-next`) and the live one. `admin` and `brief` exist only live.
- **Shared:** live and test share one database and one set of secrets. Only the `-next` functions and the `_NEXT` secrets are separate. The test copies keep their own counters and mail only test addresses.
- **Warning:** the old live site reads the same secrets. Setting `MAIL_FROM` makes it start emailing real customers.
- **Rule:** nothing reaches `main`, a live function or a live secret without Noam's yes.

### 6. Deploying

A function is deployed by its folder name, so a test copy is deployed from a copy of the folder under the `-next` name:

```
npx supabase login
t=$(mktemp -d) && mkdir -p "$t/supabase/functions" && cp -r supabase/functions/api "$t/supabase/functions/api-next"
(cd "$t" && npx supabase functions deploy api-next --project-ref kizbawgcjjyhyvwvudgg --no-verify-jwt)
sh tools/smoke.sh next
```

Replace `api` with the function's name. The deployed `api-next` carries a built-in test address that is not in git (it stays empty here on purpose); it has to be added again on every `api-next` deploy. The live names are deployed the same way without `-next`, on launch day only.
The site goes live by merging the chosen `integration` commit into `main`; GitHub Pages serves it within minutes.

### 7. Going live

The step-by-step launch plan, with the order of steps, the checks after each and a saved rollback for each, is the go-live runbook: `caesar/go-live-runbook.md` in the project folder (ask Noam for it). In short: mail settings → api → visualize and pano → advise → admin → site, each checked with `tools/smoke.sh live` before the next.

### 8. Known open items

| Item | Owner |
|---|---|
| A real rep email address, and the sending domain verified in Resend | Noam, with Caesar |
| The privacy notice blanks (how long data is kept, contact email, marketing) | Caesar, through Noam |
| The Google AI key on a paid plan, so customer photos aren't used by Google | Noam |
| A long random `ADMIN_CODE` before launch | Noam |
| Set `LEGACY_BEFORE` to the go-live hour in `api/index.ts` and `admin/viz.ts` | spec team, launch day |
| Run the products SQL together with the go-live merge | engine team, Noam's yes |
| A separate ticket signing secret (`TICKET_SECRET`), after launch | spec team |
| Connect the CRM, or decide on a rep inbox | Noam, with Caesar's programmer |
| Move the inline `onclick` handlers into script files, so the policy can drop `'unsafe-inline'` | UI team, after launch |
| Delete the unused `models.js` and `before.jpg` | Noam's yes |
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

### 2. מסד הנתונים והאחסון

הטבלאות, הפונקציות במסד ושלושת המאגרים (`viz` ו-`brief` פרטיים, `products` ציבורי) מפורטים בטבלה בחלק האנגלי. בכל טבלה יש הגנת שורות (RLS), ומשתמש אנונימי יכול לקרוא רק מוצרים פעילים.

### 3. שמות הסודות

שמות בלבד, בלי ערכים. הרשימה המלאה לכל פונקציה נמצאת בטבלה בחלק האנגלי. הסודות שמורים ב-Supabase ← Edge Functions ← Secrets.

### 4. בדיקות

- `sh tools/test.sh` מריץ את כל הבדיקות. לא מעלים כלום כשבדיקה נכשלת.
- `sh tools/smoke.sh next` הוא בדיקה אחרי העלאה. הוא רק קורא, ולא שולח מיילים.
- `sh tools/sync-engine.sh` מריצים אחרי כל שינוי במנוע.

### 5. גרסת בדיקה מול גרסה חיה

- `main` הוא האתר החי. `integration` הוא ענף הבדיקה.
- לכל פונקציה, חוץ מ-`admin` ו-`brief`, יש גרסת בדיקה שהשם שלה נגמר ב-`-next`.
- **שימו לב:** מסד הנתונים והסודות משותפים לבדיקה ולאתר החי. אם מגדירים את `MAIL_FROM`, גם האתר הישן יתחיל לשלוח מיילים ללקוחות אמיתיים.
- שום דבר לא עולה לאתר החי בלי אישור של נועם.

### 6. העלאה

הפקודות נמצאות בסעיף 6 בחלק האנגלי.

- מעלים קודם את גרסת הבדיקה, ומריצים אחריה את `smoke.sh`.
- ב-`api-next` יש כתובת בדיקה שלא שמורה ב-git. צריך להוסיף אותה מחדש בכל העלאה.
- האתר עולה לאוויר כשממזגים את `integration` לתוך `main`.

### 7. עלייה לאוויר

התוכנית המלאה, צעד אחרי צעד, נמצאת ב-`caesar/go-live-runbook.md` בתיקיית הפרויקט (מבקשים מנועם). יש בה בדיקה אחרי כל צעד, ולכל צעד שמורה גרסה קודמת לחזרה מהירה.

### 8. מה עוד פתוח

הרשימה המלאה, עם האחראי על כל פריט, נמצאת בטבלה בחלק האנגלי. אלה הפריטים העיקריים:

- כתובת מייל של נציג אמיתי, ואישור הדומיין לשליחה.
- להשלים את החסר בהודעת הפרטיות.
- מפתח Google בתוכנית בתשלום.
- קוד ניהול ארוך.
- חיבור ל-CRM.
