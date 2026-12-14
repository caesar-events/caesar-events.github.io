# Backups of the app's data

The Supabase free plan keeps no daily backups. Either the project moves to Supabase Pro (daily backups in the
dashboard), or the GitHub workflow `.github/workflows/backup.yml` makes one every night. Which one, and the secrets
the workflow needs, are decided at go-live (go-live runbook, step 6c).

## What is backed up
Every row of the app's tables, in the order a restore writes them: `products`, `profiles`, `admins`, `orders`,
`spec_deliveries`, `visualizations`, `events`, `brief`, `brief_log`. Also the sign-in accounts (id, email, phone, when
made and confirmed). Customers sign in with mailed codes, so there are no passwords to keep. `email_codes` is left out:
a code lives a day. Picture files in Storage are not in the backup; specs keep their links, and the pictures expire
after 30 days anyway.

The list is `TABLES` in `tools/backup-lib.mjs`. A new table must be added there, parents before children, or it is not
backed up (`tests/backup-restore.test.mjs` runs the whole round trip).

## The file
One file per backup, encrypted with AES-256-GCM under a key made from the `BACKUP_KEY` passphrase (scrypt). It holds
customer details, so it is only ever kept encrypted. Without the passphrase it can't be opened, so the passphrase is
also kept outside GitHub. Each file carries a fingerprint of every table, and `restore.mjs --check` uses them to prove
the file is whole.

## Commands (Node 22, no packages)
```sh
# backup (read-only on the project)
SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... BACKUP_KEY=... node tools/backup.mjs [file]
# check a file: opens it, compares every table with its fingerprint, prints counts; writes nothing
BACKUP_KEY=... node tools/restore.mjs --check <file>
# restore into a FRESH project (migrations and the catalog SQL applied, tables empty)
SUPABASE_URL=https://<new-ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<its key> BACKUP_KEY=... node tools/restore.mjs --into <file>
```

**Which key (14.12):** the GitHub secret `SUPABASE_SERVICE_ROLE_KEY` can hold a Supabase **secret key** made just for the backup (Settings → API Keys → new secret key named `backup`) instead of the project's service-role key. Then it can be revoked alone, without touching the functions. A secret key is sent only in the `apikey` header; the legacy service-role JWT also goes as `Authorization: Bearer` (tests/backup-key-headers.test.mjs).

The restore makes the accounts again with the same ids, so every order keeps its customer, then writes the tables.
Rows numbered by the database (`events`, `brief_log`, `visualizations`, `spec_deliveries`) get new numbers; nothing
points at those numbers. `products` may already hold the catalog, and the backup's rows replace those with the same id.
Any other table that already has rows stops the restore before it writes anything. At the end it counts every table
and compares.

The restore refuses the live project unless `--live-i-am-sure` is also given. Writing into live is a decision for the
project owner, never a routine step.

## Restore drill
Once after go-live, and again after any change to the tables: make a scratch free project, apply the migrations and
the catalog SQL, restore the newest backup into it with `--into`, compare the counts, then delete the scratch project.
The steps and who approves them are in the go-live runbook, step 6c.
