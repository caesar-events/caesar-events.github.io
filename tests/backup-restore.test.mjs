// Backup and restore drill (supabase/BACKUP.md), against two fake Supabase projects on this machine: one full of
// made-up rows, one empty. Backs up the first, seals and opens the file, restores into the second and compares.
// Also: a wrong or short BACKUP_KEY fails, a damaged file is caught, the live project is refused, paging past 1000
// rows works, and the restore refuses a project that already has data. Then the deletion log: a restore deletes again every
// customer in the backup's log and in a newer export (--replay), so an older backup can't bring a deleted customer back.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { backup } from "../tools/backup.mjs";
import { restore, check, deletedIds, replayOnly } from "../tools/restore.mjs";
import { deletionLog } from "../tools/deletion-log.mjs";
import { LIVE_REF, open, seal, TABLES } from "../tools/backup-lib.mjs";

const KEY = "service-role-test";
// PostgREST filters the replay uses: col=eq.v, neq.v, is.null, in.("a","b")
const keep = (u) => {
  const f = [...u.searchParams].filter(([k]) => !["select", "order", "limit", "offset"].includes(k));
  return (r) => f.every(([k, v]) => {
    const x = r[k] ?? null;
    if (v.startsWith("eq.")) return String(x) === v.slice(3);
    if (v.startsWith("neq.")) return String(x) !== v.slice(4);
    if (v === "is.null") return x === null;
    if (v.startsWith("in.(")) return JSON.parse("[" + v.slice(4, -1) + "]").includes(x);
    if (v.startsWith("gte.")) return String(x) >= v.slice(4);
    throw new Error("filter not faked: " + k + "=" + v);
  });
};
function fakeProject(missing = []) {
  const db = Object.fromEntries(TABLES.filter((t) => !missing.includes(t.name)).map((t) => [t.name, []])), users = [], seq = {};
  const srv = createServer(async (req, res) => {
    let raw = ""; for await (const ch of req) raw += ch;
    const u = new URL(req.url, "http://x"), send = (st, body, h = {}) => { res.writeHead(st, { "content-type": "application/json", ...h }); res.end(body === undefined ? "" : JSON.stringify(body)); };
    if (req.headers.apikey !== KEY || (req.headers.authorization !== undefined && req.headers.authorization !== "Bearer " + KEY)) return send(401, { message: "no key" }); // a secret key comes in apikey only (backup-key-headers.test)
    if (u.pathname === "/auth/v1/admin/users") {
      if (req.method === "GET") { const p = +u.searchParams.get("page"), n = +u.searchParams.get("per_page"); return send(200, { users: users.slice((p - 1) * n, p * n) }); }
      const b = JSON.parse(raw);
      if (users.some((x) => x.id === b.id || (b.email && x.email === b.email))) return send(422, { msg: "A user with this email address has already been registered" });
      users.push({ id: b.id, email: b.email || null, phone: b.phone || null, created_at: new Date().toISOString(), email_confirmed_at: b.email_confirm ? "2026-12-13T00:00:00Z" : null, phone_confirmed_at: null });
      return send(200, { id: b.id });
    }
    const um = /^\/auth\/v1\/admin\/users\/([0-9a-f-]+)$/.exec(u.pathname);
    if (um && req.method === "DELETE") {
      const i = users.findIndex((x) => x.id === um[1]);
      if (i < 0) return send(404, { msg: "User not found" });
      users.splice(i, 1);
      return send(200, {});
    }
    const m = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname), t = m && TABLES.find((x) => x.name === m[1]);
    if (!t || !db[t.name]) return send(404, { message: "no table" });
    const rows = db[t.name];
    if (req.method === "GET") {
      if (/count=exact/.test(req.headers.prefer || "")) return send(200, rows.slice(0, 1), { "content-range": `0-0/${rows.length}` });
      const sorted = rows.filter(keep(u)).sort((a, b) => (a[t.order] < b[t.order] ? -1 : a[t.order] > b[t.order] ? 1 : 0));
      const off = +u.searchParams.get("offset") || 0, lim = +u.searchParams.get("limit") || Infinity;
      return send(200, sorted.slice(off, off + lim));
    }
    if (req.method === "DELETE") {
      if (![...u.searchParams].length) return send(400, { message: "DELETE requires a WHERE clause" });
      const k = keep(u), gone = rows.filter(k);
      db[t.name] = rows.filter((r) => !k(r));
      if (t.name === "orders") { const ids = gone.map((o) => o.id); for (const c of ["spec_deliveries", "order_followups"]) if (db[c]) db[c] = db[c].filter((r) => !ids.includes(r.order_id)); } // on delete cascade
      return send(204);
    }
    if (req.method === "POST") {
      const merge = /merge-duplicates/.test(req.headers.prefer || "");
      for (const r of JSON.parse(raw)) {
        if (t.identity) { if ("id" in r) return send(400, { code: "428C9", message: "cannot insert a non-DEFAULT value into column id" }); seq[t.name] = (seq[t.name] || 0) + 1; rows.push({ id: seq[t.name], ...r }); continue; }
        const i = rows.findIndex((x) => x[t.order] === r[t.order]);
        if (i >= 0 && !merge) return send(409, { code: "23505" });
        if (i >= 0) rows[i] = r; else rows.push(r);
      }
      return send(201);
    }
    send(405, {});
  });
  return new Promise((ok) => srv.listen(0, "127.0.0.1", () => ok({ db, users, srv, url: `http://127.0.0.1:${srv.address().port}` })));
}

const src = await fakeProject(), dst = await fakeProject();
const uid = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
for (let i = 1; i <= 30; i++) src.users.push({ id: uid(i), email: `c${i}@example.com`, phone: null, created_at: "2026-12-01T00:00:00Z", email_confirmed_at: "2026-12-01T00:00:00Z", phone_confirmed_at: null });
src.db.products.push(...Array.from({ length: 40 }, (_, i) => ({ id: "p" + String(i).padStart(3, "0"), kind: "chair", name: "כיסא " + i })));
src.db.profiles.push(...src.users.map((u) => ({ id: u.id, email: u.email, phone: "050", created_at: u.created_at, verified: true })));
src.db.admins.push({ user_id: uid(1) });
src.db.orders.push(...Array.from({ length: 25 }, (_, i) => ({ id: `10000000-0000-4000-8000-${String(i).padStart(12, "0")}`, user_id: uid(1 + (i % 30)), guests: 100 + i, lines: [{ id: "p001", qty: 3 }], total_ils: 1000 + i, status: "new" })));
src.db.spec_deliveries.push(...src.db.orders.map((o, i) => ({ id: i + 1, order_id: o.id, channel: "email", ok: true, at: "2026-12-12T00:00:00Z" })));
src.db.visualizations.push(...Array.from({ length: 7 }, (_, i) => ({ id: i + 1, at: "2026-12-12T00:00:00Z", who: uid(2), provider: "gemini", ms: 900, ok: true })));
src.db.events.push(...Array.from({ length: 2345 }, (_, i) => ({ id: i + 1, at: "2026-12-12T00:00:00Z", session: "s" + (i % 50), name: "step", props: { n: i }, source: "app" }))); // more than two pages
src.db.brief.push({ key_hash: "k1", label: "שאלון", answers: { a: 1 }, files: [], done: true });
src.db.brief_log.push({ id: 1, key_hash: "k1", answers: { a: 1 }, done: true, at: "2026-12-11T00:00:00Z" });
dst.db.products.push({ id: "p000", kind: "chair", name: "ישן" }, { id: "zzz", kind: "table", name: "רק בקטלוג" }); // the catalog SQL already ran there

// 1. backup reads everything, past the 1000-row page
const b = await backup(src.url, KEY);
assert.equal(b.manifest.counts.events, 2345);
assert.equal(b.manifest.counts.auth_users, 30);
assert.deepEqual(b.data.events.map((r) => r.id), src.db.events.map((r) => r.id), "events read in order, no page lost or doubled");
assert.ok(!("email_codes" in b.data), "sign-up codes are not backed up");

// 2. sealed file: no customer data readable, right key opens it, wrong or short key does not
const PASS = "a-long-test-passphrase-123";
const file = seal(b, PASS);
assert.equal(file.subarray(0, 4).toString(), "CEB1");
for (const plain of ["c1@example.com", "כיסא", "gemini", "p001"]) assert.ok(!file.includes(Buffer.from(plain)), "file shows no plain text: " + plain);
assert.throws(() => seal(b, "short"), /at least 16/);
assert.throws(() => open(file, PASS + "x"), /wrong BACKUP_KEY/);
const back = open(file, PASS);
assert.deepEqual(check(back), b.manifest.counts);
const bent = Buffer.from(file); bent[bent.length - 3] ^= 1;
assert.throws(() => open(bent, PASS), /wrong BACKUP_KEY, or the file is damaged/);
const edited = structuredClone(back); edited.data.orders[0].total_ils = 1;
assert.throws(() => check(edited), /damaged tables: orders/);

// 3. restore into the empty project, then compare
await assert.rejects(restore(back, `https://${LIVE_REF}.supabase.co`, KEY), /live project/, "live is refused before any request");
await assert.rejects(restore(back, "https://evil.example.com", KEY), /must look like/, "only a Supabase project or this machine");
assert.throws(() => check(null), /unknown backup format/);
const r = await restore(back, dst.url, KEY);
assert.equal(r.accounts, 30);
assert.deepEqual(dst.users.map((u) => u.id), src.users.map((u) => u.id), "accounts keep their ids, so every order keeps its customer");
for (const t of TABLES) {
  const strip = (rows) => rows.map((x) => { if (!t.identity) return x; const { id: _, ...y } = x; return y; }).sort((a, z) => JSON.stringify(a) < JSON.stringify(z) ? -1 : 1);
  const want = t.name === "products" ? [...src.db.products, { id: "zzz", kind: "table", name: "רק בקטלוג" }] : src.db[t.name];
  assert.deepEqual(strip(dst.db[t.name]), strip(want), t.name + " restored whole");
}
assert.equal(dst.db.products.find((p) => p.id === "p000").name, "כיסא 0", "the backup's product row wins over the catalog's");

// 4. a second restore into the same project is refused (it already has data), and nothing is written twice
const before = dst.db.orders.length;
await assert.rejects(restore(back, dst.url, KEY), /not empty/);
assert.equal(dst.db.orders.length, before);

// 5. a wrong service key fails loudly
await assert.rejects(backup(src.url, "nope"), /read failed \(HTTP 401\)/);

// 6. the deletion log. Customer 3 was deleted after this backup was made (the export from live, --replay); customer 4's
// deletion is in the backup's own log (it stopped halfway before the backup, so the rows were still there). Both are
// deleted again after the restore; nobody else is touched, including another account's events in customer 3's session.
// A project that hasn't made the go-live tables yet (order_followups, deletion_log) still backs up and restores.
const src2 = await fakeProject(["order_followups"]), dst2 = await fakeProject(["order_followups", "deletion_log"]), dst3 = await fakeProject();
for (const k of ["products", "profiles", "admins", "orders", "spec_deliveries", "visualizations", "brief", "brief_log"]) src2.db[k] = structuredClone(src.db[k]);
src2.users.push(...structuredClone(src.users));
src2.db.events = [
  { id: 1, session: "s3", user_id: null, name: "open" }, { id: 2, session: "s3", user_id: uid(3), name: "order" },
  { id: 3, session: "s3", user_id: uid(5), name: "step" }, { id: 4, session: "-", user_id: null, name: "admin_forget" },
  { id: 5, session: "s4", user_id: uid(4), name: "order" }, { id: 6, session: "s9", user_id: null, name: "open" },
];
src2.db.deletion_log = [{ id: 1, user_id: uid(4), at: "2026-12-13T01:00:00Z", why: "forget" }];
const b2 = open(seal(await backup(src2.url, KEY), PASS), PASS);
assert.equal(b2.manifest.counts.order_followups, 0, "a table not made yet is backed up as empty");
await assert.rejects(restore(b2, dst2.url, KEY), /deletion_log: write failed|deletion_log/, "the log can't be dropped silently: the target must have the table");
// logged after the backup: a minute after it was made, whatever the clock says (a fixed date passed on 14.12 at 09:00Z and broke this check)
const after = (ms) => new Date(Date.parse(b2.manifest.at) + ms).toISOString();
src2.db.deletion_log.push({ id: 2, user_id: uid(3), at: after(60000), why: "forget" }, { id: 3, user_id: "not-an-id", at: after(61000), why: "forget" });
const exported = await deletionLog(src2.url, KEY, b2.manifest.at);
assert.deepEqual(exported.rows.map((r) => r.user_id), [uid(3), "not-an-id"], "--since keeps only the rows logged after the backup");
assert.deepEqual(deletedIds(b2, JSON.parse(JSON.stringify(exported))), [uid(4), uid(3)], "ids from the backup and the export; a bad id is dropped");
const ordersOf = (p, i) => p.db.orders.filter((o) => o.user_id === uid(i)).length;
assert.ok(ordersOf(src2, 3) > 0 && ordersOf(src2, 4) > 0, "both customers have specs in the backup");
const r3 = await restore(b2, dst3.url, KEY, { replay: [exported] });
assert.equal(r3.deletedAgain, 2);
for (const i of [3, 4]) {
  assert.equal(ordersOf(dst3, i), 0, `customer ${i}: specs deleted again`);
  assert.ok(!dst3.db.profiles.some((p) => p.id === uid(i)) && !dst3.users.some((x) => x.id === uid(i)), `customer ${i}: profile and account gone`);
  assert.ok(!dst3.db.events.some((e) => e.user_id === uid(i)), `customer ${i}: events gone`);
}
const delivered = new Set(dst3.db.orders.map((o) => o.id));
assert.ok(dst3.db.spec_deliveries.every((d) => delivered.has(d.order_id)), "their deliveries went with the specs");
assert.deepEqual(dst3.db.events.map((e) => e.name).sort(), ["admin_forget", "open", "step"], "the other account's event in the same session, the shared '-' row and other sessions stay");
assert.equal(dst3.users.length, 28);
assert.equal(dst3.db.deletion_log.length, 1, "the log itself is restored");
assert.equal((await restore(b2, dst3.url, KEY, { replay: [exported] }).catch((e) => e)).message.includes("not empty"), true);
// --replay-only, after a restore made some other way (Supabase Pro's dashboard): the log was exported before restoring
await assert.rejects(replayOnly(`https://${LIVE_REF}.supabase.co`, KEY, [exported]), /live project/, "live only when told twice");
for (const k of ["orders", "profiles", "events"]) src2.db[k] = structuredClone(b2.data[k]);
const back5 = (await replayOnly(src2.url, KEY, [exported])).deletedAgain;
assert.equal(back5, 1, "the export's one good id (the bad one dropped)");
assert.equal(ordersOf(src2, 3), 0); assert.ok(ordersOf(src2, 4) > 0, "only the export's customers: customer 4 is in the backup's log, not in this export");

src.srv.close(); dst.srv.close(); src2.srv.close(); dst2.srv.close(); dst3.srv.close();
console.log(`backup and restore drill: ${Object.values(b.manifest.counts).reduce((a, n) => a + n, 0)} rows and accounts round-tripped`);
