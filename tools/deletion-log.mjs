// The deletion log of a project, for a restore (supabase/BACKUP.md, "After a restore"). Read-only.
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... node tools/deletion-log.mjs [--since <ISO time>] > deletions.json
// Prints {"rows":[{user_id, at, why}, ...]} (account ids and times only, no customer details). Give the file to
// restore.mjs with --replay, and it deletes those customers again in the restored project. --since takes the backup's
// time (restore.mjs --check prints it); without it every row is printed, which is also fine (an id never comes back).
import { client } from "./backup-lib.mjs";

export async function deletionLog(url, key, since = "") {
  if (since && Number.isNaN(Date.parse(since))) throw new Error("--since must be a time like 2027-01-05T00:00:00Z");
  const c = client(url, key), rows = [];
  for (let off = 0; ; off += 1000) {
    const r = await c.call(`/rest/v1/deletion_log?select=user_id,at,why&order=id.asc&limit=1000&offset=${off}${since ? "&at=gte." + encodeURIComponent(new Date(since).toISOString()) : ""}`);
    if (!r.ok || !Array.isArray(r.body)) throw new Error(`deletion_log: read failed (HTTP ${r.status})`);
    rows.push(...r.body);
    if (r.body.length < 1000) break;
  }
  return { rows };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), i = args.indexOf("--since");
  try { console.log(JSON.stringify(await deletionLog(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, i >= 0 ? args[i + 1] || "x" : ""))); }
  catch (e) { console.error("deletion log FAILED: " + (e.message || e)); process.exit(1); }
}
