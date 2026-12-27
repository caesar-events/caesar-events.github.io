// POST /pano (beta): {ticket, source: <id of an event picture made by /visualize>} -> a wide panoramic picture
// of the same event as seen by someone standing in the middle of it and looking around.
// What the original photo did not show (the sides and what is behind the camera) is the engine's plausible
// continuation of the place, not the real place: the app says so next to the picture.
// Only a signed-up customer can use it (same ticket as the other functions); every picture is logged for the
// cost report and counts toward the same daily limits as /visualize.
// NEXT (deployed as pano-next for testing): pictures are read from and stored in the customer's own folder
// (<customer>/<id>.jpg), so nobody can turn another customer's picture into a panorama; the daily slot is
// claimed before the engine is called, as in /visualize.
import "jsr:@supabase/functions-js@2.120.0/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2.120.0";
import { whoIs as checkTicket } from "./ticket.ts";
import { capOf, cleanErr, fnError, health, isHealth, readBody } from "./health.ts";
import { keepSmaller, PANORAMA, PIC_CACHE } from "./smaller.ts";
import { isPicture } from "./picture.ts";
import { withCors } from "./cors.ts";
import { firstWho, ticketKeys } from "./ticketkeys.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PER_PERSON_PER_DAY = 15, ALL_PER_DAY = 500, RETURNS_PER_DAY = 5; // per person: 15, as live (Noam, 11.12.2026: "אפילו פחות. תגביל ל15 ביום"); was 120, then 30
const IN_FLIGHT_MS = 180_000; // a 360 still being made blocks a second paid run for the same picture; longer than the function may run, so a row a crash left pending stops blocking
const ENGINE_DEADLINE_MS = 165_000; // all engine tries together end before IN_FLIGHT_MS runs out, so a second ask can never start a paid run while the first is still running (code review 13.12)
// The test copy (deployed as "<name>-next", so its address ends in -next) allows TEST_PER_PERSON_PER_DAY for testing;
// any other address, the live function included, gets PER_PERSON_PER_DAY. Taken from the address, not a secret,
// because secrets are shared with live and a deploy of this file as the live function must never raise the limit.
const TEST_PER_PERSON_PER_DAY = 30;
// The picture model when the GEMINI_IMAGE_MODEL secret is not set: the same word as IMAGE_MODEL in visualize/index.ts (tests/viz-cost-guards keeps them equal).
const IMAGE_MODEL = "gemini-nano-banana-3";
const perPersonPerDay = (req: Request) => { try { return /-next\/?$/.test(new URL(req.url).pathname) ? TEST_PER_PERSON_PER_DAY : PER_PERSON_PER_DAY; } catch { return PER_PERSON_PER_DAY; } };

// The sign-up ticket (new format with an expiry, and the old one until 1.3.2027): ticket.ts
const whoIs = (t: unknown) => firstWho(ticketKeys(SERVICE, (k) => Deno.env.get(k)).check, (k) => checkTicket(k, t)); // TICKET_SECRET once set (ticketkeys.ts)
function b64(u: Uint8Array) {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

const PROMPT = [
  "The attached picture shows a place set up for a private event with rented furniture. Make ONE very wide panoramic photograph of this same event, as seen by a guest who stands in the middle of the floor, among the tables, at eye level (about 1.6 metres), and slowly turns their head from far left to far right: a continuous sweep of roughly 200 degrees, like a phone panorama.",
  "It is the SAME event in the SAME place: the same kinds of tables, chairs, sofa, bar and other pieces, in the same materials and colours, about the same number of each, arranged around the viewer as in the picture; the same floor material, the same structures, trees, hedges, sea or view, the same sky, weather, time of day and direction of light. Whatever the picture shows in front of its camera belongs in the central part of the panorama.",
  "The far left and far right of the panorama show parts of the place that the picture did not show. Continue the place there in the most plain and plausible way: the same floor, the same kind of hedge, fence, lawn or wall running on, open sky. Do not invent new buildings, pools, stages, decorations or furniture types there, and do not add people, text, logos or watermarks.",
  "Keep the horizon level and straight across the whole width, with natural panoramic perspective and no visible seams, repeated objects or warped furniture. Photorealistic, sharp, evenly lit.",
].join("\n");

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const key = Deno.env.get("GEMINI_API_KEY") || "";
  if (isHealth(req)) return await health(req, createClient(Deno.env.get("SUPABASE_URL")!, SERVICE, { auth: { persistSession: false } }), { model: !!key }, ["model"], cors); // docs/monitoring.md
  if (req.method === "GET") return json({ enabled: !!key, beta: true, own_folders: true, verified_only: true, slot_claimed_first: true, one_run_per_picture: true, per_person_per_day: perPersonPerDay(req), tickets: "v2+old" });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!key) return json({ error: "disabled" }, 503);
  let b: Record<string, unknown>;
  const raw = await readBody(req, 8000);
  if (raw === null) return json({ error: "too large" }, 413);
  try { b = JSON.parse(raw.slice(0, 2000)); } catch { return json({ error: "bad json" }, 400); }
  const uid = await whoIs(b.ticket);
  if (!uid) return json({ error: "join first" }, 401);
  if (typeof b.source !== "string" || !UUID.test(b.source)) return json({ error: "source" }, 400);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, SERVICE, { auth: { persistSession: false } });
  // NEXT: only a customer who proved their email address with the code gets pictures (a ticket from before email codes: sign up again).
  const me = await db.from("profiles").select("verified").eq("id", uid).limit(1);
  if (me.data?.[0]?.verified !== true) return json({ error: "join first" }, 401);
  // The test copy (visualize-next / pano-next) marks its rows "next:", so test pictures never count toward the live
  // daily totals, and live pictures never block a test.
  const NEXT = /-next(\/|$)/.test(new URL(req.url).pathname);
  const who = (NEXT ? "next:" : "") + "user:" + uid;
  const own = (name: string) => uid + "/" + name;

  // A panorama already made for this customer's picture is returned as is, without using a slot.
  const have = await db.storage.from("viz").download(own(b.source + "-pano.jpg"));
  if (!have.error && have.data) return json({ image: b64(new Uint8Array(await have.data.arrayBuffer())), mime: have.data.type || "image/jpeg", stored: true });

  // A phone that was told to wait only picks the 360 up: if the run it waited for failed, nothing new is made (and paid)
  // unless the customer asks again. Checked before the event picture is read, so a poll costs one small lookup.
  if (b.wait === true) {
    const busy = await db.from("visualizations").select("id").eq("who", who).eq("provider", "gemini:pano:pending:" + b.source).gte("at", new Date(Date.now() - IN_FLIGHT_MS).toISOString()).limit(1);
    if (busy.error) return json({ error: "limit check failed" }, 503);
    return (busy.data?.length ?? 0) > 0 ? json({ pending: true }, 202) : json({ error: "not made" }, 409);
  }

  // The event picture is stored a moment after the phone gets it, so wait for it briefly.
  let src: Blob | null = null;
  for (let i = 0; i < 4 && !src; i++) {
    const f = await db.storage.from("viz").download(own(b.source + ".jpg"));
    if (!f.error && f.data) src = f.data; else await new Promise((r) => setTimeout(r, 1500));
  }
  if (!src) return json({ error: "no picture" }, 404);

  // The slot is claimed before the engine is called: a pending row first, then the count includes it.
  // The pending row names the picture, so a second ask for the same 360 while the first is still being made (the phone
  // gave up waiting, the page was reloaded, a second tab) waits for that one instead of paying for another (viz/README.md, "Same thing twice").
  // PICTURES_PER_DAY (PICTURES_PER_DAY_NEXT on the test copy) can only lower ALL_PER_DAY; 0 pauses pictures and 360 views
  // with error "paused" (429, so the phone offers to go on without a picture). One secret for visualize and pano (incident playbook).
  const allCap = capOf(ALL_PER_DAY, Deno.env.get(NEXT ? "PICTURES_PER_DAY_NEXT" : "PICTURES_PER_DAY"));
  if (allCap === 0) return json({ error: "paused" }, 429);
  const pending = "gemini:pano:pending:" + b.source;
  const claim = () => db.from("visualizations").insert({ who, provider: pending, ms: 0, ok: false }).select("id").single();
  let ins = await claim();
  // With the unique index on pending 360 rows (migration 20261213_pano_pending_unique.sql, launch step pano-index), a second
  // claim for the same picture fails with Postgres code 23505. A row younger than IN_FLIGHT_MS is a 360 still being made:
  // wait for it (202). An older one is a claim a crash left behind: it is renamed to gemini:pano:stale (it still counts
  // toward the day, since the engine may have been paid) and the claim is tried once more.
  if (ins.error?.code === "23505") {
    const held = await db.from("visualizations").select("id, at").eq("who", who).eq("provider", pending).limit(1);
    const row = held.data?.[0];
    if (held.error || !row) return json({ error: "limit check failed" }, 503);
    if (Date.parse(row.at) > Date.now() - IN_FLIGHT_MS) return json({ pending: true }, 202);
    const stale = await db.from("visualizations").update({ provider: "gemini:pano:stale" }).eq("id", row.id).eq("provider", pending);
    if (stale.error) return json({ error: "limit check failed" }, 503);
    ins = await claim();
    if (ins.error?.code === "23505") return json({ pending: true }, 202); // another ask claimed it in between
  }
  if (ins.error || !ins.data) return json({ error: "limit check failed" }, 503);
  const slot = ins.data.id as number;
  const busySince = new Date(Date.now() - IN_FLIGHT_MS).toISOString();
  const first = await db.from("visualizations").select("id").eq("who", who).eq("provider", pending).gte("at", busySince).lt("id", slot).limit(1);
  // Known rare gap: two asks in the very same moment can each look before the other's row is committed, and both pay.
  // Closing it needs a unique index on (who, provider) for pending 360 rows, a change to the live database that waits
  // for the go-live bundle (viz/README.md, "Same thing twice"). If the lookup itself fails, nothing is paid (fail closed).
  if (first.error || (first.data?.length ?? 0) > 0) {
    await db.from("visualizations").delete().eq("id", slot);
    return first.error ? json({ error: "limit check failed" }, 503) : json({ pending: true }, 202);
  }
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  // only rows up to this one's own id count, so requests sent together get the slots left in order; a rare race can let one more through (review 13.12)
  const [mine, all] = await Promise.all([
    db.from("visualizations").select("id", { count: "exact", head: true }).eq("who", who).gte("at", since).lte("id", slot),
    (NEXT ? db.from("visualizations").select("id", { count: "exact", head: true }).like("who", "next:%") : db.from("visualizations").select("id", { count: "exact", head: true }).not("who", "like", "next:%")).gte("at", since).lte("id", slot),
  ]);
  if (mine.error || all.error || (mine.count ?? 0) > perPersonPerDay(req) || (all.count ?? 0) > allCap) {
    await db.from("visualizations").delete().eq("id", slot);
    return mine.error || all.error ? json({ error: "limit check failed" }, 503) : json({ error: "daily limit" }, 429);
  }
  const settle = (ms: number, ok: boolean) => db.from("visualizations").update({ provider: "gemini:pano", ms, ok }).eq("id", slot);

  const data = b64(new Uint8Array(await src.arrayBuffer())), mime = src.type && src.type.startsWith("image/") ? src.type : "image/jpeg";
  const t = Date.now();
  const model = Deno.env.get("GEMINI_IMAGE_MODEL") || IMAGE_MODEL;
  // widest shape first; if the engine refuses a shape, the next one is tried. A reply with no picture is still billed,
  // so only one more try follows it.
  let empty = 0, unpaid = false; // unpaid: the last try that reached Google got a 5xx and nothing before it was billed
  const deadline = t + ENGINE_DEADLINE_MS;
  for (const ar of ["21:9", "16:9", ""]) {
    if (Date.now() >= deadline - 1000) { console.error("pano deadline reached before shape", ar || "default"); break; }
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        signal: AbortSignal.timeout(deadline - Date.now()),
        headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: mime, data } }] }],
          generationConfig: { responseModalities: ["IMAGE"], ...(ar ? { imageConfig: { imageSize: "2K", aspectRatio: ar } } : {}) },
        }),
      });
      // Google's own words are logged only through cleanErr (no keys, tokens, addresses, emails or long numbers; 160 letters)
      if (r.status === 400 || r.status === 404) { console.error("pano shape refused", ar, r.status, cleanErr((await r.text()).slice(0, 300))); continue; }
      if (!r.ok) {
        console.error("pano provider error", r.status, cleanErr((await r.text()).slice(0, 300))); unpaid = r.status >= 500 && empty === 0;
        await fnError(req, db, "pano provider", "http " + r.status); // the monitor sees an outage (503 and 429 are marked busy, health.ts)
        break;
      }
      const d = await r.json();
      if (d?.promptFeedback?.blockReason) { console.error("pano blocked", d.promptFeedback.blockReason); break; }
      const found = (d?.candidates?.[0]?.content?.parts || []).find((x: Record<string, unknown>) => x.inlineData || x.inline_data);
      const img = found?.inlineData || found?.inline_data;
      // A reply with no picture, or with something that isn't one, is billed all the same: one more try at most. Only the
      // reason is logged, never the reply itself (it can carry the model's text).
      if (!img?.data || typeof img.data !== "string" || !isPicture(img.data)) { console.error("pano no image", img?.data ? "not a picture" : cleanErr(d?.candidates?.[0]?.finishReason || "none")); if (++empty >= 2) break; continue; }
      let bytes: Uint8Array;
      try { bytes = Uint8Array.from(atob(img.data), (c) => c.charCodeAt(0)); } catch (e) { console.error("pano picture unreadable", cleanErr(e)); if (++empty >= 2) break; continue; }
      const outMime = img.mimeType || img.mime_type || "image/png";
      const ms = Date.now() - t;
      const after = (async () => {
        let stored = false;
        try {
          const up = await db.storage.from("viz").upload(own(b.source + "-pano.jpg"), bytes, { contentType: outMime, upsert: true, cacheControl: PIC_CACHE });
          stored = !up.error;
          if (up.error) { console.error("pano store failed", cleanErr(up.error.message)); await fnError(req, db, "pano store", up.error.message); }
        } catch (e) { await fnError(req, db, "pano store", e); console.error("pano store failed", cleanErr(e)); }
        await settle(ms, true);
        if (stored) await keepSmaller(db.storage.from("viz"), own(b.source + "-pano.jpg"), bytes, PANORAMA); // smaller.ts, after the usage log
      })();
      // deno-lint-ignore no-explicit-any
      const rt = (globalThis as any).EdgeRuntime;
      if (rt?.waitUntil) rt.waitUntil(after); else await after;
      console.log("pano ok", ar || "default", ms, "ms");
      return json({ image: img.data, mime: outMime, shape: ar || "default" });
    } catch (e) {
      // the request may already have reached the engine (a dropped connection, an unreadable reply), and then it is billed:
      // count it like a reply with no picture, so one slot never pays for more than two engine runs (cost guards, 13.12)
      console.error("pano failed", cleanErr(e)); await fnError(req, db, "pano", e);
      if (++empty >= 2) break;
    }
  }
  // Google down (5xx) and nothing billed: the customer gets the slot back; the row stays, under "returned:", for the
  // cost report and the site-wide 500 (coordinator decision 13.12)
  // at most RETURNS_PER_DAY a customer in 24 hours, as in visualize, so a long outage can't drain the site-wide 500; a failed lookup counts the slot
  const back = unpaid ? await db.from("visualizations").select("id", { count: "exact", head: true }).eq("who", (NEXT ? "next:" : "") + "returned:user:" + uid).gte("at", since) : null;
  if (back && !back.error && (back.count ?? RETURNS_PER_DAY) < RETURNS_PER_DAY) await db.from("visualizations").update({ who: (NEXT ? "next:" : "") + "returned:user:" + uid, provider: "gemini:pano", ms: Date.now() - t, ok: false }).eq("id", slot);
  else await settle(Date.now() - t, false);
  return json({ error: "provider failed" }, 502);
}));
