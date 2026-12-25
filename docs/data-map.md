# Data map: where personal data lives

Draft from the code team, 13.12.2026. It isn't legal advice. It lists what the code stores today, so whoever answers privacy questions for Caesar Events, or picks up the code, can see every place a customer's data sits. The privacy notice customers see is `openPrivacy()` in `index.html`, and `tests/privacy-notice.test.js` keeps its periods tied to the code. When you add a table, column or outside service that holds personal data, add it here and in the notice.

**As of launch.** This describes the code on `integration`, as it goes live. Until then the live site runs older functions. The automatic deletions (the 1-day, 90-day and 13-month periods) start only when the nightly cleanup in `supabase/migrations/20261213_retention.sql` is switched on (runbook step 5c). The picture periods apply when the back office's picture cleanup is run. Until then nothing is deleted on its own, and the notice's periods must not go live before that switch.

**Who can read** uses four names:
- **Server**: the Supabase functions, using the service key. No page reads these tables directly.
- **Back office**: `admin.html`, through the `admin` function, for whoever has the admin code.
- **Dashboard**: whoever has a login to the Supabase project.
- **Customer**: only their own data, and only through the app.

Row-level security is on for every table. The only table a page reads directly is `products` (the public catalog). Pictures are in private storage buckets that only the server can read.

## Database (Supabase, eu-central-1, Frankfurt)

| Table | Personal fields | What it is | Who can read | Kept |
|---|---|---|---|---|
| Supabase Auth users | email, phone, `user_metadata.name` (optional name from sign-up) | The customer's account. The app creates it with the server key after the email code | Server, Dashboard | Until the customer asks to be deleted (back office "forget"); a general period is Caesar's to set |
| `profiles` | email, phone, verified | The same customer, for the app | Server; Back office (with each spec) | Same as above |
| `email_codes` | email, phone, the code (hashed) | A sign-up waiting for its code | Server | 1 day (`20261213_retention.sql`) |
| `orders` | address, event date, guests, area, free-text note (may hold anything the customer typed), lines, user_id | One sent spec | Server; Back office | Caesar's period, not set yet (the notice has a blank). Deleted with the customer on "forget" |
| `order_followups` (migration `20261212_order_followups.sql`, not run yet) | rep's handler name, callback date, rep note (300 characters) | The rep's follow-up on a spec | Server; Back office | Goes with its order (cascade) |
| `events` | session id, user_id, `source` (a keyed hash of the caller, never the IP), props (no email or phone; `code_sent` keeps only a hash of the email; the `order` event keeps the chat's answers, up to 40 short lines, with any email or phone number the customer typed blanked) | Usage and error counts, plus screen error reports with emails and long numbers blanked | Server; Back office (stats and health report) | 13 months |
| `visualizations` | `who` = user id (`deleted` once the customer is deleted) | One picture made, for the daily cap and costs | Server; Back office (costs) | 13 months |
| `spec_deliveries` | order_id; `detail` with any address replaced by `[address]` | Whether the rep mail, customer mail and CRM send worked | Server; Back office | 90 days |
| `brief`, `brief_log` | the CEO questionnaire answers; the link key is stored only as a hash | Caesar's own answers, not customers' | Server (`brief` function) | Until the project ends |
| `admins` | user_id | Unused today (0 rows) | Server | |
| `products` | none | The catalog | Everyone (active products), Back office edits | |

## Files (Supabase Storage, private buckets)

| Bucket | What | Who can read | Kept |
|---|---|---|---|
| `viz` | The emptied venue photo, event pictures, their small copies, the 360 view and the seating diagram, under `viz/<user id>/`. The customer's original photo goes to the model in the request and is never stored | Server; Back office and the rep mail through signed links that work for 30 days | Unsent spec: 30 days. Sent spec: 12 months for its own picture and diagram; earlier picture versions and the emptied photo: 30 days (back office sweep, `admin/sweep.ts`). Deleted with the customer on "forget" |
| `brief` | Files Caesar attached to the questionnaire | Server | Until the project ends |
| `products` | Catalog pictures | Public | |

## Outside the database

| Where | What goes there | Why | Kept |
|---|---|---|---|
| Google (Gemini API) | The venue photo, chat answers, the wish text | To make the pictures and the chat answers | Google's terms for the API plan. On the free plan Google may use it to improve its products, so the key must be on a paid plan (see the blank in the notice) |
| Resend (mail) | The rep mail and the customer mail: name, email, phone, address, the spec, picture links | To deliver the spec | The recipients' inboxes; Resend keeps send logs by its own terms |
| Caesar's CRM (webhook, when connected) | The spec as JSON (`docs/crm.md`), with email and phone | Caesar's own system | Caesar's CRM |
| Logs (Supabase function logs) | Error text from the functions. The chat function logs lengths and model names, not the customer's words | Fixing problems | Supabase's log retention |
| `deletion_log` | Account id, time, and "forget" or "expire". No email, phone or name | A restore deletes these customers again (`supabase/BACKUP.md`) | Server only | At least as long as the oldest backup (30 days) |
| Backups (`.github/workflows/backup.yml`, once its secrets are set) | Every table above, encrypted with BACKUP_KEY | Restoring after a failure | 30 days as a GitHub artifact |

## On the customer's phone

| Key | What | Kept |
|---|---|---|
| `localStorage ks_me` | email, phone, the signed ticket | Until "לא אתם? החלפת פרטים" or clearing site data; the ticket expires after 90 days |
| `localStorage ks_ev` | event details and chat answers, without the address | 7 days, or "להתחיל אירוע חדש" |
| `sessionStorage ks_ph`, `ks_s` | the photo and the progress | Until the tab closes |
| `sessionStorage ks_fn` | which funnel steps this visit already counted (step names only) | Until the tab closes |

## Requests to see, fix or delete

- **See or fix:** the back office shows a customer's specs, email and phone.
- **Delete:** the back office "forget a customer" action removes the account, the profile, their specs (with their delivery log and rep follow-up), every picture in their folder (all pages), any waiting sign-up code, their usage events, and the events their phone sent in the same sessions before they signed up. It asks for the customer's email to be typed again. It keeps the picture-count rows (`visualizations`) for the costs, with the account id replaced by `deleted` (`next:deleted` on a test copy, 24.12), a count-only record of the delete, and one `deletion_log` row (account id and time). `tests/forget-e2e.test.mts` checks all of this against the live foreign keys. A nightly backup made before the delete still holds the customer until it ages out (30 days). A restore deletes every customer in the deletion log again, the backup's own and the newer rows from live (`supabase/BACKUP.md`, "After a restore"), so a restore doesn't bring them back. The nightly keeping-period job writes the same row.
- **Not reached by delete:** mail already sent (the recipients' inboxes), the CRM copy, and backups until they age out after 30 days.
- **Who answers:** the person who answers requests and their email are Caesar's to name (a blank in the notice).
