// Run: node tests/site-images.test.mjs
// tools/site-images.mjs copies each site product's main picture into this site. This checks the one address rule (only
// https on caesarevents.com itself, under its uploads, so no picture is taken from anywhere else), and that what was copied
// so far (engine/site/pictures.tsv) is present, small, and named in engine/site-catalog.json.
import assert from "node:assert";
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isSiteMedia, readMedia, readList, sniff, download, wanted, MAX_DOWNLOAD } from "../tools/site-images.mjs";

const at = "https://caesarevents.com/wp-content/uploads/2024/01/a.png";
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
// a stand-in for the site: answers by address, records what was asked and whether a body was read
function fakeSite(routes) {
  const log = { asked: [], read: 0 };
  const f = async (u, o) => {
    log.asked.push(u); assert.equal(o.redirect, "manual");
    const r = routes[u] || { status: 404 };
    const h = new Map(Object.entries(r.headers || {}));
    return { status: r.status || 200, ok: (r.status || 200) < 300, headers: { get: (k) => h.get(k) ?? null }, arrayBuffer: async () => { log.read++; return r.body || Buffer.alloc(0); } };
  };
  return { f, log };
}
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let n = 0; const t = (name, f) => { f(); n++; };

t("takes only https pictures under the site's own uploads", () => {
  for (const ok of ["https://caesarevents.com/wp-content/uploads/2023/05/chair.jpg", "https://www.caesarevents.com/wp-content/uploads/2024/01/%D7%9B.webp", "https://caesarevents.com/wp-content/uploads/x/y.PNG"]) assert.ok(isSiteMedia(ok), ok);
  for (const no of [
    "http://caesarevents.com/wp-content/uploads/a.jpg", "https://caesarevents.com.evil.com/wp-content/uploads/a.jpg",
    "https://evil.com/caesarevents.com/wp-content/uploads/a.jpg", "https://user@caesarevents.com/wp-content/uploads/a.jpg",
    "https://caesarevents.com:8443/wp-content/uploads/a.jpg", "https://caesarevents.com/wp-content/uploads/a.jpg?x=1",
    "https://caesarevents.com/wp-content/uploads/../../wp-config.php", "https://caesarevents.com/wp-content/uploads/a.svg",
    "https://caesarevents.com/wp-content/uploads/%2e%2e/a.jpg", "https://caesarevents.com/other/a.jpg", "javascript:alert(1)", "", "not a url",
  ]) assert.ok(!isSiteMedia(no), no);
});
t("every site product has a media id to copy from", () => {
  const media = readMedia(readFileSync(join(root, "engine/site/media.tsv"), "utf8"));
  const site = JSON.parse(readFileSync(join(root, "engine/site-catalog.json"), "utf8")).items;
  const ids = new Set(media.map((m) => m.site_id));
  for (const i of site) assert.ok(ids.has(i.site_id), "no media id for " + i.id);
  assert.equal(ids.size, site.length + site.reduce((a, i) => a + (i.also_site_ids || []).length, 0)); // twins share a picture
});
t("pictures copied so far are present and small, and the catalog names them", () => {
  execFileSync(process.execPath, [join(root, "tools/site-images.mjs"), "--check"], { stdio: "pipe" });
  const f = join(root, "engine/site/pictures.tsv");
  const list = existsSync(f) ? readList(readFileSync(f, "utf8")) : new Map();
  const site = JSON.parse(readFileSync(join(root, "engine/site-catalog.json"), "utf8")).items;
  for (const i of site) assert.equal(i.img, list.has(i.site_id) ? list.get(i.site_id).file : undefined, "img of " + i.id);
  // (25.12) the list picture: a 160 px WebP beside each copied picture, named in the catalog as thumb
  for (const i of site) if (i.thumb) { assert.equal(i.thumb, `assets/products/site/t/${i.site_id}.webp`, "thumb of " + i.id); assert.ok(i.img, "thumb without img: " + i.id); assert.ok(existsSync(join(root, i.thumb)), "missing " + i.thumb); }
});
t("only a real JPEG, PNG or WebP goes on to ImageMagick", () => {
  assert.equal(sniff(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0])), "jpeg");
  assert.equal(sniff(PNG), "png");
  assert.equal(sniff(Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1")), "webp");
  for (const b of ["<svg xmlns='http://www.w3.org/2000/svg'/>", "%!PS-Adobe", "push graphic-context", "GIF89a......", ""]) assert.equal(sniff(Buffer.from(b)), null, b);
});
await (async () => {
  const svg = fakeSite({ [at]: { headers: { "content-type": "image/png" }, body: Buffer.from("<svg onload='x'/>") } });
  await assert.rejects(download(at, svg.f), /not a JPEG, PNG or WebP/); n++;
  const big = fakeSite({ [at]: { headers: { "content-type": "image/png", "content-length": String(MAX_DOWNLOAD + 1) }, body: PNG } });
  await assert.rejects(download(at, big.f), /too big/); assert.equal(big.log.read, 0, "read a body that said it was too big"); n++;
  const off = fakeSite({ [at]: { status: 302, headers: { location: "https://evil.com/a.png" } } });
  await assert.rejects(download(at, off.f), /moved off the site/); assert.deepEqual(off.log.asked, [at], "visited an off-site hop"); n++;
  const odd = fakeSite({ [at]: { status: 301, headers: { location: "/wp-json/wp/v2/users" } } });
  await assert.rejects(download(at, odd.f), /moved off the site/); n++;
  const www = "https://www.caesarevents.com/wp-content/uploads/2024/01/a.png";
  const ok = fakeSite({ [at]: { status: 301, headers: { location: www } }, [www]: { headers: { "content-type": "image/png" }, body: PNG } });
  assert.equal((await download(at, ok.f)).format, "png"); n++;
  const loop = fakeSite({ [at]: { status: 302, headers: { location: at } } });
  await assert.rejects(download(at, loop.f), /too many redirects/); assert.equal(loop.log.asked.length, 4); n++;
})();
// (24.12) the copy takes one picture per piece the app shows, and none for a piece that has the app's own picture
{
  const cat = JSON.parse(readFileSync(join(root, "engine/site-catalog.json"), "utf8"));
  const all = readMedia(readFileSync(join(root, "engine/site/media.tsv"), "utf8"));
  const w = wanted(all, cat), ids = new Set(w.map((r) => r.site_id));
  const own = cat.items.filter((p) => !(p.app_ids && p.app_ids.length));
  assert.equal(w.length, own.length, "one picture per piece without the app's own");
  assert.equal(w.length, 901, "901 pictures to copy (1,070 listings, 972 pieces, 71 with the app's picture)");
  assert.ok(all.length === 1070 && w.length < all.length);
  for (const p of cat.items) {
    if (p.app_ids && p.app_ids.length) assert.ok(!ids.has(p.site_id), `${p.id} has the app's picture`);
    for (const t of p.also_site_ids || []) assert.ok(!ids.has(t), `twin ${t} of ${p.id} is not copied again`);
  }
  n++;
}
console.log(`${n} site picture checks passed`);
