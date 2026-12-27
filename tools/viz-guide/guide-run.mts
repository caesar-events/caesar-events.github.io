// Guide-picture test (viz, 27.12): the app places the furniture, the model only renders it.
// --dry (the default) builds every request and prints its size and worst cost; nothing is sent.
// --paid sends through the token-gated viz-compare relay (needs the relay switched on and Noam's yes by name), capped by GUIDE_CAP.
// Usage: node --experimental-strip-types --no-warnings guide-run.mts [--paid] [--only G1,G2]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
const PAID = process.argv.includes("--paid");
const ONLY = (process.argv.find((a) => a.startsWith("--only=")) || "").slice(7).split(",").filter(Boolean);
const CAP = Number(process.env.GUIDE_CAP || 1.0), MAX_PICS = 6;
const REPO = "/home/claude/caesar-events.github.io", G = "/mnt/project-files/caesar/guide-check", OUT = process.env.GUIDE_OUT || G + "/run";
const RELAY = "https://kizbawgcjjyhyvwvudgg.supabase.co/functions/v1/viz-compare", MODEL = process.env.GUIDE_MODEL || "gemini-nano-banana-3", CHECK = "gemini-flash-latest";
const PRICE: Record<string, { in: number; outImg: number; outText: number }> = { "gemini-3-pro-image": { in: 2.0, outImg: 120, outText: 12 }, "gemini-nano-banana-3": { in: 1.5, outImg: 30, outText: 6 }, [CHECK]: { in: 0.5, outImg: 0, outText: 3 } }; // prices per 1M tokens; flash-latest priced high to be safe
const b64 = (p: string) => readFileSync(p).toString("base64");
const img = (p: string) => ({ inlineData: { mimeType: /\.png$/.test(p) ? "image/png" : /\.webp$/.test(p) ? "image/webp" : "image/jpeg", data: b64(p) } });
const plan = (c: string) => JSON.parse(readFileSync(`${G}/${c}-plan.json`, "utf8"));
const PHOTO: Record<string, string> = { S60: G + "/../real-place-check/sample-empty/venue-empty.jpg", S4: G + "/../real-place-check/sample-empty/venue-empty.jpg", S1: G + "/../real-place-check/sample-empty/venue-empty.jpg", S3: G + "/../chat-test/lawn.jpg", S5: G + "/../real-place-check/sample-empty/venue-empty.jpg" };
const AR: Record<string, string> = { S60: "3:4", S4: "3:4", S1: "3:4", S3: "1:1", S5: "3:4" };
const counts = (c: string) => { const p = plan(c).placed; return { t: p["tb-oval"] || p["tb-round"] || 0, ch: p.chair || 0, round: !!p["tb-round"] }; };
// method A: the cut-out mock-up is the picture to finish
const textA = (c: string) => { const { t, ch, round } = counts(c); return `This image is a rough mock-up: a real photo of the customer's own event place, with catalog furniture cut out and pasted onto it at the planned spots. Turn it into one real, natural photograph of this event.
KEEP EXACTLY the place itself: every building, wall, pergola, tree, plant, the sea, the sky, the ground and its pattern, at the same spot and size, and the same camera and framing. Build nothing new.
KEEP EXACTLY every pasted piece at its spot and its size. There are exactly ${t} ${round ? "round" : "oval"} dining tables and exactly ${ch} chairs: keep these counts, add no furniture and remove none.
Change only how the pasted pieces look: make each one a real object standing on this ground, in this camera's perspective and this photo's light, with soft contact shadows. Turn every chair to face its own table, close to it: a chair on the camera's side of a table is seen from behind, its back toward the camera. Every dining table wears a plain white tablecloth shaped to that table (an oval cloth on an oval table), falling to the ground in soft natural folds. Remove every cut-out edge or halo.
No people, no text, no added decoration.`; };
// method B: the emptied photo, a guide with coloured floor marks, and the catalog photos
const REFS = ["f-oval-c-sun", "f-round-c-sun", "f-nap-q-sun", "f-bar-sun", "f-counter-sun", "f-sofa-sun", "f-arm-sun", "f-coffee-sun"];
const textB = (c: string) => { const { t, ch, round } = counts(c); return `Image 1 is a photo of the customer's own event place. Image 2 is the very same photo with coloured marks on the ground, one mark for each piece of furniture: red = one ${round ? "round" : "oval"} dining table, blue = one chair, yellow = one bar, green = one buffet counter, purple = one sofa or armchair, brown = one coffee table. Images 3 to ${2 + REFS.length} are the catalog photos of those pieces, in this order: oval table with cloth, round table with cloth, chair, bar, buffet counter, sofa, armchair, coffee table.
Draw Image 1 with exactly the marked pieces, each standing exactly on its mark at the mark's size, each a faithful copy of its catalog photo. There are exactly ${t} dining tables and exactly ${ch} chairs. Add no other furniture. Chairs face their table: a chair on the camera's side of a table is seen from behind. Every dining table wears a plain white tablecloth shaped to that table, falling to the ground in soft natural folds.
KEEP EXACTLY the place: every building, wall, pergola, tree, the sea, the sky, the ground and its pattern, the same camera and framing. No marks, no colours of the guide, no people, no text.`; };
const RUNS = [
  { id: "G1", c: "S1", m: "A", parts: () => [img(`${G}/S1-guide-cut.jpg`), { text: textA("S1") }] },
  { id: "G2", c: "S1", m: "B", parts: () => [img(PHOTO.S1), img(`${G}/S1-guide-flat.jpg`), ...REFS.map((r) => img(`${REPO}/assets/products/${r}.webp`)), { text: textB("S1") }] },
  { id: "G3", c: "S3", m: "A", parts: () => [img(`${G}/S3-guide-cut.jpg`), { text: textA("S3") }] },
  { id: "G4", c: "S5", m: "A", parts: () => [img(`${G}/S5-guide-cut.jpg`), { text: textA("S5") }] },
  { id: "G5", c: "S1", m: "A2", parts: () => [img(`${G}/S1-guide-cut.jpg`), { text: textA("S1") }] }, // the second layout (aisles, 27.12 evening)
  { id: "G6", c: "S60", m: "A2", parts: () => [img(`${G}/S60-guide-cut.jpg`), { text: textA("S60") }] },
  { id: "G7", c: "S60", m: "A3", parts: () => [img(`${G}/S60-guide-cut.jpg`), { text: textA("S60") }] }, // near-side chairs from the one-time rear view
].filter((r) => !ONLY.length || ONLY.includes(r.id));
const TOKEN = existsSync("/home/user/vizcmp/token") ? readFileSync("/home/user/vizcmp/token", "utf8").trim() : "";
const cost = (model: string, u: any) => { const p = PRICE[model]; if (!u || !p) return 0;
  const im = (u.candidatesTokensDetails || []).filter((d: any) => d.modality === "IMAGE").reduce((a: number, d: any) => a + d.tokenCount, 0);
  return ((u.promptTokenCount || 0) * p.in + im * p.outImg + Math.max(0, (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0) - im) * p.outText) / 1e6; };
let spent = Number(process.env.GUIDE_SPENT_START || 0), pics = 0;
async function relay(model: string, parts: any[], generationConfig: any) {
  const worst = model === MODEL ? (MODEL === "gemini-nano-banana-3" ? 0.12 : 0.25) : 0.01;
  if (spent + worst > CAP) throw new Error("cap reached");
  const r = await fetch(RELAY, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: TOKEN, model, parts, generationConfig }), signal: AbortSignal.timeout(180000) });
  const d: any = await r.json().catch(() => ({ ok: false, status: r.status }));
  spent += cost(model, d.usage); return d;
}
// the place check in code, from the viz-scale branch, with the npm copy of imagescript
async function placeOf(picture: string, photo: string) {
  mkdirSync("/tmp/vzguide", { recursive: true });
  const pic = execFileSync("git", ["-C", REPO, "show", "origin/viz-scale:supabase/functions/place-check/picture.ts"]).toString();
  writeFileSync("/tmp/vzguide/picture.ts", pic);
  const src = execFileSync("git", ["-C", REPO, "show", "origin/viz-scale:supabase/functions/place-check/placecheck.ts"]).toString()
    .replace("https://deno.land/x/imagescript@1.3.0/mod.ts", "/tmp/is/node_modules/imagescript/ImageScript.js").replace('from "./picture.ts"', 'from "/tmp/vzguide/picture.ts"');
  writeFileSync("/tmp/vzguide/placecheck.ts", src);
  const PC: any = await import("/tmp/vzguide/placecheck.ts"); return PC.placeCheck(picture, photo);
}
mkdirSync(OUT, { recursive: true });
if (PAID && !TOKEN) throw new Error("no relay token");
const results: any[] = [];
for (const r of RUNS) {
  const parts = r.parts(), bytes = JSON.stringify(parts).length, text = parts.filter((p: any) => p.text).map((p: any) => p.text).join("\n");
  writeFileSync(`${OUT}/${r.id}-prompt.txt`, text);
  const gc = { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: AR[r.c] } };
  if (!PAID) { console.log(r.id, r.c, "method", r.m, "images", parts.length - 1, "request", (bytes / 1e6).toFixed(2), "MB", "prompt", text.length, "chars", "worst $0.26"); results.push({ id: r.id, dry: true }); continue; }
  if (++pics > MAX_PICS) break;
  const t0 = Date.now(); const d = await relay(MODEL, parts, gc); const ms = Date.now() - t0;
  if (!d.image) { console.log(r.id, "no picture", d.status || "", String(d.body || "").slice(0, 200)); results.push({ id: r.id, ok: false }); continue; }
  const file = `${OUT}/${r.id}-${r.c}-${r.m}.${/png/.test(d.mime) ? "png" : "jpg"}`; writeFileSync(file, Buffer.from(d.image, "base64"));
  const ck = await relay(CHECK, [{ inlineData: { mimeType: d.mime, data: d.image } }, { text: 'Count in this photo: dining tables (tables people sit at to eat), and chairs. Answer JSON only: {"tables": n, "chairs": n}' }], { responseMimeType: "application/json", temperature: 0 });
  let seen: any = null; try { seen = JSON.parse(ck.text); } catch {}
  const pv = await placeOf(d.image, b64(PHOTO[r.c])).catch(() => null);
  const { t, ch } = counts(r.c);
  results.push({ id: r.id, case: r.c, method: r.m, file, ms, asked: { tables: t, chairs: ch }, seen, place: pv && { same: pv.same, strict: +pv.strict.toFixed(3), wide: pv.wide && +pv.wide.toFixed(3) } });
  console.log(JSON.stringify(results.at(-1)), "spent", spent.toFixed(3));
}
writeFileSync(`${OUT}/results${PAID ? "" : "-dry"}.json`, JSON.stringify({ spent: +spent.toFixed(3), results }, null, 1));
console.log("spent", spent.toFixed(3), PAID ? "" : "(dry, nothing sent)");
