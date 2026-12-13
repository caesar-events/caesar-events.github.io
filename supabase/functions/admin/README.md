# supabase/functions/admin/

Edge Function `admin`: the back office behind `admin.html`: usage and costs, orders and their status, resend, rep follow-ups (`track.ts`), deleting a customer on request (`forget.ts`), the old-pictures sweep (`sweep.ts`), and the catalog with CSV import (`import.ts`). Every call needs the admin code. The `admin-next` copy works on test specs only (`testcopy.ts`).

Deploy: by folder name (`admin`; test copy `admin-next`). `node tools/deploy-files.mjs admin` lists the files the deploy needs. Every function but brief answers `GET ?health=1` (`health.ts`). Secrets it reads: `docs/handover.md`, section 3.
