# קיסר סטודיו · Caesar Studio

**עברית למטה · English below**

---

## עברית

האפליקציה של קיסר אירועים: הלקוח מצלם את המקום, עונה על כמה שאלות בצ'אט, ומקבל הדמיה ורשימת ריהוט לשליחה לנציג.
האתר סטטי, בלי שלב בנייה ובלי חבילות להתקנה. הקוד בצד השרת רץ כפונקציות ב-Supabase.

### מה יש בכל תיקייה

| תיקייה / קובץ | מה יש שם |
|---|---|
| `index.html` | האפליקציה ללקוח. נשאר בשורש כי זו כתובת האתר |
| `admin.html` | המשרד האחורי: שימוש, הזמנות, קטלוג (בלי מחירים ובלי לשונית עלויות מ-22.12) |
| `brief.html` | שאלון הכמויות למנכ"ל (קישור עם מפתח סודי). הנציג רואה מפרטים במייל ובדף הניהול |
| `accessibility.html` | הצהרת הנגישות (טיוטה, עם ריקים לקיסר). מקושרת מהודעת הפרטיות |
| `engine/` | מנוע הכמויות והכללים שלו (`rules.json`, `catalog.json`), וקטלוג האתר של קיסר (`site-catalog.json`, 972 פריטים, נבנה מ-`engine/site/`) |
| `spec/` | דף המפרט, ההורדה ושליחת ההזמנה לנציג |
| `viz/` | ההדמיה, תוכנית ההושבה ומודלי התלת־ממד |
| `chat/` | הצ'אט: `words.js` מבין מה הלקוח כתב, `questions.js` השאלות הקבועות, `chat.js` השיחה עצמה |
| `ui/` | העיצוב (`ui.css`), וחלון כל הציוד של קיסר (`catalog.js`, `catalog.css`) |
| `security/` | בדיקת "אני לא רובוט" במסך ההרשמה (`human-check.js`, כבויה עד שמכניסים מפתח) |
| `assets/` | תמונות המוצרים, האייקונים ותמונות הדפים |
| `supabase/functions/` | הקוד שרץ בשרת: `api`, `advise`, `visualize`, `pano`, `admin`, `brief` |
| `supabase/migrations/`, `supabase/sql/` | שינויים במסד הנתונים |
| `tests/` | כל הבדיקות |
| `tools/` | `test.sh`, `smoke.sh` (בדיקה אחרי העלאה), התסריט של יום ההשקה (`launch/`), הגיבוי (`backup.mjs`) ודפי עזר למפתחים |
| `.github/workflows/` | הבדיקות האוטומטיות, הניטור כל 15 דקות, הגיבוי והמחיקה הלילית |
| `caesar/chat-test/` | דוחות הבדיקה של צוות הצ'אט (טקסט בלבד, לא קוד) |
| `docs/` | החוזה בין הצוותים (`contract.md`), מבנה התיקיות (`structure.md`) |

כל הקבצים כבר בתיקיות האלה. המפה המלאה נמצאת ב-`docs/handover.md`, סעיף 1a.

מפתח שמקבל את הפרויקט מתחיל ב-`docs/handover.md`: איך החלקים מתחברים, מפה של כל תיקייה וכל קובץ בשרת, מסד הנתונים, שמות הסודות, בדיקות, העלאה, חזרה לגרסה קודמת ומה עוד פתוח.

### להריץ הכול במחשב שלך

צריך git ו-Node בגרסה 22.6 ומעלה. אין שלב בנייה ואין חבילות להתקנה.

1. **בדיקות:** `sh tools/test.sh` (כל הבדיקות, בלי רשת ובלי עלות). `sh tools/tsc.sh` בודק את הטיפוסים של פונקציות השרת.
2. **האפליקציה במצב דמו:** `node tools/perf/serve.mjs 8080` (או `python3 -m http.server 8080`) בשורש, ואז `http://localhost:8080/`. בכתובת מקומית האפליקציה רצה בדמו: היא לא פונה לשרת ולא שומרת כלום.
3. **האפליקציה מול גרסאות הבדיקה:** `http://localhost:8080/?live=1&api=api-next&vizfn=visualize-next&chatfn=advise-next`. **חשוב:** `live=1` בלי שלושת הפרמטרים האחרים פונה לפונקציות החיות.
4. **עמוד הניהול:** `http://localhost:8080/admin.html?admin=admin-next`, עם קוד הניהול. גרסת הבדיקה מראה רק מפרטי בדיקה ולא מוחקת כלום.
5. **מסכים בלי לעבור את כל הדרך:** הדפים ב-`tools/preview/` (מסכי הטלפון, המצבים, הצ'אט לבד, המיילים ב-`tools/preview/mail/`).
6. **כל הזרימה בדפדפן אמיתי:** `tools/e2e/README.md` (Playwright, כל הבקשות לשרת מזויפות).
7. **העלאת גרסת בדיקה (`-next`):** הסעיף "למפתח אנושי" למטה, צעד 3. גרסה חיה רק באישור של נועם.

הקבצים `api-launch.md` ו-`chat-launch.md` שמוזכרים כאן נמצאים בתיקייה המשותפת של הפרויקט (`caesar/`), לא ב-git; מפתח חדש מבקש אותם מנועם. כל מה שצריך כדי להעלות גרסה נמצא עכשיו ב-`docs/`; הקובץ `go-live-runbook.md` שבתיקייה ההיא לא מעודכן ונשמר להיסטוריה.

### איך מריצים את הבדיקות

```
sh tools/test.sh
```

צריך Node בגרסה 22.6 ומעלה. לא מותקן כלום. אם בדיקה נכשלת מופיע "some tests failed: do not push", ואז לא מעלים.

### אתר בדיקה מול אתר חי

- **`main` = האתר החי** (GitHub Pages, caesar-events.github.io). שום דבר לא נכנס ל-`main` בלי אישור של נועם.
- **`integration` = ענף הבדיקה המשותף.** כל צוות עובד בענף משלו ופותח בקשת שינוי לתוכו. צוות המנוע ממזג.
- כל גרסה אפשר לפתוח בטלפון דרך `https://raw.githack.com/caesar-events/caesar-events.github.io/<commit>/index.html`. בכתובת כזו האפליקציה רצה במצב דמו ולא שומרת כלום.
- כל פונקציה בשרת קיימת פעמיים: גרסת בדיקה עם `-next` בסוף (`api-next`, `advise-next`, `visualize-next`, `pano-next`, `admin-next`) והגרסה החיה בלי הסיומת. מפעילים את גרסת הבדיקה מהאתר עם `?api=api-next`, `?chatfn=advise-next`, `?vizfn=visualize-next`, ואת עמוד הניהול עם `?admin=admin-next`.
- קישור הבדיקה המשותף, עם כל גרסאות הבדיקה: `https://raw.githack.com/caesar-events/caesar-events.github.io/<commit>/index.html?live=1&api=api-next&vizfn=visualize-next&chatfn=advise-next`. בלי `chatfn=advise-next` השיחה פונה לשרת השיחה החי.
- מעלים קודם לגרסת הבדיקה, ולגרסה החיה רק באישור של נועם. איך גרסה עולה לאוויר: `docs/first-day.md` סעיף 6c.
- **חשוב:** בלי הסוד `TEST_EMAILS_NEXT`, ‏`api-next` שולח מייל רק לכתובת בדיקה מובנית, שריקה ב-git ‏(`TEST_FALLBACK`). הפרטים ב-`api-launch.md`.
- הקוד של הפונקציות `admin` ו-`brief` נמצא ב-`supabase/functions/`, כפי שהוא רץ היום.

### למפתח אנושי: מאיפה מתחילים

1. **בדיקות:** `sh tools/test.sh` (או `npm test`). לא מעלים כלום כשבדיקה נכשלת.
2. **איפה כל נושא:**
   - כמה ציוד לכל אירוע: `engine/rules.json`. רשימת המוצרים: `engine/catalog.json`. אחרי שינוי בתיקייה `engine/` מריצים `sh tools/sync-engine.sh`, כי השרת מחזיק עותק שלה.
   - שאלות הצ'אט: `chat/questions.js`. העיצוב: `ui/ui.css`. המפרט והשליחה לנציג: `spec/` ו-`supabase/functions/api/`.
   - כל פונקציה בשרת בתיקייה משלה: `supabase/functions/<שם>/`. המפה המלאה: `docs/handover.md`, סעיף 1b.
3. **העלאת גרסת בדיקה (`-next`):** מאז 26.12 כל פונקציה מועלית כעטיפה של שורה אחת שננעלת על commit, גם בלי מחשב. `node tools/launch/slim.mjs api --commit <sha> --out /tmp/api-wrap --check` כותב אותה ובודק כל קובץ; מעלים אותה בשם `api-next` בלי בדיקת JWT. הצעדים והבדיקות אחרי העלאה: `docs/handover.md` סעיף 6. הדרך הישנה עדיין עובדת ממחשב:
   ```
   npx supabase login
   t=$(mktemp -d) && mkdir -p "$t/supabase/functions" && cp -r supabase/functions/api "$t/supabase/functions/api-next"
   (cd "$t" && npx supabase functions deploy api-next --project-ref kizbawgcjjyhyvwvudgg --no-verify-jwt)
   ```
   מחליפים את `api` בשם הפונקציה. לא מעלים בזמן שמישהו בודק על גרסת הבדיקה. בלי הסוד `TEST_EMAILS_NEXT`, ‏`api-next` שולח מייל רק לכתובת בדיקה מובנית, שריקה ב-git ‏(`TEST_FALLBACK`, ‏`api-launch.md`).
4. **אחרי כל העלאה:** `sh tools/smoke.sh next` (או `live`). הבדיקה רק קוראת: אין בה POST, והיא לא שולחת מיילים.
5. **לאוויר:** רק באישור של נועם, גרסה אחת בכל פעם: `docs/first-day.md` סעיף 6c (חמשת הצעדים) ו-`docs/handover.md` סעיפים 6a ו-7 (חזרה לאחור, והסדר ביום שמחברים את דומיין המייל של קיסר).

### איפה הסודות (שמות בלבד, אין כאן ערכים)

הסודות שמורים ב-Supabase ← Edge Functions ← Secrets, ולא בקוד.

- משותפים: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (גם מפתח החתימה של כרטיס הכניסה), `GEMINI_API_KEY`, `GEMINI_TEXT_MODEL`, `GEMINI_IMAGE_MODEL`, `GEMINI_IMAGE_SIZE`, `VISUALIZE_PROVIDER`, `SEAT_CHECK`, `ADMIN_CODE`
- גרסאות הבדיקה: `MAIL_FROM_NEXT`, `REP_EMAIL_NEXT`, `RESEND_API_KEY_NEXT`, `TEST_EMAILS_NEXT`, `CRM_WEBHOOK_URL_NEXT`
- האתר החי: `MAIL_FROM`, `REP_EMAIL`. **אזהרה:** הסודות של האתר החי משותפים לאתר הישן. אם מגדירים את `MAIL_FROM`, האתר הישן יתחיל לשלוח מיילים ללקוחות אמיתיים. לא נוגעים בהם בלי אישור של נועם.

---

## English

The Caesar Events app: the customer photographs the venue, answers a short chat, and gets a picture of the furnished event and a furniture list to send to a rep.
Static site, no build step, no dependencies. Server code runs as Supabase Edge Functions.

### What each folder is

| Folder / file | What's there |
|---|---|
| `index.html` | the customer app; stays at the root because it is the site address |
| `admin.html` | back office: usage, orders, catalog (no prices and no costs tab since 22.12) |
| `brief.html` | the CEO's quantity questionnaire (a link with a secret key). Reps see specs in their email and on the admin page |
| `accessibility.html` | the accessibility statement (draft, with blanks for Caesar), linked from the privacy notice. `docs/data-map.md` lists where personal data lives |
| `engine/` | quantity engine and its data (`rules.json`, `catalog.json`), and Caesar's site catalog (`site-catalog.json`, 972 pieces, built from `engine/site/`) |
| `spec/` | spec page, download, sending the order to the rep |
| `viz/` | visualization, seat plan, 3D models |
| `chat/` | the chat: `words.js` reads what the customer typed, `questions.js` holds the fixed questions, `chat.js` runs the conversation |
| `ui/` | styles (`ui.css`), and the whole-catalog sheet (`catalog.js`, `catalog.css`) |
| `security/` | the human check on the sign-up screen (`human-check.js`, off until a key is set) |
| `assets/` | product pictures, icons, page images |
| `supabase/functions/` | server code: `api`, `advise`, `visualize`, `pano`, `admin`, `brief` |
| `supabase/migrations/`, `supabase/sql/` | database changes |
| `tests/` | all tests |
| `tools/` | `test.sh`, `smoke.sh` (post-deploy check), the launch-day script (`launch/`), the backup (`backup.mjs`) and developer helper pages |
| `.github/workflows/` | CI tests, the 15-minute monitor, the backup and the nightly deletion job |
| `caesar/chat-test/` | the chat team's test reports (text only, no code) |
| `docs/` | team contract (`contract.md`), folder plan (`structure.md`) |

Every file is already in these folders; the full map is in `docs/handover.md`, section 1a.

A developer taking this over starts with `docs/handover.md`: how the parts fit, a map of every folder and server file, the database, secret names, tests, deploying, rollbacks and what is still open.

### Run everything on your own computer

You need git and Node 22.6+. There is no build step and nothing to install.

1. **Tests:** `sh tools/test.sh` (every test, no network, no cost). `sh tools/tsc.sh` type-checks the server functions.
2. **The app in demo mode:** `node tools/perf/serve.mjs 8080` (or `python3 -m http.server 8080`) at the repo root, then `http://localhost:8080/`. On a local address the app runs as a demo: it calls no server and saves nothing.
3. **The app against the test copies:** `http://localhost:8080/?live=1&api=api-next&vizfn=visualize-next&chatfn=advise-next`. **Important:** `live=1` without the other three parameters calls the live functions.
4. **The back office:** `http://localhost:8080/admin.html?admin=admin-next`, with the admin code. The test copy shows test specs only and deletes nothing.
5. **Screens without the whole flow:** the pages in `tools/preview/` (phone frames, states, the chat alone, the mails in `tools/preview/mail/`).
6. **The whole flow in a real browser:** `tools/e2e/README.md` (Playwright, every server request faked).
7. **Deploying a test copy (`-next`):** "For a human developer" below, step 3. The live copy only with Noam's yes.

`api-launch.md` and `chat-launch.md`, named in this file, live in the project's shared folder (`caesar/`), not in git; a new developer asks Noam for them. Everything needed to release is in `docs/` now; `go-live-runbook.md` in that folder is out of date and kept for its history.

### Running the tests

```
sh tools/test.sh
```

Needs Node 22.6+, installs nothing. `npm test` runs the same. On any failure it prints "some tests failed: do not push".

### House style

`.editorconfig` sets it for editors and `tests/tidy.test.mjs` checks it: UTF-8, LF line ends, two-space indent, no spaces at line ends, a newline at the end of every file. No formatter is run on purpose. `index.html` keeps its long one-line functions, and reformatting them would make every open pull request conflict. Match the layout of the file you are editing. The server functions are type-checked (`sh tools/tsc.sh`, 0 errors each). `.gitignore` keeps `node_modules/` and backup files (`*.ceb`) out of the repo.

### Test vs live

- **`main` is the live site** (GitHub Pages, caesar-events.github.io). Nothing goes to `main` without Noam's yes.
- **`integration` is the shared test branch.** Each team works on its own branch and opens a PR into it; the engine team merges.
- Any commit can be opened on a phone at `https://raw.githack.com/caesar-events/caesar-events.github.io/<commit>/index.html`. There the app runs in demo mode and saves nothing.
- Every function exists twice: a test copy ending in `-next` (`api-next`, `advise-next`, `visualize-next`, `pano-next`, `admin-next`) and the live one without it. The site uses the test copy with `?api=api-next`, `?chatfn=advise-next`, `?vizfn=visualize-next`; the back office with `?admin=admin-next`.
- Joint test link, with every test copy: `https://raw.githack.com/caesar-events/caesar-events.github.io/<commit>/index.html?live=1&api=api-next&vizfn=visualize-next&chatfn=advise-next`. Without `chatfn=advise-next` the chat calls the live advise.
- Deploy to the test copy first; the live copy only on Noam's yes. How a release goes live: `docs/first-day.md` §6c.
- **Important:** without the `TEST_EMAILS_NEXT` secret, `api-next` mails only a built-in test address that is empty in git (`TEST_FALLBACK`). Details in `api-launch.md`.
- The code of the `admin` and `brief` functions is in `supabase/functions/`, as it runs today.

### For a human developer: where to start

1. **Tests:** `sh tools/test.sh` (or `npm test`). Never push when one fails.
2. **Where each subject lives:**
   - How much equipment each event gets: `engine/rules.json`. The product list: `engine/catalog.json`. After any change in `engine/`, run `sh tools/sync-engine.sh`, because the server keeps its own copy.
   - Chat questions: `chat/questions.js`. Styles: `ui/ui.css`. Spec and sending it to the rep: `spec/` and `supabase/functions/api/`.
   - Each server function has its own folder, `supabase/functions/<name>/`. The full map is in `docs/handover.md`, section 1b.
3. **Deploying a test copy (`-next`):** since 26.12 each function is deployed as a one-line wrapper pinned to a commit, from the browser or with no computer at all. `node tools/launch/slim.mjs api --commit <sha> --out /tmp/api-wrap --check` writes it and checks every pinned file; deploy that wrapper as `api-next` with JWT verification off. The steps and the checks after a deploy are in `docs/handover.md` §6. The old way still works from a computer:
   ```
   npx supabase login
   t=$(mktemp -d) && mkdir -p "$t/supabase/functions" && cp -r supabase/functions/api "$t/supabase/functions/api-next"
   (cd "$t" && npx supabase functions deploy api-next --project-ref kizbawgcjjyhyvwvudgg --no-verify-jwt)
   ```
   Replace `api` with the function's name. Don't deploy while someone is testing on the test copy. If `api-next` has no `TEST_EMAILS_NEXT` secret, it mails only its built-in test address, which is empty in git (`TEST_FALLBACK`, `api-launch.md`).
4. **After every deploy:** `sh tools/smoke.sh next` (or `live`). It only reads: no POST, no email.
5. **Going live:** only with Noam's yes, one release at a time: `docs/first-day.md` §6c (the five steps) and `docs/handover.md` §6a and §7 (undo, and the order on the day Caesar's mail domain is connected).

### Where the secrets are (names only, no values here)

Secrets live in Supabase → Edge Functions → Secrets, never in the code.

- Shared: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (also the sign-up ticket's signing key), `GEMINI_API_KEY`, `GEMINI_TEXT_MODEL`, `GEMINI_IMAGE_MODEL`, `GEMINI_IMAGE_SIZE`, `VISUALIZE_PROVIDER`, `SEAT_CHECK`, `ADMIN_CODE`
- Test copies: `MAIL_FROM_NEXT`, `REP_EMAIL_NEXT`, `RESEND_API_KEY_NEXT`, `TEST_EMAILS_NEXT`, `CRM_WEBHOOK_URL_NEXT`
- Live: `MAIL_FROM`, `REP_EMAIL`. **Warning:** live secrets are shared with the old live site; setting `MAIL_FROM` makes the old site start emailing real customers. Don't touch them without Noam's yes.
