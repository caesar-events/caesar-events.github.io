// PLACE CHECK (viz, 27.12 night): is a furnished picture still the customer's own place? The picture server (visualize) sends
// the picture and the photo it was drawn on; this function compares their upper parts (placecheck.ts) and answers
// { same: true | false | null, strict, wide, edges }. null is "no verdict" (too little to compare, between the marks, an image
// that can't be read or is too large, or past the time limit): visualize then goes on as before, with the model's answer.
// It is its own function so that decoding two images doesn't take the picture server's CPU (the coordinator, 27.12 night).
// Only the picture server may call it: the request must carry this project's service role key, which only the functions hold.
// It stores nothing, writes no database rows, and logs only the scores and sizes, never a picture or a photo.
import "jsr:@supabase/functions-js@2.120.0/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2.120.0";
import { health, isHealth, readBody } from "./health.ts";
import { placeCheck } from "./placecheck.ts";

const MAX_BODY = 16_000_000; // characters: a picture (up to about 6 MB of base64) and a photo (up to about 6 MB)
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
// compares two strings in time that does not depend on where they differ
const sameKey = (a: string, b: string) => { if (!a || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

Deno.serve(async (req: Request) => {
  const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (isHealth(req)) return await health(req, createClient(Deno.env.get("SUPABASE_URL")!, SERVICE, { auth: { persistSession: false } }), { service: !!SERVICE }, ["service"], {}); // docs/monitoring.md
  if (req.method !== "POST") return json({ error: "not found" }, 404);
  const auth = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!SERVICE || !sameKey(auth, SERVICE)) return json({ error: "not found" }, 404);
  const raw = await readBody(req, MAX_BODY);
  if (raw === null) return json({ same: null, why: "too large" });
  let b: { picture?: unknown; photo?: unknown };
  try { b = JSON.parse(raw); } catch { return json({ error: "bad request" }, 400); }
  if (typeof b.picture !== "string" || typeof b.photo !== "string" || !b.picture || !b.photo) return json({ error: "bad request" }, 400);
  const t0 = Date.now();
  const v = await placeCheck(b.picture, b.photo);
  console.log("place check", v ? (v.same === true ? "same" : v.same === false ? "OTHER" : "no verdict") : "no verdict (not run)", v ? `strict ${v.strict.toFixed(3)} wide ${v.wide?.toFixed(3) ?? "-"} edges ${v.edges.toFixed(1)}` : "", Date.now() - t0, "ms");
  return json(v ? { same: v.same, strict: v.strict, wide: v.wide ?? null, edges: v.edges } : { same: null, why: "not run" });
});
