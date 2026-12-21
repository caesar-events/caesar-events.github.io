import "jsr:@supabase/functions-js@2.120.0/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2.120.0";
import { withCors } from "./cors.ts";

// Questionnaire for the Caesar Events brief. The link carries a secret key; only its hash is stored.
// POST {k}                       -> {answers, files, done}
// POST {k, patch, done?}         -> merges only the changed questions into what is stored
// POST {k, answers, done?}       -> older pages: merged the same way (never replaces the whole record)
// POST {k, file:{name,type,b64}} -> stores a file in the private bucket, returns the file list
// Every change is also copied to brief_log by a database trigger.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const sha = async (t: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))).map((b) => b.toString(16).padStart(2, "0")).join("");
const TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
const MAX_FILES = 45; // 20 sample orders + photos + catalog + contract
const MAX_BODY = 12_000_000; // characters of request body: one 11.5 MB file in base64 and room for its name and key

// The body as text, or null once it passes max bytes (the same reading as api/health.ts readBody; brief is deployed on its own).
async function readCapped(req: Request, max: number): Promise<string | null> {
  if (!req.body) return "";
  const reader = req.body.getReader(), parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.byteLength;
    if (got > max) { await reader.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
  const all = new Uint8Array(got);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.byteLength; }
  return new TextDecoder().decode(all);
}

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "post only" }, 405);
  // The largest real request is one file (11.5 MB of base64) and its name; anything bigger is refused before it is parsed.
  if (Number(req.headers.get("content-length") || 0) > MAX_BODY) return json({ error: "too big" }, 413);
  let raw: string, q: any;
  // read in pieces and stop past the limit: a chunked upload has no content-length, and req.text() would read it all first
  try { const got = await readCapped(req, MAX_BODY); if (got === null) return json({ error: "too big" }, 413); raw = got; } catch { return json({ error: "bad json" }, 400); }
  try { q = JSON.parse(raw); } catch { return json({ error: "bad json" }, 400); }
  const k = typeof q?.k === "string" ? q.k : "";
  if (k.length < 20 || k.length > 80) return json({ error: "no key" }, 403);
  const h = await sha(k);
  const { data: row } = await db.from("brief").select("answers,files,done").eq("key_hash", h).maybeSingle();
  if (!row) return json({ error: "no key" }, 403);

  if (q.file) {
    const f = q.file;
    const files = Array.isArray(row.files) ? row.files : [];
    if (files.length >= MAX_FILES) return json({ error: "too many files" }, 400);
    if (typeof f?.b64 !== "string" || typeof f?.name !== "string" || !TYPES.includes(f?.type)) return json({ error: "bad file" }, 400);
    if (f.b64.length > 11_500_000) return json({ error: "too big" }, 413);
    let bytes: Uint8Array;
    try { bytes = Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0)); } catch { return json({ error: "bad file" }, 400); }
    const ext = (f.name.match(/\.([a-zA-Z0-9]{1,5})$/)?.[1] || "bin").toLowerCase();
    const path = `${h.slice(0, 16)}/${Date.now()}.${ext}`;
    const up = await db.storage.from("brief").upload(path, bytes, { contentType: f.type });
    if (up.error) return json({ error: "store failed" }, 500);
    // re-read so two uploads that overlap do not drop each other's entry
    const { data: now } = await db.from("brief").select("files").eq("key_hash", h).maybeSingle();
    const list = Array.isArray(now?.files) ? now!.files : files;
    list.push({ name: f.name.slice(0, 120), path, size: bytes.length, q: String(f.q || "").slice(0, 40), at: new Date().toISOString() });
    await db.from("brief").update({ files: list, updated_at: new Date().toISOString() }).eq("key_hash", h);
    return json({ ok: true, files: list.map((x: any) => ({ name: x.name, q: x.q })) });
  }

  const change = q.patch && typeof q.patch === "object" ? q.patch : q.answers && typeof q.answers === "object" ? q.answers : null;
  if (change || typeof q.done === "boolean") {
    const p = change || {};
    if (Array.isArray(p)) return json({ error: "bad patch" }, 400);
    if (JSON.stringify(p).length > 120_000) return json({ error: "too long" }, 413);
    const { data: ok, error } = await db.rpc("brief_patch", { h, p, d: typeof q.done === "boolean" ? q.done : null });
    if (error || !ok) return json({ error: "save failed" }, 500);
    return json({ ok: true });
  }

  return json({ answers: row.answers, done: row.done, files: (row.files || []).map((x: any) => ({ name: x.name, q: x.q })) });
}));
