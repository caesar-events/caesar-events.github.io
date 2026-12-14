// Shared by tools/backup.mjs and tools/restore.mjs (supabase/BACKUP.md). No dependencies: Node 22's fetch and crypto.
// A backup is one file: "CEB1" + salt (16) + iv (12) + tag (16) + AES-256-GCM of gzip(JSON). The key comes from the
// BACKUP_KEY passphrase through scrypt, so the file is safe to keep as a GitHub artifact of a public repository: without
// the passphrase it shows only its size. It holds customer emails, phones and addresses, so the passphrase is a secret.
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

export const LIVE_REF = "kizbawgcjjyhyvwvudgg"; // the live project: restore refuses it unless told twice (restore.mjs)
// The app's tables, in the order a restore must write them (a row's parent first). Each with the column it is read in
// order of, and whether its id is "generated always" (then a restore lets the new project number the rows again).
// merge: rows already there are overwritten by the backup's rows with the same id, instead of refusing.
// optional: made at go-live; while the table isn't there yet, the backup holds it as empty instead of failing.
// email_codes is left out on purpose: sign-up codes live a day and are worthless after a restore.
export const TABLES = [
  { name: "products", order: "id", merge: true }, // the catalog SQL may already have filled it: the backup's rows win
  { name: "profiles", order: "id" },
  { name: "admins", order: "user_id" },
  { name: "orders", order: "id" },
  { name: "spec_deliveries", order: "id", identity: true },
  { name: "order_followups", order: "order_id", optional: true }, // the rep's follow-up on a spec (go-live step 5b)
  { name: "visualizations", order: "id", identity: true },
  { name: "events", order: "id", identity: true },
  { name: "brief", order: "key_hash" },
  { name: "brief_log", order: "id", identity: true },
  { name: "deletion_log", order: "id", identity: true, optional: true }, // who was deleted and when: a restore deletes them again
];
const MAGIC = Buffer.from("CEB1");

export function seal(obj, pass) {
  if (!pass || pass.length < 16) throw new Error("BACKUP_KEY must be at least 16 characters");
  const salt = randomBytes(16), iv = randomBytes(12), key = scryptSync(pass, salt, 32);
  const c = createCipheriv("aes-256-gcm", key, iv), body = Buffer.concat([c.update(gzipSync(JSON.stringify(obj))), c.final()]);
  return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), body]);
}
export function open(buf, pass) {
  if (!buf.subarray(0, 4).equals(MAGIC)) throw new Error("not a Caesar backup file");
  const salt = buf.subarray(4, 20), iv = buf.subarray(20, 32), tag = buf.subarray(32, 48), key = scryptSync(pass || "", salt, 32);
  const d = createDecipheriv("aes-256-gcm", key, iv); d.setAuthTag(tag);
  try { return JSON.parse(gunzipSync(Buffer.concat([d.update(buf.subarray(48)), d.final()])).toString("utf8")); }
  catch { throw new Error("wrong BACKUP_KEY, or the file is damaged"); }
}
export const digest = (rows) => createHash("sha256").update(JSON.stringify(rows)).digest("hex").slice(0, 16);

// REST helpers. url: https://<ref>.supabase.co ; key: that project's service-role key, or a Supabase secret key
// (sb_secret_…) made just for the backup so it can be revoked alone (never printed). A secret key isn't a JWT, so it goes
// only in the apikey header; Authorization: Bearer carries a key only when it is a JWT (the legacy service-role key).
export function client(url, key) {
  const base = String(url || "").replace(/\/+$/, "");
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base) && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error("SUPABASE_URL must look like https://<ref>.supabase.co");
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  const h = { apikey: key, ...(String(key).startsWith("eyJ") ? { Authorization: "Bearer " + key } : {}), "Content-Type": "application/json" };
  const call = async (path, init = {}) => {
    const r = await fetch(base + path, { ...init, headers: { ...h, ...(init.headers || {}) }, signal: AbortSignal.timeout(30000) });
    const text = await r.text();
    let body = null; try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    return { status: r.status, ok: r.ok, body, headers: r.headers };
  };
  return { base, ref: (/^https:\/\/([a-z0-9-]+)\.supabase\.co$/.exec(base) || [])[1] || "local", call };
}
