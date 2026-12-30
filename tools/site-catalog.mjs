#!/usr/bin/env node
// Builds engine/site-catalog.json: the equipment on caesarevents.com that the app arranges at an event (the CEO asked, 22.12,
// that everything on the site be in the app too; Noam 22.12: all of it). Read 22.12: chairs, tables, bars, buffets and counters,
// event extras (cloths, parasols, heating) and tableware with kitchen equipment (598 pieces). Read 23.12: the rest
// (sofas, armchairs, low seating, Indonesian and teak furniture, stools, furniture ideas, decor, stages, pergolas, caravans).
// Some names on the site run sizes together ("גדולקטן"); those were written with a slash ("גדול/קטן").
//
// Source: engine/site/<category>.tsv, one product a line: the site's product id, its Hebrew name exactly as the site shows it,
// and (kids' seats only) the size the product page gives. engine/site/sizes.tsv adds the size and seats from the product
// pages' descriptions (tables, chairs, bar and side tables so far). Read 22.12 from the site's public product list (WooCommerce
// Store API), category by category. engine/site/leaf-ids.txt lists which product ids sit in the narrower categories that two
// files share (a category number, then its product ids).
//
// No prices: the site list was read without them and nothing here has a price field (Noam 22.12: no prices, period).
// Pictures: engine/site/media.tsv gives each product's main picture on the site by its media id (read 22.12 from the site's
// public product list, wp/v2/product featured_media). tools/site-images.mjs (run on a computer that can open the site) copies
// one picture per piece shown here into assets/products/site/<site id>.jpg and lists it in engine/site/pictures.tsv; a
// product with a copied picture then gets img here. Every folder's files are described in engine/site/README.md.
// Who reads the output: the customer's whole-catalog sheet and "another model" (ui/catalog.js, loaded when first needed),
// the event picture (viz/viz.js), the api through its slim copy supabase/functions/api/engine/site.json (written here with
// --slim, and by tools/sync-engine.sh), and launch day's optional products rows (--sql). The quantity engine never reads it:
// a site piece is on a list only when the customer picks it (tests/site-never-auto.test.js).
//
// Run: node tools/site-catalog.mjs          (writes engine/site-catalog.json)
//      node tools/site-catalog.mjs --check  (fails if the file is out of date)
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(ROOT, "engine/site");
const OUT = join(ROOT, "engine/site-catalog.json");

// the site's categories, as the site names them (the file name says which ones a file holds)
export const SITE_CATS = {
  42: "כיסאות · כיסא גובה רגיל", 41: "כיסאות · כיסאות בר", 55: "כיסאות · כיסאות לילדים",
  49: "שולחנות · שולחנות מפוארים", 48: "שולחנות · שולחנות פלטה (מצריכים מפה)", 47: "שולחנות · עד 4 אנשים (בר/בית-קפה)", 53: "שולחנות · שולחנות צד/סלון",
  39: "מזנונים, ברי משקאות ודלפקים", 36: "ציוד משלים לאירוע",
  69: "כלי אוכל וציוד מטבח · כוסות + שתייה חמה", 66: "כלי אוכל וציוד מטבח · כלים קבלת פנים",
  67: "כלי אוכל וציוד מטבח · ציוד לחימום ולקירור + ציוד מטבח", 65: "כלי אוכל וציוד מטבח · צלחות, קערות, מגשים וסכו\"ם",
  // the rest of the site (Noam 22.12, "הכל"): read 23.12
  52: "ספות", 78: "כורסאות", 43: "ישיבה נמוכה, גן ואלטרנטיבי", 54: "ריהוט אינדונזי", 77: "קולקציית טק",
  59: "רעיונות ריהוט", 91: "הדומים ושרפרפים", 70: "גם את זה תוכלו למצוא בקיסר · כלי עיצוב",
  61: "גם את זה תוכלו למצוא בקיסר · במות ובינויים", 21: "גם את זה תוכלו למצוא בקיסר · קיסר קד\"מ",
  60: "פרגולות ובינויים", 114: "קרונות",
};
// which file each category's products came from, and the order a product shared by two files is kept in
const FILES = ["42", "41", "55", "49_48", "47_53", "39", "36", "69_66", "68_67_64_65",
  "52_78", "43", "54_77", "59_91", "70", "61_21", "60_114"];

// event-kinds.tsv: the site's product id, a tab, the event kinds where the piece is not offered, joined by commas
export function readSkipKinds(text) {
  const KINDS = new Set(["brit", "henna", "enlist", "birthday", "family", "mitzvah", "mimouna", "bachelorette", "toast", "wedding", "company", "holiday", "other"]);
  const m = new Map();
  for (const line of String(text).split("\n")) {
    const [id, kinds] = line.split("\t"); if (!/^\d+$/.test(id || "")) continue;
    const ks = String(kinds || "").split(",").map((k) => k.trim()).filter((k) => KINDS.has(k));
    if (ks.length) m.set(Number(id), ks);
  }
  return m;
}
export function readTsv(text) {
  return text.split("\n").filter((l) => l.trim()).map((l) => {
    const [id, name, size] = l.split("\t");
    return { site_id: Number(id), name: name.replace(/\s+/g, " ").trim(), size: (size || "").trim() };
  });
}
export function readLeaves(text) {
  const m = new Map();
  for (const l of text.split("\n").filter((x) => x.trim())) { const [cat, ...ids] = l.trim().split(/\s+/); for (const id of ids) m.set(Number(id), Number(cat)); }
  return m;
}

// the app's own groups (engine/catalog.json), plus two this list needs: kitchen (ovens, fridges, hot plates) and decor
export function groupOf(name, cat) {
  const n = name;
  if (cat === 42 || cat === 55) return "seating";
  if (cat === 41) return "bar";
  if (cat === 49 || cat === 48) return "tables";
  if (cat === 47) return /(?:^|[\s(/])בר(?:[\s)/]|$)/.test(n) ? "bar" : "tables"; // the word בר, not the letters in מברזל
  if (cat === 53) return "lounge";
  if (cat === 39) {
    if (/^בר משקאות/.test(n)) return "bar";
    if (/מבנה|בינוי|ייצור/.test(n)) return "custom";
    if (/דלפק|קאונטר|עמדת מארחת/.test(n)) return "service";
    return "buffet";
  }
  if (cat === 36) {
    if (/מפה|מפות|מפיות|כריות|מחצלת|שטיח/.test(n)) return "textile";
    if (/שמשי|פטריית חימום|מנורת חימום|מאוורר|מצנן|גזיבו/.test(n)) return "comfort";
    if (/בריכה|ישיבה|פוף|הדום/.test(n)) return "lounge";
    if (/עגלת/.test(n)) return "buffet";
    if (/דיספליי|כיסא תינוק/.test(n)) return /כיסא/.test(n) ? "seating" : "buffet";
    if (/פח|כיור|דוכן נואמים|מעמד|כספת|תיבת|עמדת הטענה/.test(n)) return "service";
    return "decor";
  }
  if (cat === 67) return "kitchen";
  // 23.12: sofas, armchairs, low seating, Indonesian and teak furniture, stools, furniture ideas, decor, stages, pergolas
  if (cat === 52 || cat === 78) return "lounge";
  if (cat === 43 || cat === 54 || cat === 77 || cat === 91) {
    if (/^(?:כרי(?:ות|ת)|מחצלת|שטיח)/.test(n)) return "textile"; // a cushion set, not a chair that comes with a cushion
    if (/^שמשי/.test(n)) return "comfort";
    if (/^(?:כסא|כיסא) בר/.test(n)) return "bar";
    if (/^מזנונים|^קאונטר/.test(n)) return /^קאונטר/.test(n) ? "service" : "buffet";
    if (/^מחיצות|^ארגזי שוק/.test(n)) return "decor";
    return "lounge";
  }
  if (cat === 59) { // the site's furniture ideas: ready sets and looks
    if (/^שולחן בר/.test(n)) return "bar";
    if (/^שולחן/.test(n)) return "tables";
    if (/^כיסא כלה/.test(n)) return "seating";
    if (/^כיסא במבוק/.test(n)) return "lounge";
    return "decor";
  }
  if (cat === 70) return /אנדרפלייט/.test(n) ? "tableware" : "decor";
  if (cat === 61 || cat === 21) return "custom";
  if (cat === 114) return "service";
  if (cat === 60) return /^בדים|הצללות/.test(n) ? "comfort" : /^מיטת/.test(n) ? "lounge" : "custom";
  return "tableware";
}

// a size the name itself gives: (200/80), 120/120, קוטר 75ס"מ, 1.6מ', 3/3מ
export function sizeFromName(name) {
  const m = name.match(/\(?(\d{2,3})\/(\d{2,3})\)?/) || name.match(/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)מ/);
  if (m) return m[1] + "/" + m[2];
  const d = name.match(/קוטר\s*(\d+(?:\.\d+)?)\s*(?:ס["״]מ|מ['׳]?|מטר)?/);
  if (d) return "קוטר " + d[1];
  const l = name.match(/(\d(?:\.\d)?)\s*מ['׳)]/);
  return l ? l[1] + " מ׳" : "";
}

// compare names and the app's source links the same way: no spaces or punctuation, and final letters as plain ones
// (the site's links spell סכו"ם as סכומ)
const FINAL = { "ך": "כ", "ם": "מ", "ן": "נ", "ף": "פ", "ץ": "צ" };
const norm = (s) => String(s || "").replace(/[\s\-–/()'"״׳,.]+/g, "").replace(/[ךםןףץ]/g, (c) => FINAL[c]).toLowerCase();

export function readMedia(text) {
  return new Map(text.split("\n").filter((l) => l.trim()).map((l) => l.trim().split(/\s+/).map(Number)));
}

// pictures copied into this site by tools/site-images.mjs: site id, then the file (assets/products/site/<id>.jpg)
export function readPictures(text) {
  return new Map(text.split("\n").filter((l) => l.trim()).map((l) => { const [s, f] = l.split("\t"); return [Number(s), f]; }));
}
// sizes and seats from each product's own page on the site (its description), read 22.12, tables first:
// site id, the size in short Hebrew (centimetres), and how many people it seats where the page says ("6-8")
export function readSizes(text) {
  return new Map(text.split("\n").filter((l) => l.trim()).map((l) => { const [s, size, seats] = l.split("\t"); return [Number(s), { size: (size || "").trim(), seats: (seats || "").trim() }]; }));
}

// the app's pieces that the site sells under another name, matched by hand from both product pages (22.12): site id, app id.
// The name and link match above finds the rest.
export function readSameAs(text) {
  return new Map(text.split("\n").filter((l) => l.trim()).map((l) => { const [s, a] = l.split("\t"); return [Number(s), a.trim()]; }));
}

// How many sit at a site table (23.12, for the screen's "another model" choice): the CEO's own count when the table is one of
// the app's (rules.json per_table), else the low end of what its page says ("8-10" is 8, so the list never has too few
// tables), else an estimate from its size, built from the site's own counts for the tables whose pages give one:
// a round top 75 cm or less 4, 120 cm 6, 140 to 180 cm 8, 200 cm and more 10; a square 80 cm or less 4, 120 cm 8, 160 cm 10;
// a long top 60 to 70 cm wide 6, 80 cm wide or more and 200 cm long or more 10. Pieces that are not for eating at
// (a DJ stand, a pergola, a catering worktop, a low lounge top) get none.
// (30.12, Noam: "הכלל אצבע החדש זה 10 בשולחן תמיד") rules.per_table_all: a site table that can be a dining model seats that many. A small
// top whose own count is under rules.per_table_all_from (a 75 cm round for 4, a 120 cm for 6) cannot sit 10, so it is no "another model":
// the rep sizes it as an add-on, as with a bar-height table. Which pieces count as dining tables still follows the rules below.
export function seatsOf(item, rules = {}) {
  const r = seatsBy(item, rules);
  if (!r.per_table || !rules.per_table_all || item.group !== "tables") return r; // a bar table keeps its own count (bar seats are on top)
  return r.per_table_from === "rules" || r.per_table >= (rules.per_table_all_from || 0) ? { per_table: rules.per_table_all, per_table_from: "rules" } : {};
}
function seatsBy(item, rules = {}) {
  const per = rules.per_table || {};
  for (const a of item.app_ids || []) if (rules.no_model && rules.no_model[a]) return {}; // (30.12) no model, an extra only
  for (const a of item.app_ids || []) if (per[a]) return { per_table: per[a], per_table_from: "rules" };
  if (!(item.group === "tables" || (item.group === "bar" && /^שולחן/.test(item.name)))) return {};
  if (/עמדה|פרגולה|עבודה|קייטרינג|פינת פוטון/.test(item.name) && !item.seats) return {};
  // (24.12, quality pass) a ring made of segments, a snake or a modular table: the page's seats are for a whole set of
  // pieces, so a count "per table" would order too few or too many; and a table only at bar height (110) is no dining
  // table for regular chairs. Neither gets a seat count, so neither can be "another model"; the rep sizes them as add-ons.
  if (/מקטע|נחש|מודולרי/.test(item.name)) return {};
  if (item.group === "tables" && (/בגובה בר/.test(item.name) || (/גובה 110(?![0-9])/.test(item.size || "") && !/75/.test(item.size || "")))) return {};
  const lo = (item.seats || "").match(/^(\d{1,2})/);
  if (lo) return { per_table: Number(lo[1]), per_table_from: "page" };
  const z = item.size || "";
  if (/גובה (?:30|50)(?![0-9–-])/.test(z) && !/גובה 30–110/.test(z)) return {}; // a low lounge top
  const d = z.match(/קוטר (\d{2,3})/);
  if (d) { const n = +d[1]; return { per_table: n <= 80 ? 4 : n < 140 ? 6 : n < 200 ? 8 : 10, per_table_from: "size" }; }
  const r = z.match(/(\d{2,3})\/(\d{2,3})/);
  if (r) {
    const [L, W] = [Math.max(+r[1], +r[2]), Math.min(+r[1], +r[2])];
    if (L - W < 20) return { per_table: L <= 80 ? 4 : L < 160 ? 8 : 10, per_table_from: "size" };
    return { per_table: W < 80 ? 6 : L >= 200 ? 10 : 6, per_table_from: "size" };
  }
  return {};
}

// (25.12, UX's list walk) a few of Caesar's names read oddly alone on a list row. The shown name is cleaned only where the
// meaning stays the same; site_name keeps the site's own words. 6785 is a curved counter with a travertine top (its picture).
export const NAME_FIX = {
  6785: "דלפק טרוונטין",
  1566: "דלפק אלון אמורפי",
  806: "דלפק עץ וברזל",
  3028: "מפות ומפיות סאטן",
  3029: "מפות ומפיות כותנה",
  3030: "מפה, מפות ומפיות פשתן",
  3025: "שטיח מרוקאי או בדואי",
  2983: "שטיחון בדואי או מרוקאי",
  // (26.12) the English "Bowl" beside the Hebrew word for it, a lone English word, and a list with no spaces after its commas
  2864: "קערית דגם SERRA צבע אפור",
  2865: "קערית דגם SERRA צבע אבן",
  2866: "קערית דגם SERRA צבע חול",
  2789: "צלוחית מלאמין", // shallow, in the reception dishes (its picture)
  6616: "קערית מלאמין", // the deeper bowl, in plates and bowls (its picture)
  1699: "פינת ישיבה בחוץ", // "Outdoor" on the site; its picture is an outdoor sofa corner
  3307: "אנדרפלייט מתכת: כסף, זהב, ברונזה",
};

export function build(files, leaves, appCatalog, media = new Map(), pictures = new Map(), sizes = new Map(), sameAsSite = new Map(), rules = {}) {
  const seen = new Map();
  const app = Object.values(appCatalog.items);
  // the app's products that came from the site, by their source link (the site cuts long links short, so a prefix counts)
  const slugs = app.filter((a) => a.source_url).map((a) => [norm(decodeURIComponent(a.source_url.split("/product/")[1] || "")), a.id]);
  const byName = new Map(app.map((a) => [norm(a.name), a.id]));
  const leafCats = new Set(leaves.values());
  const sameAs = (key) => { const ids = slugs.filter(([s]) => s && (key === s || (s.length >= 20 && key.startsWith(s)))).map(([, id]) => id); const n = byName.get(key); if (n && !ids.includes(n)) ids.push(n); return ids; };
  const twins = new Map(); // the same piece that the site lists twice, under two product ids: same name and same picture
  for (const f of FILES) {
    const cats = f.split("_").map(Number);
    for (const p of readTsv(files[f])) {
      if (seen.has(p.site_id)) continue; // a product in two of the site's categories is listed once, under the first
      const twinKey = norm(p.name) + "|" + (media.get(p.site_id) || "");
      const twin = media.get(p.site_id) && twins.get(twinKey);
      if (twin) { if (!twin.also_site_ids?.includes(p.site_id)) (twin.also_site_ids ||= []).push(p.site_id); continue; } // shown once; the rep sees both ids
      // in a file that holds two or more categories, a product not listed under a narrower one is in the one left over
      const cat = leaves.get(p.site_id) || cats.filter((c) => !leafCats.has(c)).pop() || cats[0];
      const key = norm(p.name);
      const item = { id: "site-" + p.site_id, site_id: p.site_id, name: p.name, group: groupOf(p.name, cat), site_category: SITE_CATS[cat] || SITE_CATS[cats[0]] };
      const page = sizes.get(p.site_id) || {};
      const size = page.size || p.size || sizeFromName(p.name); // the product page beats the name
      if (size) item.size = size;
      if (page.seats) item.seats = page.seats;
      if (media.get(p.site_id)) item.site_media_id = media.get(p.site_id);
      if (pictures.get(p.site_id)) item.img = pictures.get(p.site_id);
      // (25.12, design) a 160 px WebP for the list rows (64 px on screen), made from the copied picture: assets/products/site/t/<id>.webp
      if (item.img && existsSync(join(ROOT, "assets/products/site/t", p.site_id + ".webp"))) item.thumb = "assets/products/site/t/" + p.site_id + ".webp";
      const same = sameAs(key);
      const hand = sameAsSite.get(p.site_id);
      if (hand && Object.hasOwn(appCatalog.items, hand) && !same.includes(hand)) same.push(hand);
      if (same.length) item.app_ids = same; // already in the app's catalog (engine/catalog.json) under these ids
      Object.assign(item, seatsOf(item, rules));
      if (/עם כיסא/.test(p.name)) item.with_chairs = true; // a set: the site's page sells the table with its chairs
      // "another model" (23.12, the same rule as UX's screen, #708): a dining table with a seat count up to 40 and no chairs of
      // its own, or a regular-height chair that is not a pouf, stool or footstool. Only a model can take the app's place.
      if ((item.group === "tables" && item.per_table > 0 && item.per_table <= 40 && !item.with_chairs) ||
        (item.group === "seating" && /כיסא גובה רגיל/.test(item.site_category || "") && !/^(?:הדום|שרפרף|פוף)/.test(p.name))) item.model = true;
      if (NAME_FIX[p.site_id]) { item.site_name = item.name; item.name = NAME_FIX[p.site_id]; }
      // (26.12, closing round) Noam's rule (21.12) "במקום ציוד יווני תרשום תמיד ציוד לבן" in the catalog itself, not only where a
      // screen remembers to: the name says "לבן", and site_name keeps the site's own words
      if (white(item.name) !== item.name) { item.site_name = item.site_name || item.name; item.name = white(item.name); }
      // (26.12, design's picky pass) the same tidy as the customer's screen (ui/catalog.js siteTidy) in the data itself, so the rep's
      // desk and both mails read the names and sizes the customer saw: one spelling of כיסא, a doubled word once, ס״מ one way, DJ once
      if (tidy(item.name) !== item.name) { item.site_name = item.site_name || item.name; item.name = tidy(item.name); }
      if (item.size && tidy(item.size) !== item.size) item.size = tidy(item.size);
      seen.set(p.site_id, item);
      twins.set(twinKey, item);
    }
  }
  return [...seen.values()];
}

// the same as ui/catalog.js siteTidy (design 26.12)
export const tidy = (n) => String(n || "").replace(/(^|[\s(])כסא(?=$|[\s)])/g, "$1כיסא").replace(/(^|\s)([\u05D0-\u05EA]{2,})\s+\2(?=$|\s)/g, "$1$2").replace(/ס"מ/g, "ס״מ").replace(/ל DJ \(די\.ג'יי\.\)/, "ל־DJ");

// the same words as spec/spec.js whiteName and api/deliver.ts whiteName
const WHITE = { "יווני": "לבן", "יוונית": "לבנה", "יווניים": "לבנים", "יווניות": "לבנות" };
const white = (t) => String(t).replace(/יווני(?:ת|ים|ות)?(?![א-ת])/g, (m) => WHITE[m]);

function main() {
  const files = Object.fromEntries(FILES.map((f) => [f, readFileSync(join(DIR, f + ".tsv"), "utf8")]));
  const leaves = readLeaves(readFileSync(join(DIR, "leaf-ids.txt"), "utf8"));
  const appCatalog = JSON.parse(readFileSync(join(ROOT, "engine/catalog.json"), "utf8"));
  const picFile = join(DIR, "pictures.tsv");
  const pictures = existsSync(picFile) ? readPictures(readFileSync(picFile, "utf8")) : new Map();
  const items = build(files, leaves, appCatalog, readMedia(readFileSync(join(DIR, "media.tsv"), "utf8")), pictures,
    readSizes(readFileSync(join(DIR, "sizes.tsv"), "utf8")), readSameAs(readFileSync(join(DIR, "same-as.tsv"), "utf8")),
    JSON.parse(readFileSync(join(ROOT, "engine/rules.json"), "utf8")));
  // (28.12, UX's walk of a birthday for 40) engine/site/event-kinds.tsv: a piece for one kind of event is not offered at the
  // others (a wedding canopy's poles at a birthday, a Torah ark at a company event). skip_kinds lists the event kinds
  // (docs/contract.md event.kind) where the customer's "add more" list leaves it out; a piece they picked always stays.
  const kindsFile = join(DIR, "event-kinds.tsv");
  if (existsSync(kindsFile)) { const skip = readSkipKinds(readFileSync(kindsFile, "utf8")); for (const i of items) if (skip.has(i.site_id)) i.skip_kinds = skip.get(i.site_id); }
  // the api's copy (supabase/functions/api/engine/site.json): id, name, group, size, seats, model, and (26.12) a: the app ids the
  // piece already is in the engine's catalog, so a picked one the engine already lists is not counted twice (api/lines.ts)
  // (29.12) written by the shared catalog loader (engine/catalog-source.js), so the server reads the pieces the app does
  const slim = JSON.stringify(createRequire(import.meta.url)("../engine/catalog-source.js").slim(items)) + "\n";
  const SLIM = join(ROOT, "supabase/functions/api/engine/site.json");
  if (process.argv.includes("--slim")) { writeFileSync(SLIM, slim); console.log("site list copied to supabase/functions/api/engine/site.json"); return; }
  if (process.argv.includes("--sql")) {
    // the live products table takes kind chair/table/extra, and a price that is never shown (0 = none, as today) because
    // price_ils may not be empty. Rows start inactive: nothing reaches a screen until launch day, on Noam's yes.
    const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
    // (26.12) Noam's rule (21.12), "במקום ציוד יווני תרשום תמיד ציוד לבן": the rows the rep's back office reads say "לבן" too, as the
    // screens and mails do (spec/spec.js whiteName, the same words)
    const kind = (i) => /כיסא/.test(i.site_category) || i.group === "seating" ? "chair" : /^(?:שולחן|סט שולחנות|זוג שולחנות)/.test(i.name) ? "table" : "extra";
    console.log("-- products from caesarevents.com (tools/site-catalog.mjs --sql): names, kinds and site links, inactive, no price shown.");
    console.log("insert into public.products (id, kind, name, price_ils, source_url, active) values");
    console.log(items.filter((i) => !i.app_ids).map((i) => `  (${q(i.id)}, ${q(kind(i))}, ${q(white(i.name))}, 0, ${q("https://caesarevents.com/?p=" + i.site_id)}, false)`).join(",\n") + "\non conflict (id) do nothing;");
    return;
  }
  const out = JSON.stringify({ version: "2026-12-22", note: "Equipment from caesarevents.com, read 22.12 from the site's public product list: names, groups, site ids and the site's media id of each product's main picture. Built by tools/site-catalog.mjs from engine/site/*.tsv; do not edit by hand.", count: items.length, items }, null, 1) + "\n";
  if (process.argv.includes("--check")) {
    const cur = readFileSync(OUT, "utf8");
    if (cur !== out) { console.error("engine/site-catalog.json is out of date: run node tools/site-catalog.mjs"); process.exit(1); }
    if (!existsSync(SLIM) || readFileSync(SLIM, "utf8") !== slim) { console.error("supabase/functions/api/engine/site.json is out of date: run sh tools/sync-engine.sh"); process.exit(1); }
    console.log(`site catalog up to date: ${items.length} products`);
    return;
  }
  writeFileSync(OUT, out);
  writeFileSync(SLIM, slim);
  const g = {}; for (const i of items) g[i.group] = (g[i.group] || 0) + 1;
  console.log(`engine/site-catalog.json: ${items.length} products`, g, `already in the app: ${items.filter((i) => i.app_ids).length}`);
}
if (import.meta.url === `file://${process.argv[1]}`) main();
