// One-time rear view of the white Napoleon chair (viz, 27.12; coordinator's yes inside Noam's $1): one call to gemini-nano-banana-3
// through the test relay, on a flat green background so the white chair can be keyed out locally.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const TOKEN = readFileSync("/home/user/vizcmp/token", "utf8").trim();
const REPO = "/home/claude/caesar-events.github.io", OUT = "/mnt/project-files/caesar/guide-check/rear";
const b64 = (p: string) => readFileSync(p).toString("base64");
const parts = [
  { inlineData: { mimeType: "image/webp", data: b64(`${REPO}/assets/products/f-nap-f-sun.webp`) } },
  { inlineData: { mimeType: "image/webp", data: b64(`${REPO}/assets/products/f-nap-q-sun.webp`) } },
  { text: "These are two catalog photos of one rental chair (white Napoleon chair with a white seat cushion), from the front and from the side. Draw this very same chair seen from directly BEHIND, at the same height and slightly from above as in the photos: we see the back of the backrest with its spindles, the back legs nearest to us, and a little of the seat behind the backrest. Same proportions, same white paint, same cushion. The whole chair, centred, on a perfectly flat pure green background (#00FF00), no shadow, no floor, nothing else." },
];
const r = await fetch("https://kizbawgcjjyhyvwvudgg.supabase.co/functions/v1/viz-compare", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: TOKEN, model: "gemini-nano-banana-3", parts, generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "9:16" } } }), signal: AbortSignal.timeout(180000) });
const d: any = await r.json();
const u = d.usage || {}, img = (u.candidatesTokensDetails || []).filter((x: any) => x.modality === "IMAGE").reduce((a: number, x: any) => a + x.tokenCount, 0);
const cost = ((u.promptTokenCount || 0) * 1.5 + img * 30 + Math.max(0, (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0) - img) * 6) / 1e6;
if (d.image) writeFileSync(`${OUT}/nap-rear-green.${/png/.test(d.mime) ? "png" : "jpg"}`, Buffer.from(d.image, "base64"));
console.log(JSON.stringify({ ok: !!d.image, ms: d.ms, cost: +cost.toFixed(4), status: d.status, body: d.body && String(d.body).slice(0, 200) }));
