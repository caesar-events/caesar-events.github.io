// "Delete this customer" in the back office (supabase/functions/admin/forget.ts), with a fake server.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { forgetCustomer, sameEmail, FORGET_PER_HOUR, type ForgetDeps } from "../supabase/functions/admin/forget.ts";

let n = 0;
const t = async (name: string, fn: () => Promise<void> | void) => { try { await fn(); n++; } catch (e) { console.error("FAIL: " + name); throw e; } };

const UID = "11111111-2222-4333-8444-555555555555", ORD = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const VIZ = "99999999-8888-4777-8666-555555555555", VIZ2 = "77777777-6666-4555-8444-333333333333";

function fake(over: Partial<ForgetDeps> = {}) {
  const log: string[] = [];
  const d: ForgetDeps = {
    ownerOf: async (id) => (id === ORD ? UID : null),
    ownersByEmail: async (e) => (e === "dana@example.com" ? [UID] : []),
    profileOf: async () => ({ email: "Dana@Example.com" }),
    ordersOf: async () => [
      { id: ORD, visualization_url: VIZ, created_at: "2027-01-05T10:00:00Z" },
      { id: "o2", visualization_url: VIZ2, created_at: "2025-01-01T10:00:00Z" },
    ],
    folder: async () => [VIZ + ".jpg", "../../etc", "pano 1.jpg", "x.png"],
    removeFiles: async (p) => { log.push("files:" + p.sort().join(",")); return null; },
    deleteEvents: async () => { log.push("events"); return null; },
    deleteLeadLog: async (ids: string[]) => { log.push("lead log:" + ids.length); return null; },
    deleteOrders: async () => { log.push("specs"); return null; },
    deleteCodes: async (e) => { log.push("codes:" + e); return null; },
    deleteUser: async () => { log.push("account"); return null; },
    logDeletion: async (uid, why) => { log.push(`log:${why}`); return null; },
    ...over,
  };
  return { d, log };
}

await t("everything goes, pictures first, in a fixed order", async () => {
  const { d, log } = fake();
  const r = await forgetCustomer(d, ORD, " dana@example.COM ");
  assert.deepEqual(r, { ok: true, orders: 2, files: 4 });
  assert.equal(log.length, 7);
  assert.equal(log[0], "log:forget", "the deletion log row comes before anything is deleted");
  assert.ok(log[1].startsWith("files:"));
  assert.deepEqual(log.slice(2), ["events", "lead log:2", "specs", "codes:dana@example.com", "account"]);
});

await t("the lead log of their specs goes too (notes may hold personal details), before the specs that tie it to them", async () => {
  const seen: string[][] = [];
  const { d, log } = fake({ deleteLeadLog: async (ids: string[]) => { seen.push(ids); return null; } });
  await forgetCustomer(d, ORD, "dana@example.com");
  assert.equal(seen.length, 1); assert.equal(seen[0].length, 2);
  const { d: d2 } = fake({ deleteLeadLog: async () => "boom" });
  const r = await forgetCustomer(d2, ORD, "dana@example.com");
  assert.equal(r.ok, false); assert.deepEqual((r as { done?: string[] }).done, ["pictures", "events"]); // the specs stay, so a second try finds the log again
  void log;
});
await t("the server deletes lead_change rows by the specs' ids", async () => {
  const srv = (await import("node:fs")).readFileSync(new URL("../supabase/functions/admin/index.ts", import.meta.url), "utf8");
  assert.ok(srv.includes('db.from("events").delete().eq("name", "lead_change").in("props->>order", ids.slice(i, i + 200))'));
});

await t("if the deletion log can't be written, nothing is deleted (a restore could bring them back)", async () => {
  const { d, log } = fake({ logDeletion: async () => "no table" });
  assert.deepEqual(await forgetCustomer(d, ORD, "dana@example.com"), { ok: false, error: "server", done: [] });
  assert.equal(log.length, 0);
});

await t("only safe names from their own folder, plus an old order's top-level picture", async () => {
  const { d, log } = fake();
  await forgetCustomer(d, ORD, "dana@example.com");
  const files = log.find((l) => l.startsWith("files:"))!.slice(6).split(",");
  assert.deepEqual(files.sort(), [`${UID}/${VIZ}.jpg`, `${UID}/${VIZ2}.jpg`, `${UID}/x.png`, `${VIZ2}.jpg`].sort());
  assert.ok(!files.some((f) => f.includes("..") || f.includes(" ")));
});

await t("a wrong email deletes nothing", async () => {
  const { d, log } = fake();
  assert.deepEqual(await forgetCustomer(d, ORD, "someone@else.com"), { ok: false, error: "confirm" });
  assert.deepEqual(await forgetCustomer(d, ORD, ""), { ok: false, error: "confirm" });
  assert.equal(log.length, 0);
});

await t("bad input and unknown specs touch nothing", async () => {
  const { d, log } = fake();
  assert.equal((await forgetCustomer(d, "not-a-uuid", "dana@example.com") as { error: string }).error, "input");
  assert.equal((await forgetCustomer(d, ORD, 5) as { error: string }).error, "input");
  assert.equal((await forgetCustomer(d, ORD, "a".repeat(201)) as { error: string }).error, "input");
  assert.equal((await forgetCustomer(d, "bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee", "nobody@example.com") as { error: string }).error, "not found");
  const noProfile = fake({ profileOf: async () => null });
  assert.equal((await forgetCustomer(noProfile.d, ORD, "dana@example.com") as { error: string }).error, "confirm");
  assert.equal(log.length + noProfile.log.length, 0);
});

await t("if storage refuses, nothing else is deleted", async () => {
  const { d, log } = fake({ removeFiles: async () => "storage down" });
  assert.deepEqual(await forgetCustomer(d, ORD, "dana@example.com"), { ok: false, error: "storage" });
  assert.deepEqual(log, ["log:forget"], "logged (the deletion was asked for; a second run finishes it), nothing deleted");
});

await t("a failure halfway says which steps were done and stops", async () => {
  const { d, log } = fake({ deleteOrders: async () => "fk" });
  assert.deepEqual(await forgetCustomer(d, ORD, "dana@example.com"), { ok: false, error: "server", done: ["pictures", "events", "lead log"] });
  assert.ok(!log.includes("account") && !log.some((l) => l.startsWith("codes")));
});

await t("a customer with no pictures still goes, without calling storage", async () => {
  const { d, log } = fake({ folder: async () => [], ordersOf: async () => [{ id: ORD, visualization_url: null, created_at: "2026-12-10T10:00:00Z" }] });
  assert.deepEqual(await forgetCustomer(d, ORD, "dana@example.com"), { ok: true, orders: 1, files: 0 });
  assert.deepEqual(log, ["log:forget", "events", "lead log:1", "specs", "codes:dana@example.com", "account"]);
});

await t("a run that stopped after the specs were gone is finished by a second run, found by email", async () => {
  let specsGone = false, accountTries = 0;
  const { d, log } = fake({
    ownerOf: async (id) => (id === ORD && !specsGone ? UID : null),
    ordersOf: async () => (specsGone ? [] : [{ id: ORD, visualization_url: VIZ, created_at: "2027-01-05T10:00:00Z" }]),
    deleteOrders: async () => { specsGone = true; log.push("specs"); return null; },
    deleteUser: async () => (++accountTries === 1 ? "auth down" : (log.push("account"), null)),
  });
  assert.deepEqual(await forgetCustomer(d, ORD, "dana@example.com"), { ok: false, error: "server", done: ["pictures", "events", "lead log", "specs", "codes"] });
  const again = await forgetCustomer(d, ORD, "Dana@Example.com");
  assert.equal(again.ok, true);
  assert.equal((again as { orders: number }).orders, 0);
  assert.equal(log.filter((l) => l === "account").length, 1);
});

await t("the form without a spec finds the customer by email, but only when exactly one account has it", async () => {
  const one = fake();
  assert.equal((await forgetCustomer(one.d, "", "dana@example.com")).ok, true);
  assert.equal((await forgetCustomer(fake().d, undefined, "dana@example.com")).ok, true);
  const two = fake({ ownersByEmail: async () => [UID, "22222222-2222-4333-8444-555555555555"] });
  assert.deepEqual(await forgetCustomer(two.d, "", "dana@example.com"), { ok: false, error: "not found" });
  assert.equal(two.log.length, 0);
  const none = fake();
  assert.deepEqual(await forgetCustomer(none.d, "", "nobody@example.com"), { ok: false, error: "not found" });
  assert.equal(none.log.length, 0);
});

await t("email match is exact apart from case and spaces", () => {
  assert.ok(sameEmail("A@B.co", " a@b.co "));
  assert.ok(!sameEmail("a@b.co", "a@b.com"));
  assert.ok(!sameEmail("", ""));
  assert.ok(!sameEmail(null, "a@b.co"));
});

await t("the back office wires it with a limit, a typed confirmation and the warning", () => {
  assert.ok(FORGET_PER_HOUR > 0 && FORGET_PER_HOUR <= 20);
  const idx = readFileSync(new URL("../supabase/functions/admin/index.ts", import.meta.url), "utf8");
  assert.match(idx, /customer_forget/);
  assert.match(idx, /insert\(\{ session: "-", name: "admin_forget", source, props: \{ pending: true \} \}\)[\s\S]*count \?\? 0\) > FORGET_PER_HOUR/);
  assert.ok(idx.indexOf("pending: true") < idx.indexOf("forgetCustomer(forgetDeps"), "the try is written down before anything is deleted");
  assert.ok(!/admin_forget"[^\n]*email/.test(idx), "the log keeps no email");
  const page = readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  assert.match(page, /call\('customer_forget',\{id,email:f\.email\.value\}\)/);
  assert.match(page, /אי אפשר לבטל את זה/);
  assert.match(page, /ה-CRM לא נמחקים מכאן/);
});

console.log(`admin-forget: ${n} passed`);
