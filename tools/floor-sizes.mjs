// The floor each pictured app piece takes, in m², for the picture's room check (coordinator 26.12: when the measured floor is
// known and the list's furniture takes more than about half of it, the customer sees ROOM_LINE, the picture leaves out what
// doesn't fit, and the rep gets both rough numbers; the list itself stays by guest count).
// Input: engine/catalog.json (the app pieces) and engine/site-catalog.json (each site piece's size, and the app ids it stands for).
// A size the site gives is read as it is written there: "244/122 ס״מ" (length/width), "45/52/96 ס״מ" (a chair: width/depth/height),
// "קוטר 160 ס״מ" (a round top), "רוחב 47, עומק 59 ס״מ". Where the site gives none, the group's rough size below is used and the
// line says "rough", so nobody takes it for a measurement. The piece's own top only: the room the chairs and people around it
// need is viz's to add.
// Output: engine/floor-sizes.json {id: {w, d, m2, round?, from: "site"|"rough"}} in metres.
//   node tools/floor-sizes.mjs           writes the file
//   node tools/floor-sizes.mjs --check   fails when the file is not what the catalog gives today
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "engine/floor-sizes.json");

// rough tops in cm where the site gives no size (engine 26.12, from Caesar's sized pieces of the same kind)
export const ROUGH = {
  bar: [200, 70], buffet: [200, 60], counter: [150, 60], reception: [120, 60], bin: [40, 40], heater: [50, 50],
  fan: [40, 40], umb: [50, 50], sofa: [200, 90], arm: [80, 80], pouf: [50, 50], bed: [200, 90], barstool: [45, 45],
  chair: [45, 50], hibar: [75, 75], bartable: [75, 75],
};
const roughKey = (id, group) =>
  /^barstool/.test(id) ? "barstool" : /^bartable/.test(id) ? "bartable" : /^ch-/.test(id) ? "chair" : /^buffet/.test(id) ? "buffet" :
  /^bar(-|$)/.test(id) ? "bar" : /^counter/.test(id) ? "counter" : /^bin/.test(id) ? "bin" : /^heater/.test(id) ? "heater" :
  /^fan/.test(id) ? "fan" : /^sofa/.test(id) ? "sofa" : ROUGH[id] ? id : group === "seating" ? "chair" : "";

// "244/122 ס״מ, גובה 75" → {w:2.44,d:1.22}; "קוטר 160 ס״מ" → round 1.6; "רוחב 47, עומק 59" → 0.47×0.59; a width alone is a square
export function parseSize(s) {
  const t = String(s || "").replace(/\s+/g, " ");
  let m = t.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
  if (m) return { w: +m[1] / 100, d: +m[2] / 100 };
  m = t.match(/קוטר\s*(\d+(?:\.\d+)?)/);
  if (m) return { w: +m[1] / 100, d: +m[1] / 100, round: true };
  const w = t.match(/רוחב(?: מושב)?\s*(\d+(?:\.\d+)?)/), d = t.match(/עומק\s*(\d+(?:\.\d+)?)/);
  if (w) return { w: +w[1] / 100, d: (d ? +d[1] : +w[1]) / 100 };
  return null;
}

export function build() {
  const cat = JSON.parse(readFileSync(join(ROOT, "engine/catalog.json"), "utf8"));
  const site = JSON.parse(readFileSync(join(ROOT, "engine/site-catalog.json"), "utf8"));
  const apps = (Array.isArray(cat.items) ? cat.items : Array.isArray(cat) ? cat : Object.entries(cat.items || cat).map(([id, v]) => ({ id, ...v })));
  const sitems = Array.isArray(site.items) ? site.items : Object.values(site.items || {});
  const sizeOf = {};
  for (const s of sitems) for (const a of s.app_ids || []) if (!sizeOf[a] && parseSize(s.size)) sizeOf[a] = parseSize(s.size);
  const out = {};
  for (const i of apps) {
    if (!i.pictured) continue;
    let z = sizeOf[i.id], from = "site";
    if (!z) { const k = roughKey(i.id, i.group); if (!k) continue; z = { w: ROUGH[k][0] / 100, d: ROUGH[k][1] / 100 }; from = "rough"; }
    const m2 = z.round ? Math.PI * z.w * z.w / 4 : z.w * z.d;
    out[i.id] = { w: +z.w.toFixed(2), d: +z.d.toFixed(2), m2: +m2.toFixed(2), ...(z.round ? { round: true } : {}), from };
  }
  return out;
}

const text = o => JSON.stringify(o, null, 1) + "\n";
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const o = build();
  if (process.argv.includes("--check")) {
    let now = "";
    try { now = readFileSync(OUT, "utf8"); } catch {}
    if (now !== text(o)) { console.error("engine/floor-sizes.json is out of date: run node tools/floor-sizes.mjs"); process.exit(1); }
    console.log(`floor sizes ok: ${Object.keys(o).length} pieces`);
  } else { writeFileSync(OUT, text(o)); console.log(`wrote ${Object.keys(o).length} pieces`); }
}
