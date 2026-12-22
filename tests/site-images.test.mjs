// Run: node tests/site-images.test.mjs
// tools/site-images.mjs copies each site product's main picture into this site. This checks the one address rule (only
// https on caesarevents.com itself, under its uploads, so no picture is taken from anywhere else), and that what was copied
// so far (engine/site/pictures.tsv) is present, small, and named in engine/site-catalog.json.
import assert from "node:assert";
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isSiteMedia, readMedia, readList } from "../tools/site-images.mjs";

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
  assert.equal(new Set(media.map((m) => m.site_id)).size, site.length);
});
t("pictures copied so far are present and small, and the catalog names them", () => {
  execFileSync(process.execPath, [join(root, "tools/site-images.mjs"), "--check"], { stdio: "pipe" });
  const f = join(root, "engine/site/pictures.tsv");
  const list = existsSync(f) ? readList(readFileSync(f, "utf8")) : new Map();
  const site = JSON.parse(readFileSync(join(root, "engine/site-catalog.json"), "utf8")).items;
  for (const i of site) assert.equal(i.img, list.has(i.site_id) ? list.get(i.site_id).file : undefined, "img of " + i.id);
});
console.log(`${n} site picture checks passed`);
