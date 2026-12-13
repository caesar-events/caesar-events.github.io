// Restore of a backup made by tools/backup.mjs (supabase/BACKUP.md).
//   BACKUP_KEY=... node tools/restore.mjs --check <file>
//       opens the file, checks every table against its fingerprint and prints the counts. Writes nothing anywhere.
//   SUPABASE_URL=https://<new-ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... BACKUP_KEY=... node tools/restore.mjs --into <file>
//       writes the backup into that project: the sign-in accounts first (same ids, so every spec keeps its customer),
//       then the tables, parents first. Tables must be empty there (a fresh project with the migrations applied); products
//       may already hold the catalog, and the backup's rows then replace the ones with the same id.
//       Rows whose id is numbered by the database get new numbers. It then counts every table again and compares.
// The live project is refused unless --live-i-am-sure is also given: writing into live is ⛔ Noam's yes (go-live runbook).
import { readFileSync } from "node:fs";
import { client, digest, LIVE_REF, open, TABLES } from "./backup-lib.mjs";

export function check(b) {
  if (!b || !b.manifest || b.manifest.v !== 1) throw new Error("unknown backup format");
  const bad = [];
  for (const t of TABLES) if (digest(b.data[t.name] || []) !== b.manifest.sums[t.name] || (b.data[t.name] || []).length !== b.manifest.counts[t.name]) bad.push(t.name);
  if (digest(b.auth_users || []) !== b.manifest.sums.auth_users) bad.push("auth_users");
  if (bad.length) throw new Error("damaged tables: " + bad.join(", "));
  return b.manifest.counts;
}

const count = async (c, t) => {
  const r = await c.call(`/rest/v1/${t.name}?select=${t.order}&limit=1`, { headers: { Prefer: "count=exact" } });
  const m = /\/(\d+)$/.exec(r.headers?.get?.("content-range") || "");
  if (!r.ok || !m) throw new Error(`${t.name}: count failed (HTTP ${r.status})`);
  return Number(m[1]);
};

export async function restore(b, url, key, o = { live: false }) {
  check(b);
  const c = client(url, key);
  if (c.ref === LIVE_REF && !o.live) throw new Error("this is the live project: add --live-i-am-sure only with Noam's yes (go-live runbook)");
  for (const t of TABLES) if (!t.merge && (await count(c, t)) > 0 && (b.data[t.name] || []).length) throw new Error(`${t.name} is not empty in ${c.ref}: restore goes into a fresh project`);
  let made = 0;
  for (const u of b.auth_users) {
    const r = await c.call("/auth/v1/admin/users", { method: "POST", body: JSON.stringify({ id: u.id, email: u.email || undefined, phone: u.phone || undefined, email_confirm: !!u.email_confirmed_at, phone_confirm: !!u.phone_confirmed_at }) });
    if (r.ok) made++;
    else if (!(r.status === 422 && /already|exists|registered/i.test(JSON.stringify(r.body)))) throw new Error(`account ${made + 1}: create failed (HTTP ${r.status})`);
  }
  for (const t of TABLES) {
    const rows = (b.data[t.name] || []).map((r) => { if (!t.identity) return r; const { id: _, ...rest } = r; return rest; });
    for (let i = 0; i < rows.length; i += 500) {
      const r = await c.call(`/rest/v1/${t.name}`, { method: "POST", headers: { Prefer: t.merge ? "return=minimal,resolution=merge-duplicates" : "return=minimal" }, body: JSON.stringify(rows.slice(i, i + 500)) });
      if (!r.ok) throw new Error(`${t.name}: write failed at row ${i + 1} (HTTP ${r.status})`);
    }
  }
  const after = {};
  for (const t of TABLES) { after[t.name] = await count(c, t); if (t.merge ? after[t.name] < b.manifest.counts[t.name] : after[t.name] !== b.manifest.counts[t.name]) throw new Error(`${t.name}: ${after[t.name]} rows after the restore, the backup has ${b.manifest.counts[t.name]}`); }
  return { project: c.ref, accounts: made, counts: after };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), file = args.find((a) => !a.startsWith("--"));
  try {
    if (!file) throw new Error("usage: node tools/restore.mjs --check|--into <file>");
    const b = open(readFileSync(file), process.env.BACKUP_KEY || "");
    if (args.includes("--into")) {
      const r = await restore(b, process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { live: args.includes("--live-i-am-sure") });
      console.log(`restored the backup of ${b.manifest.project} (${b.manifest.at}) into ${r.project}: ${r.accounts} accounts`);
      for (const [k, n] of Object.entries(r.counts)) console.log(`  ${k.padEnd(16)} ${n}`);
    } else {
      const counts = check(b);
      console.log(`backup of ${b.manifest.project} made ${b.manifest.at} is whole:`);
      for (const [k, n] of Object.entries(counts)) console.log(`  ${k.padEnd(16)} ${n}`);
    }
  } catch (e) { console.log("restore FAILED: " + (e.message || e)); process.exit(1); }
}
