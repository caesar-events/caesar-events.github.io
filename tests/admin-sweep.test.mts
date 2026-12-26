// Old pictures in storage (supabase/functions/admin/sweep.ts).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { oldPictures, specsFor, idsInNames } from "../supabase/functions/admin/sweep.ts";

let n = 0;
const t = (name: string, fn: () => void) => { try { fn(); n++; } catch (e) { console.error("FAIL: " + name); throw e; } };
const NOW = Date.parse("2027-06-01T00:00:00Z"), ago = (d: number) => new Date(NOW - d * 86400e3).toISOString();
const UID = "11111111-2222-4333-8444-555555555555";
const V1 = "aaaaaaaa-0000-4000-8000-000000000001", V2 = "aaaaaaaa-0000-4000-8000-000000000002", V3 = "aaaaaaaa-0000-4000-8000-000000000003";
const O1 = "bbbbbbbb-0000-4000-8000-000000000001", O2 = "bbbbbbbb-0000-4000-8000-000000000002";

t("a tried picture that never became a spec goes after 30 days", () => {
  const r = oldPictures([{ path: `${UID}/${V3}.jpg`, created_at: ago(31) }, { path: `${UID}/${V3}.p.jpg`, created_at: ago(31) }, { path: `${UID}/${V2}.jpg`, created_at: ago(29) }], [], NOW);
  assert.deepEqual(r, { orphans: [`${UID}/${V3}.jpg`, `${UID}/${V3}.p.jpg`], sent: [] });
});
t("a spec's picture, small copy, 360 and plan stay for 12 months, then go", () => {
  const files = [`${UID}/${V1}.jpg`, `${UID}/${V1}.p.jpg`, `${UID}/${V1}-pano.jpg`, `${UID}/plan-${O1}.png`].map((path) => ({ path, created_at: ago(400) }));
  assert.deepEqual(oldPictures(files, [{ id: O1, visualization_url: V1, created_at: ago(300) }], NOW), { orphans: [], sent: [] });
  assert.deepEqual(oldPictures(files, [{ id: O1, visualization_url: V1, created_at: ago(366) }], NOW).sent.length, 4);
});
t("old top-level pictures follow the same rules", () => {
  const r = oldPictures([{ path: `${V1}.jpg`, created_at: ago(400) }, { path: `${V2}-pano.jpg`, created_at: ago(40) }],
    [{ id: O1, visualization_url: V1, created_at: ago(10) }], NOW);
  assert.deepEqual(r, { orphans: [`${V2}-pano.jpg`], sent: [] });
});
t("a picture used by a newer spec is kept", () => {
  const r = oldPictures([{ path: `${UID}/${V1}.jpg`, created_at: ago(500) }],
    [{ id: O1, visualization_url: V1, created_at: ago(400) }, { id: O2, visualization_url: V1, created_at: ago(20) }], NOW);
  assert.deepEqual(r, { orphans: [], sent: [] });
});
t("a plan whose spec is gone is an orphan after 30 days", () => {
  assert.deepEqual(oldPictures([{ path: `${UID}/plan-${O2}.png`, created_at: ago(31) }], [], NOW).orphans, [`${UID}/plan-${O2}.png`]);
});
t("names it can't read, and bad dates, are left alone", () => {
  const odd = ["notes.txt", `${UID}/x.jpg`, `${UID}/${V1}.png`, `../${V1}.jpg`, `${UID}/${UID}/${V1}.jpg`, `${V1}.jpg.exe`];
  const r = oldPictures([...odd.map((path) => ({ path, created_at: ago(999) })), { path: `${V2}.jpg`, created_at: "soon" }], [{ id: O1, visualization_url: V1, created_at: "x" }], NOW);
  assert.deepEqual(r, { orphans: [], sent: [] });
});
t("the back office counts first and deletes only on a second press, once an hour", () => {
  const idx = readFileSync(new URL("../supabase/functions/admin/index.ts", import.meta.url), "utf8");
  assert.match(idx, /if \(!run\) \{[\s\S]*?return json\(\{ ok: true, orphans: orphans\.length, sent: sent\.length \}\)/);
  assert.match(idx, /insert\(\{ session: "-", name: "admin_sweep", source, props: \{ run, pending: true \} \}\)[\s\S]*\(run \? 3600 : 60\)[\s\S]*count \?\? 0\) > 1/);
  assert.ok(!/limit\(50000\)/.test(idx), "no single query for all specs");
  const page = readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  assert.match(page, /call\('pictures_sweep',run\?\{run:true\}:\{\}\)/);
});
await (async () => {
  // specs looked up a batch at a time, only those the files name; a spec in the second batch still keeps its pictures
  const files = Array.from({ length: 5 }, (_, i) => ({ path: `${UID}/aaaaaaaa-0000-4000-8000-00000000001${i}.jpg`, created_at: ago(100) }))
    .concat([{ path: `${UID}/plan-${O1}.png`, created_at: ago(100) }, { path: "notes.txt", created_at: ago(100) }]);
  assert.deepEqual(idsInNames(files).orders, [O1]);
  assert.equal(idsInNames(files).viz.length, 5);
  const calls: string[] = [];
  const specs = await specsFor(files, async (by, ids) => {
    calls.push(`${by}:${ids.length}`);
    return ids.filter((id) => id.endsWith("14") || id === O1).map((id) => ({ id: by === "id" ? id : "o-" + id, visualization_url: by === "id" ? null : id, created_at: ago(20) }));
  }, 2);
  assert.deepEqual(calls, ["visualization_url:2", "visualization_url:2", "visualization_url:1", "place_photo:2", "place_photo:2", "place_photo:1", "id:1"]);
  const r = oldPictures(files, specs!, NOW);
  assert.equal(r.orphans.length, 4);
  assert.ok(!r.orphans.some((p) => p.includes("00000000001") && p.endsWith("14.jpg")));
  assert.ok(!r.orphans.some((p) => p.includes("plan-")));
  assert.equal(await specsFor(files, async () => null), null);
  n++;
})();
console.log(`admin-sweep: ${n} passed`);
