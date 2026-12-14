// Backup and restore drill (supabase/BACKUP.md), against two fake Supabase projects on this machine: one full of
// made-up rows, one empty. Backs up the first, seals and opens the file, restores into the second and compares.
// Also: a wrong or short BACKUP_KEY fails, a damaged file is caught, the live project is refused, paging past 1000
// rows works, and the restore refuses a project that already has data.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { backup } from "../tools/backup.mjs";
import { restore, check } from "../tools/restore.mjs";
import { LIVE_REF, open, seal, TABLES } from "../tools/backup-lib.mjs";

const KEY = "service-role-test";
function fakeProject() {
  const db = Object.fromEntries(TABLES.map((t) => [t.name, []])), users = [], seq = {};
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
    const m = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname), t = m && TABLES.find((x) => x.name === m[1]);
    if (!t) return send(404, { message: "no table" });
    const rows = db[t.name];
    if (req.method === "GET") {
      if (/count=exact/.test(req.headers.prefer || "")) return send(200, rows.slice(0, 1), { "content-range": `0-0/${rows.length}` });
      const sorted = [...rows].sort((a, b) => (a[t.order] < b[t.order] ? -1 : a[t.order] > b[t.order] ? 1 : 0));
      const off = +u.searchParams.get("offset"), lim = +u.searchParams.get("limit");
      return send(200, sorted.slice(off, off + lim));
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

src.srv.close(); dst.srv.close();
console.log(`backup and restore drill: ${Object.values(b.manifest.counts).reduce((a, n) => a + n, 0)} rows and accounts round-tripped`);
