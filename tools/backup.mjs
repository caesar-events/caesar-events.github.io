// Backup of the app's data (supabase/BACKUP.md). Read-only on the project it backs up.
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... BACKUP_KEY=... node tools/backup.mjs [out-file]
// Writes an encrypted file (default backup-<ref>-<UTC time>.ceb) with every row of the app's tables and the sign-in
// accounts (id, email, phone, when made and confirmed; there are no passwords: customers sign in with mailed codes).
// Prints the row count of each table, never a row. Exit 1 if any read fails, so a scheduled run that breaks shows red.
import { writeFileSync } from "node:fs";
import { client, digest, seal, TABLES } from "./backup-lib.mjs";

const PAGE = 1000;
export async function backup(url, key) {
  const c = client(url, key), data = {}, counts = {};
  for (const t of TABLES) {
    const rows = [];
    for (let off = 0; ; off += PAGE) {
      const r = await c.call(`/rest/v1/${t.name}?select=*&order=${t.order}.asc&limit=${PAGE}&offset=${off}`);
      if (t.optional && off === 0 && r.status === 404) break; // not made yet in this project (go-live)
      if (!r.ok || !Array.isArray(r.body)) throw new Error(`${t.name}: read failed (HTTP ${r.status})`);
      rows.push(...r.body);
      if (r.body.length < PAGE) break;
    }
    data[t.name] = rows; counts[t.name] = rows.length;
  }
  const users = [];
  for (let page = 1; ; page++) {
    const r = await c.call(`/auth/v1/admin/users?page=${page}&per_page=${PAGE}`);
    const list = r.body && Array.isArray(r.body.users) ? r.body.users : null;
    if (!r.ok || !list) throw new Error(`accounts: read failed (HTTP ${r.status})`);
    users.push(...list.map((u) => ({ id: u.id, email: u.email || null, phone: u.phone || null, created_at: u.created_at, email_confirmed_at: u.email_confirmed_at || null, phone_confirmed_at: u.phone_confirmed_at || null })));
    if (list.length < PAGE) break;
  }
  counts.auth_users = users.length;
  const sums = Object.fromEntries([...Object.entries(data), ["auth_users", users]].map(([k, v]) => [k, digest(v)]));
  return { manifest: { v: 1, project: c.ref, at: new Date().toISOString(), counts, sums }, data, auth_users: users };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const b = await backup(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    const out = process.argv[2] || `backup-${b.manifest.project}-${b.manifest.at.replace(/[:.]/g, "-")}.ceb`;
    writeFileSync(out, seal(b, process.env.BACKUP_KEY || ""));
    console.log(`backup of ${b.manifest.project} at ${b.manifest.at} written to ${out}`);
    for (const [k, n] of Object.entries(b.manifest.counts)) console.log(`  ${k.padEnd(16)} ${n}`);
  } catch (e) { console.log("backup FAILED: " + (e.message || e)); process.exit(1); }
}
