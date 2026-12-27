# Launch-day monitoring

**בקצרה:** אחרי העלייה לאוויר נדע על תקלה לפני שלקוח מתלונן. כל מסך של הלקוח מדווח על שגיאות, לכל שרת יש בדיקת תקינות, ובדיקה אוטומטית רצה כל רבע שעה ושולחת התראה כשמשהו לא תקין.

Three parts. All three only read, and none of them mails a customer.

## 1. The customer screens report errors
`index.html` (the reporter is the first inline script after the home screen, so it also catches errors in the app's own scripts) sends these as a usage event through the api's `event` action:

| Kind (`k`) | When |
|---|---|
| `js` | a script error |
| `promise` | a promise that failed with nothing to catch it (a cancelled request is ignored) |
| `server` | one of our functions, or the product list, answered 5xx |
| `timeout` / `network` | one of those calls timed out or got no answer while the phone was online |

- **What it doesn't do:** it runs only on the hosted app (the live hosts, or `?live=1`), at most 5 reports a visit, each one once. Emails, long numbers and web addresses are blanked before sending. It sends the screen name and where the error happened, never what the customer typed.
- **Where it goes:** rows in the existing `events` table. The name is `client_error`, or `client_error_next` from a page using `?api=api-next`, so tests never show up as live. Error reports have their own allowance, apart from the other usage events: 30 an hour from one caller and 60 a minute from everyone. So a flood of usage events can't hide them, and a storm of errors keeps a sample of 60 a minute without stopping the usage counts. The rows age out with other usage events (retention migration).
- **Tests:** `tests/error-report.test.js`.

## 1b. The functions report their own failures
A failure the phone never sees is kept too: a crash that answered 500, a picture or 360° view that wasn't stored, the image model failing, or the chat's model failing so the chat fell back to its own rules. `fnError` in each function's `health.ts` writes it.

- **Where it goes:** a row in `events` named `fn_error`, or `fn_error_next` from a `-next` copy. Its fields are the function, the place in the code and the error's first 160 characters, with emails, long numbers and web addresses blanked. It never includes the request or anything the customer typed.
- **Limits:** at most 20 a minute from one running copy. It never throws. A photo that the model refuses is the customer's problem, not ours, so it isn't counted. The app can't post these names through `event`.
- **Where to see it:** the back office's `health_report` lists them as `server_errors`, grouped with the most frequent first. `tools/monitor.mjs` fails when there are more than `MONITOR_MAX_FN_ERRORS` (default 5) in the window. A failure that only says the model was overloaded or slow (429, 503, 504, a timeout) is marked `busy`: it is listed and counted apart (`server_errors.busy`), and doesn't count toward that limit, because on a busy day the image model can be slow for an hour without anything of ours being broken. Supabase keeps the function logs for only a short time, so these rows are the record that lasts.
- **Tests:** `tests/fn-errors.test.mts` forces crashes on the fake database.

## 2. Every function has a health check
`GET <function>?health=1` on api, advise, visualize, pano, admin and place-check (and their `-next` copies) answers. tools/monitor.mjs asks all six; place-check reads "not deployed yet" on a 404 until its first deploy takes it out of `NOT_YET`:

```json
{"ok":true,"fn":"api","db":true,"ms":41,"keys":{"mail":true,"from":true,"rep":true,"crm":false},"missing":[]}
```

- `db` says whether the database answers. `keys` says which settings are set: yes or no, never a value. `missing` lists the ones the function can't work without. Those are: api, the mail key and a rep address; advise, visualize and pano, the image or text model; admin, the admin code; place-check, the service key.
- **Status:** 200 when ok, 503 otherwise. It calls no paid service.
- **Code:** each folder holds the same `health.ts` (each function is deployed alone). `tests/health.test.mts` checks that the copies match and how each function answers.

## 3. The monitor
- `node tools/monitor.mjs next|live` asks all five health checks. With `ADMIN_CODE` set, it also asks the back office for `health_report`: the screens' errors grouped (most first), specs that failed to reach the rep, the customer or the CRM, and how many specs came in. The test copy (`admin-next`) counts only test errors and test specs.
- **When it fails (exit 1):** a function is unhealthy, a spec never reached the rep, the customer or the CRM (a failed try that a later try delivered is only reported), the mail plan's sending limit was reached, a sign-up code mail failed on our side (the plan's limit, our key or sender, or the mail service down after a retry; a code refused for the customer's own address is only reported), one of the last 5 rep mails bounced or was marked as spam (looked up in Resend, read-only, at least 10 minutes after sending), or there are more than `MONITOR_MAX_ERRORS` (default 10) screen errors in `MONITOR_HOURS` (default 1).
- **Schedule:** `.github/workflows/monitor.yml` runs it every 15 minutes. GitHub runs scheduled workflows only from the default branch, so the schedule starts when integration is merged to main at go-live. A failed run is the alert, in two ways. GitHub emails the account that last changed the workflow's schedule, which may be no one who reads it. And the run opens one issue labelled `monitor-alert` in the repository's Issues tab (the title "הבדיקה האוטומטית נכשלה", the time and the run's link, nothing else, since the repository is public), so everyone who watches the repository gets an email. While that issue stays open, each new failure adds a comment at most once an hour. Close the issue once the problem is fixed. On launch day, check that Noam watches the repository (Watch, then All activity).
- **On a pull request** that touches the monitor, it checks the test copies and only reports.
- **Setup at go-live** (runbook, monitoring step): the repository secret `MONITOR_ADMIN_CODE` (the live admin code). Optionally, the repository variable `MONITOR_TARGET` (`live`, the default), and `MONITOR_SWEEP=on` for the stuck-spec sweep below (off by default).
- **GitHub's own limit:** it pauses scheduled workflows in a repository with no activity for 60 days. A push or a manual run starts them again.

## Reading a report
- **A failed delivery:** open the back office's deliveries view and send the spec again.
- **Specs that never arrived:** the order is saved before any mail, so it is on the rep desk either way. After the next good order the server re-sends stuck rep mails from the last 48 hours by itself. With the repository variable `MONITOR_SWEEP=on`, the monitor also asks for that sweep every 15 minutes (api action `admin_sweep`, admin code): rep mail only, never the customer, at most 3 a run, tries at least 10 minutes old, paused for an hour after the mail plan's limit, never on the test copy. Send again from the back office for the rest. A second send never mails twice: each order and channel carries one Resend idempotency key (send-again from the back office uses a new one on purpose).
- **The sending limit:** Resend's free plan sends 100 mails a day and 3,000 a month. Mails fail until it resets (they are not retried in a loop); the rep still sees the orders on the desk. Upgrading the plan is a money decision.
- **Sign-up code mails failed:** customers can't sign up while this lasts; the app tells them to try again in a moment, not to check their address. The plan's limit: as above. Our key or sender: check `RESEND_API_KEY` and `MAIL_FROM`. Busy: Resend's status page; it clears by itself.
- **A rep mail bounced:** check the rep address (`REP_EMAIL`) and the rep's spam folder, then send again.
- **Many `server advise 502`:** the model or its key. The chat falls back to its own rules, but check the key and the plan.
- **`timeout visualize`:** picture making is slow or stuck. Check the function's logs in Supabase.
- **A new `js` error after a deploy:** it names the file and the line. Roll the site back if it blocks the flow (runbook, step 6 rollback).

## Checks on launch day, before the schedule exists
The "monitor" schedule and its Run button exist only once the workflow is on main (the last launch step). For steps 2 to 5,
use the "launch-check" workflow: make a branch named `launch-check` from the launch commit, write the check in
`.github/launch-check.txt` (for example `live api`), commit and push. The run under Actions does `tools/smoke.mjs` and
`tools/monitor.mjs` for that target, read-only. Deploy file lists for each function: `node tools/deploy-files.mjs <name>`.

## Pause switches (secrets that can only lower a daily cap)
For an incident (cost spike, abuse, a model misbehaving): a Supabase secret lowers a site-wide daily cap without a deploy. It takes effect on the next request, and removing the secret undoes it. Setting a live secret is a live change: Noam's yes.

| Secret (test copy: same name + `_NEXT`) | Read by | Code cap | `0` means |
|---|---|---|---|
| `PICTURES_PER_DAY` | visualize, pano | 500 a day (pictures and 360 views together) | no new pictures: the phone says "ההדמיות לא זמינות כרגע" and offers to go on to the spec without a picture. Pictures already made still open |
| `CHAT_PER_DAY` | advise | 1,500 model calls a day | no model calls: the chat goes on with its own short questions, and the spec still reaches the rep |

- Only a whole number counts, and the lower of it and the code cap is used. A typo, a negative number or a bigger number leaves the code cap, so the secret can never raise spending.
- A number above 0 is a site-wide cap for the last 24 hours, counted the same way as the code cap (e.g. `PICTURES_PER_DAY=100`).
- The answer is 429 with `error: "paused"` (`"daily limit"` / `"limit"` when a lowered cap is reached).
- Tests: tests/visualize-handler.test.mts, tests/advise-handler.test.mts, tests/advise-limit.test.mts and tests/health.test.mts (`capOf`).

## The cost watch, hourly in launch week
The back office's `health_report` also returns `usage`: counts for the last 24 hours, with live and test copy counted apart. They are pictures (including 360 views), pictures by the busiest customer, chat model calls, sign-up code mails, sign-ups, wrong back-office codes and all usage rows. The monitor prints them on every run. `tools/cost-watch.mjs` judges them against the alert lines of the cost watch (caesar/cost-watch.md) in the first run of each due hour, so an alert repeats at most once an hour, not every 15 minutes.

| Setting (repository variable or env) | Default | Meaning |
|---|---|---|
| `MONITOR_COST_EVERY_HOURS` | 1 | hourly for launch week. **Set it to 24 after launch week**, which means once a day at 18:00 UTC (20:00 Israel) |
| `MONITOR_MAX_PICTURES`, `_CUSTOMER_PICTURES`, `_CHAT`, `_CODES`, `_ADMIN_FAILS`, `_EVENTS` | 150, 25, 400, 50, 4, 3000 | alert lines; raise them once real traffic is known |
| `MONITOR_COST_NOW=1` | set on a manual run | judge now |

It also alerts when there are 10+ code mails and fewer sign-ups than a third of them. All of it is read-only. Database and file-storage size aren't in it, because they need SQL: they stay in the daily query in cost-watch.md.
