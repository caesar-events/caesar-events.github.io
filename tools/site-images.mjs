#!/usr/bin/env node
// Copies the main picture of each product on caesarevents.com into this site (assets/products/site/), so the app never
// loads a picture from another host (the pages' security policy allows only this site, and hotlinking would break the
// day Caesar's site changes a file).
//
// Input: engine/site/media.tsv (the product's id on the site, then its main picture's media id; read 22.12).
// Steps, for each product not copied yet:
//   1. asks the site's public media list for the picture's address (wp-json/wp/v2/media, 50 ids a call);
//   2. keeps the address only when it is https on caesarevents.com itself, under /wp-content/uploads/ (isSiteMedia);
//   3. downloads it (an image, at most 8 MB, whose first bytes are a JPEG, PNG or WebP; redirects followed by hand, at
//      most 3, each one checked) and, when ImageMagick or macOS sips is there, makes it at most 480 px on its
//      longer side as a JPEG (quality 75), so the whole set stays small;
//   4. writes assets/products/site/<site id>.jpg and a line in engine/site/pictures.tsv (site id, file, bytes).
// Then node tools/site-catalog.mjs puts the file's path on each product (img).
//
// Run on a computer that can open caesarevents.com (the cloud machines the teams use cannot):
//   node tools/site-images.mjs            copy what is missing (safe to stop and run again: it carries on)
//   node tools/site-images.mjs --limit 20 copy at most 20, to try it first
//   node tools/site-images.mjs --check    no network: every line in pictures.tsv has its file, and no file is too big
//   node tools/site-images.mjs --thumbs   no network: makes the 160 px WebP list picture (t/<id>.webp) of each copied picture
// Needs Node 18 or newer. Nothing here sends anything anywhere: it only reads the site's public pages.
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA = join(ROOT, "engine/site/media.tsv");
const LIST = join(ROOT, "engine/site/pictures.tsv");
const DIR = join(ROOT, "assets/products/site");
export const SITE = "https://caesarevents.com";
export const MAX_DOWNLOAD = 8 * 1024 * 1024;
export const MAX_KEPT = 120 * 1024; // a kept file over this is a sign the shrink step did not run
// (24.12) 480 px, quality 75: the app's own product pictures are about 330 px tall and 13 KB, and they serve the screens
// and the event picture well; 480 px keeps a margin for sharp phone screens at about a third of the 800 px weight.
const SIDE = 480, QUALITY = 75;
// (25.12, design) the list rows show a piece at 64 px (56 on a 360 phone) and the spec rows at 44: a 160 px WebP (about 1.5 KB)
// beside each picture keeps the "all equipment" window light; the 480 px one stays for anything shown big and the event picture.
export const THUMB = 160, THUMB_MAX = 16 * 1024;
const TDIR = join(DIR, "t");

// the only addresses taken: https, the site's own host (with or without www), no port, no user, no query, under uploads
export function isSiteMedia(addr) {
  let u;
  try { u = new URL(addr); } catch { return false; }
  if (u.protocol !== "https:" || u.username || u.password || u.port || u.search || u.hash) return false;
  if (u.hostname !== "caesarevents.com" && u.hostname !== "www.caesarevents.com") return false;
  if (!u.pathname.startsWith("/wp-content/uploads/") || u.pathname.includes("..") || u.pathname.includes("%2")) return false;
  return /\.(?:jpe?g|png|webp)$/i.test(u.pathname);
}

export function readMedia(text) {
  return text.split("\n").filter((l) => l.trim()).map((l) => { const [s, m] = l.split("\t"); return { site_id: Number(s), media_id: Number(m) }; })
    .filter((r) => r.site_id > 0 && r.media_id > 0);
}
// (24.12) only the pictures the app shows: one per piece in engine/site-catalog.json (a twin listing is shown once, under
// the piece's own id), app pieces included since 26.12 (below).
// That is 901 of the 1,070 listings.
export function wanted(media, catalog) {
  // (26.12) a piece that is also an app piece gets Caesar's picture too: the customer now finds and picks it as a site piece
  // (coordinator: all 972 findable), and Noam asked for Caesar's photo wherever the site has one
  const need = new Set((catalog.items || []).map((p) => Number(p.site_id)));
  return media.filter((r) => need.has(r.site_id));
}
export function readList(text) {
  const m = new Map();
  for (const l of text.split("\n").filter((x) => x.trim())) { const [s, file, bytes] = l.split("\t"); m.set(Number(s), { file, bytes: Number(bytes) }); }
  return m;
}
function writeList(map) {
  const rows = [...map.entries()].sort((a, b) => a[0] - b[0]).map(([s, r]) => `${s}\t${r.file}\t${r.bytes}`);
  writeFileSync(LIST, rows.join("\n") + (rows.length ? "\n" : ""));
}

function check() {
  const list = existsSync(LIST) ? readList(readFileSync(LIST, "utf8")) : new Map();
  const bad = [];
  for (const [s, r] of list) {
    const p = join(ROOT, r.file);
    if (!/^assets\/products\/site\/\d+\.jpg$/.test(r.file)) bad.push(`${s}: odd file name ${r.file}`);
    else if (!existsSync(p)) bad.push(`${s}: ${r.file} is missing`);
    else if (statSync(p).size > MAX_KEPT) bad.push(`${s}: ${r.file} is ${statSync(p).size} bytes (over ${MAX_KEPT})`);
  }
  let thumbs = 0;
  for (const [s] of list) {
    const t = join(TDIR, `${s}.webp`);
    if (!existsSync(t)) continue;
    thumbs++;
    if (statSync(t).size > THUMB_MAX) bad.push(`${s}: t/${s}.webp is ${statSync(t).size} bytes (over ${THUMB_MAX})`);
  }
  if (bad.length) { console.error(bad.join("\n")); process.exit(1); }
  console.log(`${list.size} pictures listed, all present and small; ${thumbs} list pictures`);
}

function shrinker() {
  for (const [cmd, args] of [["magick", ["-version"]], ["convert", ["-version"]], ["sips", ["--help"]]]) {
    if (spawnSync(cmd, args, { stdio: "ignore" }).status === 0) return cmd;
  }
  return null;
}
function shrink(tool, src, out, format) {
  const r = tool === "sips"
    ? spawnSync("sips", ["-Z", String(SIDE), "-s", "format", "jpeg", "-s", "formatOptions", String(QUALITY), src, "--out", out], { stdio: "ignore" })
    : spawnSync(tool, [`${format}:${src}`, "-auto-orient", "-strip", "-resize", `${SIDE}x${SIDE}>`, "-background", "white", "-flatten", "-quality", String(QUALITY), out], { stdio: "ignore" });
  return r.status === 0 && existsSync(out);
}

const onSite = (u) => u.protocol === "https:" && (u.hostname === "caesarevents.com" || u.hostname === "www.caesarevents.com") && !u.port && !u.username && !u.password;

// asks the site once, following at most 3 redirects by hand, each one checked before it is visited: the same host for the
// media list, and the uploads rule (isSiteMedia) for a picture
export async function get(addr, asJson, fetchImpl = fetch) {
  for (let i = 0; i < 3; i++) {
    try {
      let at = addr, r;
      for (let hop = 0; ; hop++) {
        r = await fetchImpl(at, { headers: { accept: asJson ? "application/json" : "image/*" }, redirect: "manual" });
        if (r.status < 300 || r.status > 399) break;
        if (hop === 3) throw new Error(`moved off the site: too many redirects for ${addr}`);
        const next = new URL(r.headers.get("location") || "", at);
        if (!onSite(next) || (!asJson && !isSiteMedia(next.href))) throw new Error(`moved off the site: ${addr}`);
        at = next.href;
      }
      if (r.ok) return r;
      if (r.status < 500 && r.status !== 429) throw new Error(`${r.status} for ${addr}`);
    } catch (e) { if (i === 2 || /^moved off|^\d{3} for/.test(e.message)) throw e; }
    await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)));
  }
  throw new Error(`no answer for ${addr}`);
}

// what the file really is, by its first bytes: only JPEG, PNG and WebP are passed on (never SVG, PostScript and the like,
// which ImageMagick would otherwise read by their content)
export function sniff(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length > 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "webp";
  return null;
}

// one picture from the site: an image type, its size checked before it is read, and its first bytes a JPEG, PNG or WebP
export async function download(addr, fetchImpl = fetch) {
  if (!isSiteMedia(addr)) throw new Error("address not on the site's uploads");
  const pic = await get(addr, false, fetchImpl);
  if (!/^image\//.test(pic.headers.get("content-type") || "")) throw new Error("not an image");
  const said = Number(pic.headers.get("content-length") || 0);
  if (said > MAX_DOWNLOAD) throw new Error(`too big (${said} bytes)`);
  const body = Buffer.from(await pic.arrayBuffer());
  if (body.length > MAX_DOWNLOAD) throw new Error(`too big (${body.length} bytes)`);
  const format = sniff(body);
  if (!format) throw new Error("not a JPEG, PNG or WebP");
  return { body, format };
}

// the list picture of each copied one, made here from the 480 px file (needs ImageMagick: sips writes no WebP)
function thumbs() {
  const tool = ["magick", "convert"].find((c) => !spawnSync(c, ["-version"], { stdio: "ignore" }).error);
  if (!tool) { console.error("Needs ImageMagick (magick or convert) for the WebP list pictures."); process.exit(1); }
  mkdirSync(TDIR, { recursive: true });
  const list = existsSync(LIST) ? readList(readFileSync(LIST, "utf8")) : new Map();
  let made = 0;
  for (const [s, r] of list) {
    const src = join(ROOT, r.file), out = join(TDIR, `${s}.webp`);
    if (!existsSync(src) || existsSync(out)) continue;
    const res = spawnSync(tool, [src, "-strip", "-resize", `${THUMB}x${THUMB}>`, "-quality", "72", out], { stdio: "ignore" });
    if (res.status === 0 && existsSync(out)) made++;
  }
  console.log(`made ${made} list pictures (${THUMB} px WebP) in assets/products/site/t`);
}

async function copy(limit) {
  const tool = shrinker();
  if (!tool) { console.error("Needs ImageMagick (magick or convert) or macOS sips to make the pictures small. Install one, then run again."); process.exit(1); }
  mkdirSync(DIR, { recursive: true });
  const media = wanted(readMedia(readFileSync(MEDIA, "utf8")), JSON.parse(readFileSync(join(ROOT, "engine/site-catalog.json"), "utf8")));
  const list = existsSync(LIST) ? readList(readFileSync(LIST, "utf8")) : new Map();
  const todo = media.filter((r) => !list.has(r.site_id) || !existsSync(join(ROOT, list.get(r.site_id).file))).slice(0, limit);
  console.log(`${media.length} pictures to have (one per piece the app shows from the site), ${media.length - todo.length} already copied, copying ${todo.length} now`);
  let done = 0; const skipped = [];
  for (let i = 0; i < todo.length; i += 50) {
    const part = todo.slice(i, i + 50);
    const ids = [...new Set(part.map((r) => r.media_id))];
    const res = await get(`${SITE}/wp-json/wp/v2/media?include=${ids.join(",")}&per_page=50&_fields=id,source_url`, true);
    const addr = new Map((await res.json()).map((m) => [Number(m.id), String(m.source_url || "")]));
    for (const r of part) {
      const a = addr.get(r.media_id);
      if (!a || !isSiteMedia(a)) { skipped.push(`${r.site_id} (media ${r.media_id}): ${a ? "address not on the site's uploads" : "no address"}`); continue; }
      try {
        const { body, format } = await download(a);
        const tmp = join(DIR, `.${r.site_id}.src`), out = join(DIR, `${r.site_id}.jpg`), part2 = join(DIR, `.${r.site_id}.jpg`);
        writeFileSync(tmp, body);
        const ok = shrink(tool, tmp, part2, format);
        rmSync(tmp, { force: true });
        if (!ok) throw new Error("could not make it small");
        renameSync(part2, out);
        list.set(r.site_id, { file: `assets/products/site/${r.site_id}.jpg`, bytes: statSync(out).size });
        done++;
      } catch (e) { skipped.push(`${r.site_id}: ${e.message}`); }
      await new Promise((ok) => setTimeout(ok, 250)); // gentle on Caesar's site
    }
    writeList(list); // after each 50, so a stop keeps what was copied
    console.log(`  ${Math.min(i + 50, todo.length)} / ${todo.length}`);
  }
  writeList(list);
  console.log(`copied ${done}; ${list.size} of ${media.length} products have a picture now`);
  if (skipped.length) console.log(`not copied (${skipped.length}):\n  ${skipped.join("\n  ")}`);
  thumbs();
  console.log("Next: node tools/site-catalog.mjs, then sh tools/test.sh, then commit assets/products/site, engine/site/pictures.tsv and engine/site-catalog.json.");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  if (args.includes("--check")) check();
  else if (args.includes("--thumbs")) thumbs();
  else {
    const at = args.indexOf("--limit");
    const limit = at >= 0 ? Math.max(1, Number(args[at + 1]) || 1) : Infinity;
    copy(limit).catch((e) => { console.error(`stopped: ${e.message}. What was copied is kept; run again to carry on.`); process.exit(1); });
  }
}
