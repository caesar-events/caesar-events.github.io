# Launch day, guided (`tools/launch/`)

`launch.mjs` walks the go-live runbook in its fixed order. It runs the checks and the safe local steps by itself, and stops before every live change (⛔) with one plain Hebrew line of what will happen, the rollback command for that step, and "כדי להמשיך כתבו yes". Any other answer stops it; nothing in that step has run.

**Fewer questions on the day (25.12): 11 instead of 17.** Right after the checks, four optional steps are decided once, each with its line and its rollback: `model`, `followups`, `price-column` and `backup` (`yes` or `skip`). Then the medium- and low-risk steps that run back to back share one `yes`: **servers** (api-old, viz-pano, photo-check, pano-index, model, advise, api-v2, deletion-log, admin, followups) and **after** (price-column, monitoring, backup). Before that yes the script lists every step of the group with its own line and rollback, and each step still runs its own checks and waits for `done` after the checks by hand. A decided `skip` drops that step from its group's list. The steps that reach customers or can't be undone keep a question of their own: signup, secrets, site, first-spec and cleanup. `--from <step>` in the middle of a group asks only the decisions still ahead, and one yes for the rest of that group. While the 360 view is off, pano-index is passed by on its own with a note.

## Before the day
```sh
git checkout <launch commit>          # the commit with LEGACY_BEFORE set to the go-live hour (tools/launch-prep.mjs hour)
sh tools/launch/launch.sh --dry-run --commit <launch commit> --hour 2027-01-01T10:00:00+02:00
```
A dry run writes nothing, runs no command outside git and node, and sends no request. It prints every check, every step, the command each would run, and its rollback. It ends with how many checks would stop the real run. It also runs step 0's judging on made-up answers (launch morning as planned: the needed secrets there, nothing a step makes yet), so an item filed under the wrong need shows up as a FAIL in the dry run, not on the day.

## Step 0: what the launch needs, by name
```sh
sh tools/launch/preflight.sh --list   # the names it checks and the launch step that needs each; reads nothing
sh tools/launch/preflight.sh          # read-only: present or missing for each (needs SUPABASE_ACCESS_TOKEN and gh)
```
It covers the live function secrets, the GitHub repo secrets and variables, the database objects from the migrations (the #317 events index, the pano index, the follow-ups table, the nightly cleanup and its schedule, and the deletion log when that migration is in the checkout), and the public sign-up setting. It prints names and present or missing, never a value: function secrets come as digests and are only compared (VISUALIZE_PROVIDER must not be mock, a pause switch must not be 0), and the GitHub names are read with `--jq '.[].name'`, so values never reach it. The database is read with one fixed SELECT on the catalog. A missing item that is needed before step 1 fails it; items a launch step makes (MAIL_FROM, MONITOR_ADMIN_CODE, the events index…) are notes. A name the functions read that the list doesn't know is shown too, to check by hand. `launch.sh` runs it after the checks below and stops on a failure; a dry run only prints the list. Run it a day or two before, so a missing secret is found while there is time.

## On the day
Needs a computer that reaches supabase.co, Node 22+, the Supabase CLI (logged in), gh (logged in), `SUPABASE_ACCESS_TOKEN` in the environment, a clean checkout of the launch commit, and the folder with the rollback copies and `products-sql-for-approval.md` (`--caesar-dir`, default `/mnt/project-files/caesar`).
```sh
sh tools/launch/launch.sh --commit <launch commit> --hour 2027-01-01T10:00:00+02:00
```
**The secrets step makes the old live site start mailing real customers from Caesar's address** (MAIL_FROM is shared with it), so say yes there only when the rest of the day is ready to follow.

Run it at a terminal: every answer is read from the keyboard, and answers piped in (`yes | launch.sh`, a pasted block) are refused before anything runs. If a check fails before the first step, nothing has changed. After a stop, go on with `--from <step>`. The log, the old-tickets copy, the secrets' digests and the site merge's sha are kept in `~/caesar-launch/` (`--log-dir`).

| Step | What it does | Rollback |
|---|---|---|
| checks | step 0 (`preflight.sh`: every secret, repo variable and database object by name, present or missing), launch commit checked out and clean, LEGACY_BEFORE = `--hour`, ISSUE_V2 true, engine copy in sync, deploy lists, rollback copies' sha256, products SQL has 7 rows with rollbacks, tools and token, `sh tools/test.sh`, live versions = the rollback copies' | — |
| old-tickets | local copy of the launch commit with ISSUE_V2 = false (`tools/launch-prep.mjs tickets old`); only ticket.ts may change | — |
| signup ⛔ | public sign-up off (by hand in the dashboard), then `tools/rls-probe.mjs` must say so | switch it back on |
| secrets ⛔ | saves the sha256 digests of MAIL_FROM, REP_EMAIL, ADMIN_CODE, sets the two addresses and a new 32-character ADMIN_CODE (shown once, never logged), checks each digest, then a plain GET of api (ok, mail on): the live api is still v7 here, which has no rep or verify_email fields, so the full smoke check would fail | `rollback secrets` |
| api-old ⛔ | deploy api from the old-tickets copy, read back, ticket.ts says false, smoke; by hand: a small spec from Noam's address | `rollback api` (v7) |
| viz-pano ⛔ | deploy visualize, read back, 15 a day, smoke; by hand: one picture. Pano too, and its 360 by hand, only when the launch commit has the 360 on (`PANO_ON = true` in index.html); it is off since 22.12, so pano is not deployed | `rollback visualize` (`rollback pano` only if pano was deployed) |
| photo-check ⛔ | in the servers' yes, right after viz-pano: sets `FLOOR_CHECK=on`, so a photo with no free floor (a wall, a selfie, a close-up) is not furnished and the customer keeps the picture; about a tenth of a cent per photo, any doubt goes on as before. Smoke, then by hand: a wall photo is refused with the count unchanged, a venue photo works | `rollback photo-check` (sets it off) |
| pano-index ⛔ | passed by on its own while the 360 is off; otherwise `yes` or `skip`: the unique index on pending 360 rows (`20261213_pano_pending_unique.sql`), only once pano handles a refused insert (23505; the script refuses otherwise) | `rollback pano-index` |
| model ⛔ | `yes` or `skip`: only if the image model changes (e.g. Nano Banana 3). Saves whether GEMINI_IMAGE_MODEL was set and its digest, sets the new id, smoke; by hand: one picture (and one 360 if it is on), and the new price per picture noted in the log (the back office's costs page is hidden since 22.12). Shared: the old site and the -next copies switch at once | `rollback model` |
| advise ⛔ | deploy advise, read back, cap 1500, smoke; by hand: one chat | `rollback advise` (site first if it's live) |
| api-v2 ⛔ | deploy api from the launch commit, ticket.ts says true, smoke; by hand: sign in again, one picture, one chat | `rollback api-old` |
| deletion-log ⛔ | the deletion log table (`20261214_deletion_log.sql`), RLS checked; the new admin writes a row before it deletes a customer, so it comes first. Then the send-again claim table (`20261214_spec_resends.sql`, #602), RLS checked; the api works without it | `rollback deletion-log` (after `rollback admin`; it drops the table only while it is empty, otherwise roll back admin only); `rollback spec-resends` (drops the claim table; nothing is lost) |
| admin ⛔ | deploy admin, read back, smoke; by hand: the back office with the new code (no עלויות tab, no price column), a wrong code refused, the picture sweep only counted | `rollback admin` |
| followups ⛔ | only with decision 6, else `skip`: the follow-up table, RLS checked | `rollback followups` (deletes notes) |
| site ⛔ | merge the launch commit into main, wait until the live index.html is the launch commit's, apply the 7 product rows and check exactly 7 changed, smoke everything; by hand: no ₪ or price anywhere on the phone, the whole-catalog sheet and "another model" are there | `rollback site <merge sha>`, `rollback products` |
| first-spec ⛔ | `yes` or `skip`: one real spec from a phone to the real rep (an email to a real person; Noam tells the rep first), then cancelled in the back office | nothing to undo |
| price-column ⛔ | `yes` or `skip`: closes the products price column to the public key (`20261224_products_no_public_price.sql`, #724) and checks that `price_ils` is closed and `sort` still reads; only after the site, because the old site reads the price | `rollback price-column` (`rollback site` gives the column back by itself) |
| monitoring ⛔ | the events index, then `MONITOR_ADMIN_CODE` in GitHub | `rollback monitoring` (also deletes the GitHub secret) |
| backup ⛔ | our free backup (`yes`) or Supabase Pro by hand (`skip`): two GitHub secrets, first run must be green | `rollback backup` |
| cleanup ⛔ | nightly cleanup, after the first backup (it deletes for good): part 1, one sweep with its counts shown, a second yes, then the schedule | `rollback cleanup` |

After each deploy the script prints the runbook's checks by hand and waits for `done`; any other answer stops it with that step's rollback, because a check nobody did counts as failed.

**How long:** about 2 hours of steps with nobody waiting on anyone (launch rehearsal 13.12: checks 5 min, secrets 5, each deploy with read-back and smoke 3 to 4, the hand checks 20 in all, the site with GitHub Pages and the phone spec 30, the first backup run up to 15, cleanup 5), then the runbook's first hour of 15-minute checks. Book 3.5 hours.

**A step that stops halfway** prints its rollback and `--from <step>`. Running it again with `--from` is safe: deploys and migrations can run twice, a second try of `secrets` keeps the first try's digests (so `rollback secrets` still knows the old code), and a second try of `site` accepts the product rows the first try already changed (`products-applied.txt` in the log folder; `rollback products` clears it).

Every rollback is `node tools/launch/launch.mjs rollback <what>`; it asks yes first, and `--dry-run` shows what it would do. `rollback help` lists them.

## The old admin code
The secrets step saves the old ADMIN_CODE's sha256 digest (never the code) in `secrets-before.json`, and checks that the Management API's digests are plain sha256 of the value. `rollback secrets` asks for the old code without showing it, checks it against that digest, and only then sets it, so the right old code can be put back and a wrong one is refused. Nobody needs the old code if the new one is kept safe; this is only for a quick way back on the day.

## Reading a function back
After each deploy the script downloads the function (`supabase functions download`) into a temporary folder and compares every file in its deploy list with the source; a file that differs only in `\u` escapes counts as the same. If download doesn't work with the installed CLI, read it back with get_edge_function and `node tools/engine-readback.mjs <folder>` instead, before saying yes to the next step.

## The test copies before launch (`next.mjs`, 25.12)

`node tools/launch/next.mjs` brings the five test copies (api-next, admin-next, advise-next, visualize-next, pano-next)
up to the checkout, in the order of caesar/next-redeploy-plan.md, and never touches a live function or the database.
It asks for the test address that api-next mails (put into the staged copy only, never into git) and for one `yes`.
Before each copy it saves that copy as it runs now into `~/caesar-next-backup/<slug>/` (on that computer only). After
each copy it reads the files back and checks its GET and `?health=1`; a failed check stops it and prints
`node tools/launch/next.mjs rollback <fn>`, which deploys that backup back (or, with none, the saved copy in
caesar/rollback-next/, `--caesar-dir`). `--dry-run` walks it all with nothing sent; `--only <fn>` does one.
Same needs as the launch: Node 22+, the Supabase CLI logged in, a computer that reaches supabase.co, a clean checkout.

## slim.mjs: a deploy small enough for the Supabase connector (26.12)

`node tools/launch/slim.mjs api --commit <sha> --check` writes /tmp/slim-api/index.ts: the function's index.ts with every
`./` import pointed at raw.githubusercontent.com at that one commit. Supabase bundles imports at deploy time (as it already does
for the `jsr:` ones), so the running copy is the commit's files and nothing is fetched while it runs. `--check` fetches every
pinned file and compares it byte for byte with `git show <sha>:path` first. A deploy then sends one file (api: about 57 KB
instead of about 370 KB in 19 files), which fits one connector call. For api-next, put the test address into TEST_FALLBACK as
next.mjs does. The same works for the live api at launch, with the launch commit.
