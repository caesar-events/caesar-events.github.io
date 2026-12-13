// Restore of a backup made by tools/backup.mjs (supabase/BACKUP.md).
//   BACKUP_KEY=... node tools/restore.mjs --check <file>
//       opens the file, checks every table against its fingerprint and prints the counts. Writes nothing anywhere.
//   SUPABASE_URL=https://<new-ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... BACKUP_KEY=... node tools/restore.mjs --into <file>
//       writes the backup into that project: the sign-in accounts first (same ids, so every spec keeps its customer),
//       then the tables, parents first. Tables must be empty there (a fresh project with the migrations applied); products
//       may already hold the catalog, and the backup's rows then replace the ones with the same id.
//       Rows whose id is numbered by the database get new numbers. It then counts every table again and compares.
//       Then it deletes again every customer in the deletion log (supabase/BACKUP.md, "After a restore"): the backup's own
//       copy, and with --replay <file> the newer rows from the live project (tools/deletion-log.mjs) or from a newer backup.
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node tools/restore.mjs --replay-only <deletions.json|backup>
//       only the deleting again, for a project restored some other way (Supabase Pro's dashboard restore puts the old
//       data back in place, deletion log included, so export the log with tools/deletion-log.mjs BEFORE restoring).
// The live project is refused unless --live-i-am-sure is also given: writing into live is ⛔ Noam's yes (go-live runbook).
import { readFileSync } from "node:fs";
import { client, digest, LIVE_REF, open, TABLES } from "./backup-lib.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// The account ids to delete again: from a list of deletion_log rows, a {rows:[...]} export, or a backup (its log).
export function deletedIds(...sources) {
  const ids = new Set();
  for (const s of sources) {
    const rows = Array.isArray(s) ? s : Array.isArray(s?.rows) ? s.rows : Array.isArray(s?.data?.deletion_log) ? s.data.deletion_log : [];
    for (const r of rows) if (UUID.test(String(r?.user_id || ""))) ids.add(String(r.user_id));
  }
  return [...ids];
}

// Delete one customer again in the restored project, the same database steps as "delete this customer" (admin/forget.ts):
// their events and the account-less events of the same sessions, their specs (deliveries and follow-ups go with them),
// admin rights, profile, sign-in account. Pictures are not in a backup, so there are none to remove. Safe to repeat.
async function deleteAgain(c, uid) {
  const q = encodeURIComponent, ok = (r, what) => { if (!r.ok && r.status !== 404) throw new Error(`replay ${what}: HTTP ${r.status}`); };
  const s = await c.call(`/rest/v1/events?select=session&user_id=eq.${uid}&session=neq.-&limit=1000`);
  if (!s.ok || !Array.isArray(s.body)) throw new Error(`replay events: read failed (HTTP ${s.status})`);
  const sessions = [...new Set(s.body.map((r) => String(r.session || "")).filter((x) => x && x !== "-"))];
  ok(await c.call(`/rest/v1/events?user_id=eq.${uid}`, { method: "DELETE" }), "events");
  if (sessions.length) ok(await c.call(`/rest/v1/events?user_id=is.null&session=in.${q("(" + sessions.map((x) => JSON.stringify(x)).join(",") + ")")}`, { method: "DELETE" }), "events");
  ok(await c.call(`/rest/v1/orders?user_id=eq.${uid}`, { method: "DELETE" }), "specs");
  ok(await c.call(`/rest/v1/admins?user_id=eq.${uid}`, { method: "DELETE" }), "admins");
  ok(await c.call(`/rest/v1/profiles?id=eq.${uid}`, { method: "DELETE" }), "profile");
  ok(await c.call(`/auth/v1/admin/users/${uid}`, { method: "DELETE" }), "account");
}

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

// Only the deleting again (--replay-only). Same live guard as the restore.
export async function replayOnly(url, key, sources, o = { live: false }) {
  const c = client(url, key);
  if (c.ref === LIVE_REF && !o.live) throw new Error("this is the live project: add --live-i-am-sure only with Noam's yes (go-live runbook)");
  const again = deletedIds(...sources);
  for (const uid of again) await deleteAgain(c, uid);
  return { project: c.ref, deletedAgain: again.length };
}

export async function restore(b, url, key, o = { live: false, replay: [] }) {
  check(b);
  const c = client(url, key);
  if (c.ref === LIVE_REF && !o.live) throw new Error("this is the live project: add --live-i-am-sure only with Noam's yes (go-live runbook)");
  const has = (t) => (b.data[t.name] || []).length > 0; // a table the backup holds no rows of is not touched (it may not exist there)
  for (const t of TABLES) if (!t.merge && has(t) && (await count(c, t)) > 0) throw new Error(`${t.name} is not empty in ${c.ref}: restore goes into a fresh project`);
  let made = 0;
  for (const u of b.auth_users) {
    const r = await c.call("/auth/v1/admin/users", { method: "POST", body: JSON.stringify({ id: u.id, email: u.email || undefined, phone: u.phone || undefined, email_confirm: !!u.email_confirmed_at, phone_confirm: !!u.phone_confirmed_at }) });
    if (r.ok) made++;
    else if (!(r.status === 422 && /already|exists|registered/i.test(JSON.stringify(r.body)))) throw new Error(`account ${made + 1}: create failed (HTTP ${r.status})`);
  }
  for (const t of TABLES) {
    if (!has(t)) continue;
    const rows = (b.data[t.name] || []).map((r) => { if (!t.identity) return r; const { id: _, ...rest } = r; return rest; });
    for (let i = 0; i < rows.length; i += 500) {
      const r = await c.call(`/rest/v1/${t.name}`, { method: "POST", headers: { Prefer: t.merge ? "return=minimal,resolution=merge-duplicates" : "return=minimal" }, body: JSON.stringify(rows.slice(i, i + 500)) });
      if (!r.ok) throw new Error(`${t.name}: write failed at row ${i + 1} (HTTP ${r.status})`);
    }
  }
  const after = {};
  for (const t of TABLES) { if (!has(t) && t.optional) continue; after[t.name] = await count(c, t); if (t.merge ? after[t.name] < b.manifest.counts[t.name] : after[t.name] !== b.manifest.counts[t.name]) throw new Error(`${t.name}: ${after[t.name]} rows after the restore, the backup has ${b.manifest.counts[t.name]}`); }
  // only after the counts match: these customers asked to be deleted, or their keeping period ran out
  const again = deletedIds(b, ...(o.replay || []));
  for (const uid of again) await deleteAgain(c, uid);
  return { project: c.ref, accounts: made, counts: after, deletedAgain: again.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  try {
    const readLog = (f) => { const raw = readFileSync(f); return raw.subarray(0, 4).toString() === "CEB1" ? open(raw, process.env.BACKUP_KEY || "") : JSON.parse(raw.toString()); };
    const oi = args.indexOf("--replay-only");
    if (oi >= 0) {
      if (!args[oi + 1]) throw new Error("usage: node tools/restore.mjs --replay-only <deletions.json|backup>");
      const r = await replayOnly(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, [readLog(args[oi + 1])], { live: args.includes("--live-i-am-sure") });
      console.log(`deleted again ${r.deletedAgain} customers from the deletion log in ${r.project}`);
      process.exit(0);
    }
    const ri = args.indexOf("--replay"), replayFile = ri >= 0 ? args[ri + 1] : null;
    const file = args.find((a, i) => !a.startsWith("--") && i !== ri + 1);
    if (!file || (ri >= 0 && !replayFile)) throw new Error("usage: node tools/restore.mjs --check|--into <file> [--replay <deletions.json|newer backup>]");
    const b = open(readFileSync(file), process.env.BACKUP_KEY || "");
    if (args.includes("--into")) {
      const replay = replayFile ? [readLog(replayFile)] : [];
      const r = await restore(b, process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { live: args.includes("--live-i-am-sure"), replay });
      console.log(`restored the backup of ${b.manifest.project} (${b.manifest.at}) into ${r.project}: ${r.accounts} accounts`);
      console.log(`deleted again ${r.deletedAgain} customers from the deletion log${replayFile ? " (the backup's and " + replayFile + ")" : " (the backup's own; add --replay for deletions made after it)"}`);
      for (const [k, n] of Object.entries(r.counts)) console.log(`  ${k.padEnd(16)} ${n}`);
    } else {
      const counts = check(b);
      console.log(`backup of ${b.manifest.project} made ${b.manifest.at} is whole:`);
      for (const [k, n] of Object.entries(counts)) console.log(`  ${k.padEnd(16)} ${n}`);
    }
  } catch (e) { console.log("restore FAILED: " + (e.message || e)); process.exit(1); }
}
