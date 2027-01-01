// The app's own small API: sign-up, saving a spec ("order"), and usage events for the dashboard.
// There are no prices anywhere: the customer sends a spec and a rep answers with a quote.
// Sign-up mails a 6-digit code (verify.ts); only a proven address gets a ticket, so the app never mails a stranger.
// Quantities are computed here from the guest count, except for an order that carries the quantity engine's list (engine: 1).
// Layouts: the usual one is dining tables of 8 with a chair per guest. "long" is the same furniture joined
// into one long table. "bar" is a light standing event: high bar tables (one per 4 guests, each with its
// 2 bar stools) and no dining tables or chairs. The layout is written next to the style so the rep sees it.
// A line may carry the reason it is on the list and whether the customer picked it or the system added it;
// those are display text for the rep and the customer, and never change a quantity.
// Delivery (rep email, customer email, CRM) lives in deliver.ts; every attempt is logged in spec_deliveries.
// Back-office actions (delivery log, send again) need the ADMIN_CODE secret in the x-admin-code header.
import "jsr:@supabase/functions-js@2.120.0/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2.120.0";
import { GUESSABLE, briefFor, CALLBACK_IDS, type Channel, FALLBACK_IDS, checkPlanPng, type Deps, deliver, planB64, planBytes, planPath, type Repeat, QUOTA_NAMES, repList, SAME_KEY, type Spec } from "./deliver.ts";
import { type AppNotes, checkLines, cleanAppNotes, cleanInput, COLORS, customerNote, type Engine, holidayName, kindName, own, saidText, TEST_NOTE } from "./lines.ts";
import { cleanKey, type Found, placeOnce } from "./once.ts";
import { cleanChat } from "./chatbrief.ts";
import type { Line } from "./deliver.ts"; // apart from the import above, so #1064 merges beside #1052
import { sendCodeMail } from "./codemail.ts";
// The quantity engine, the same files as the phone's (engine/, copied by tools/sync-engine.sh): the server recomputes every list.
import "./engine/engine.js";
import { CATALOG_SRC, catalogRead, type Download, liveCatalog } from "./catalog-live.ts"; // the one catalog loader (engine/catalog-source.js): base plus the back office's changes
import RULES from "./engine/rules.json" with { type: "json" };
import CATALOG from "./engine/catalog.json" with { type: "json" };
import SITE from "./engine/site.json" with { type: "json" }; // the pieces from Caesar's site, slim copy (tools/sync-engine.sh)
import { ENGINE_STAMP } from "./engine/stamp.ts"; // which engine this copy runs: tools/engine-drift.mjs compares it with integration
const ENGINE = (globalThis as unknown as { CaesarEngine: Engine & { use: (r: unknown, c: unknown) => void } }).CaesarEngine;
ENGINE.use(RULES, CATALOG);
// (29.12) the site's pieces through the shared loader, as the app reads them: the repo's base until the back office's overlay file
// exists in storage (catalog-live.ts), then base plus overlay. Until the first read, and whenever the file can't be read, the base.
ENGINE.site = SITE as Engine["site"];
// the phone's own notes (cleanAppNotes) as the catalog's names, for the rep email and the CRM
// (26.12, rep read) the desk names the pieces the phone flagged from the live products table, which holds only the app's first
// products: a reception desk or a piece from Caesar's site showed as its id ("reception"). The order event keeps their catalog
// names too, so the desk reads the same names as the rep mail. Catalog names only, never text from the browser.
const flaggedNames = (a: AppNotes): Record<string, string> | undefined => {
  const ids = [...new Set([...(a.nofit || []), ...(a.tight || [])])].slice(0, 40);
  const out: Record<string, string> = {};
  for (const i of ids) { const n = own(ENGINE.catalog, i)?.name; if (typeof n === "string" && n) out[i] = n.slice(0, 60); }
  return Object.keys(out).length ? out : undefined;
};
const appNames = (a: AppNotes): Spec["app"] => {
  const names = (ids?: string[]) => (ids?.length ? ids.map((i) => own(ENGINE.catalog, i)?.name || i) : undefined);
  return a.big || a.nofit?.length || a.tight?.length || a.more || a.photo || a.room ? { big: a.big, nofit: names(a.nofit), tight: names(a.tight), sample: a.sample, more: a.more, photo: a.photo, room: a.room } : undefined;
};
import { tickets } from "./ticket.ts";
import { callerNet, cleanErr, fnError, health, isHealth, readBody } from "./health.ts";
import { humanCheck } from "./human.ts";
import { canResend, codeCapOk, codeEmail, type CodeRow, type CodeStore, mailbox, MAX_TRIES, newCode, phoneAfterCode, RESEND_SECONDS, tryCode } from "./verify.ts";
import { withCors } from "./cors.ts";
import { firstWho, ticketKeys } from "./ticketkeys.ts";
const PIC_CACHE = "3600"; // a browser may keep a stored picture an hour, never past its deletion (as in visualize/smaller.ts)

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-admin-code",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(Deno.env.get("SUPABASE_URL")!, SERVICE, { auth: { persistSession: false } });
// the back office's catalog changes: one file in the public "products" bucket (spec's plan, 29.12); the test copy reads its own file
const APP_GUARD = CATALOG_SRC.guard(RULES, CATALOG);
const siteCatalog = (next: boolean) => liveCatalog(SITE, () => catalogRead((p) => db.storage.from("products").download(p) as Promise<Download>, next ? "catalog/next.json" : "catalog/live.json"), { app: (CATALOG as { items: Record<string, Record<string, unknown>> }).items, appGuard: APP_GUARD });
const CATALOG_LIVE = siteCatalog(false), CATALOG_NEXT = siteCatalog(true);
// (release 17) the staff's names and photos for the app's own pieces: the engine counts with the repo's rules as always and only
// names them from this copy; a piece they took down is dropped from what the customer asked for (dropHidden), never from the rules
let appNow: unknown = null;
// an app piece the staff took down is no longer the customer's to ask for: out of what they picked or asked for, and a hidden
// chair or table model goes back to the default (the engine's own when none is sent). Nothing else changes, so the counts are the rules'.
// dropped (for the rep, spec 29.12): each piece taken out, named from the catalog the engine reads, with the default it went back to
export type Dropped = { id: string; name: string; to?: string };
export function dropHidden<T extends Record<string, unknown> | null>(input: T, hide?: string[], dropped?: Dropped[]): T {
  if (!hide || !hide.length || !input || typeof input !== "object") return input;
  const h = new Set(hide), out: Record<string, unknown> = { ...input };
  const nm = (id: string) => String(own(ENGINE.catalog, id)?.name || id).slice(0, 60), note = (id: string, to?: string) => { if (dropped && !dropped.some((d) => d.id === id)) dropped.push({ id, name: nm(id), ...(to ? { to } : {}) }); };
  for (const k of ["want", "mine", "asked"]) if (Array.isArray(out[k])) for (const x of out[k] as unknown[]) if (h.has(String(x))) note(String(x));
  for (const k of ["want", "mine", "asked", "off"]) if (Array.isArray(out[k])) out[k] = (out[k] as unknown[]).filter((x) => !h.has(String(x)));
  const DEF = (RULES as { defaults?: Record<string, string> }).defaults || {};
  for (const k of ["table", "chair"]) if (typeof out[k] === "string" && h.has(out[k] as string)) { note(out[k] as string, DEF[k]); delete out[k]; }
  if (out.hand_qty && typeof out.hand_qty === "object") out.hand_qty = Object.fromEntries(Object.entries(out.hand_qty as Record<string, unknown>).filter(([k]) => !h.has(k)));
  if (out.asked_qty && typeof out.asked_qty === "object") out.asked_qty = Object.fromEntries(Object.entries(out.asked_qty as Record<string, unknown>).filter(([k]) => !h.has(k)));
  return out as T;
}
const catalogNow = async () => {
  const c = await (isNext ? CATALOG_NEXT : CATALOG_LIVE).get(); ENGINE.site = c.site as Engine["site"];
  const want = c.app ? c.app : null;
  if (want !== appNow) { ENGINE.use(RULES, want ? { items: want } : CATALOG); appNow = want; }
  return c;
};
const SEATS = 8, PER_BAR_TABLE = 4, MAX_GUESTS = 100, MIN_GUESTS = 10;
const ENGINE_MAX_GUESTS = 1000; // contract.md: the engine takes 1..1000; above MAX_GUESTS the spec still goes to a rep, marked
const AREA_NAMES: Record<string, string> = { sharon: "השרון וקיסריה", center: "גוש דן והמרכז", jlm: "ירושלים והסביבה", far: "צפון / דרום" };
const LAYOUT_NAMES: Record<string, string> = { bar: "אירוע קליל, שולחנות בר", long: "שולחן אחד ארוך" };
const PER_DAY = 40;
const ADMIN_FAILS_ALL = 30; // wrong admin codes per hour from all callers together
const ADMIN_STRONG = 24; // an admin code this long passes even when the shared cap above is full (go-live: a random 24+ character ADMIN_CODE)
const ORDERS_PER_DAY = 5, ORDERS_PER_DAY_NEXT = 20; // specs per customer in 24 hours (the test server allows more, for testing)
// specs from everyone in 24 hours: far above a real day, low enough that a script making accounts cannot flood the rep and the CRM (review item 8)
const ORDERS_ALL_DAY = 200, ORDERS_ALL_DAY_NEXT = 60;
const EVENTS_PER_HOUR = 300, EVENTS_PER_MINUTE_ALL = 300; // usage events per caller, and from everyone together
// The screens' error reports (index.html sends at most 5 a visit) have their own, smaller allowance, apart from the usage
// events: a flood of usage events must not hide the errors, and a storm of errors must not stop the usage counts. Past 60
// a minute from everyone the rest of that minute is dropped, so the back office still sees a sample of every storm.
const ERROR_EVENTS = ["client_error", "client_error_next"], ERRORS_PER_HOUR = 30, ERRORS_PER_MINUTE_ALL = 60;
// And from everyone in an hour: the minute caps alone let a script on many addresses write 432,000 usage rows a day
// (about 170 MB), enough to fill the free database (500 MB) in three days and stop the whole app. An hour's cap keeps a
// flood to about 50 MB a day; a real hour is far below it (13.12 the live site wrote 30 usage rows in a day). Abuse pass 13.12.
const EVENTS_PER_HOUR_ALL = 3000, ERRORS_PER_HOUR_ALL = 600;
// names the server writes itself; the app's usage events may not use them (admin_fail would lock the back office)
// Names only the functions write. The app may not post them through "event": the caps count them (advise counts chat_turn, size and advise for the whole app).
const SERVER_EVENTS = new Set(["join", "order", "code_sent", "admin_fail", "chat_turn", "size", "advise", "edit", "join_next", "order_next", "code_sent_next", "chat_turn_next", "size_next", "advise_next", "edit_next", "fn_error", "fn_error_next", "code_mail_fail", "code_mail_fail_next"]);

const SERVER_ONLY = /^(admin_|fn_error|code_)/;
const enc = new TextEncoder();
async function hmac(text: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(SERVICE), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
  return Array.from(sig).map((b) => b.toString(16).padStart(2, "0")).join("");
}
// Sign-up tickets (caesar/ticket.md): both the old uid.sig and v2.uid.exp.sig are accepted; issue() still hands out
// the old format until every function accepts v2.
// The caller's address for per-caller caps. cf-connecting-ip and x-real-ip are set by the platform's proxy (Cloudflare),
// so a client can't choose them; the first x-forwarded-for entry is the client's own word and is used by nothing here.
// IPv6 callers are counted by their /64 (health.ts callerNet), so one line can't rotate addresses past the caps.
const clientIp = (req: Request) =>
  callerNet((req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") || "").split(",").pop() || "").trim() || "unknown");
// the ticket key is read on each call (ticketkeys.ts): TICKET_SECRET once set, the service key until then
const keys = () => ticketKeys(SERVICE, (k) => Deno.env.get(k));
const ticket = (id: string) => tickets(keys().sign).issue(id);
const whoIs = (t: unknown) => firstWho(keys().check, (k) => tickets(k).whoIs(t));
const caller = async (req: Request) =>
  "c:" + (await hmac("ip:" + clientIp(req))).slice(0, 16);

async function tooMany(source: string) {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count, error } = await db.from("events").select("id", { count: "exact", head: true })
    .eq("source", source).in("name", ["join", "order", "code_sent"].map(N)).gte("at", since);
  return !!error || (count ?? 0) >= PER_DAY;
}
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "");
// The customer's note keeps its line breaks (the rep reads it as they wrote it); every other control character goes,
// runs of blank lines fold to one, and spaces at the ends of each line are trimmed.
const noteText = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").split("\n").map((l) => l.replace(/ {2,}/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, max).trim() : "");
const orderNo = (id: string) => "K-" + String(id).slice(0, 6).toUpperCase();

// Mail and CRM settings. The test server (api-next) reads NAME_NEXT first when it is set, so it can send from
// Caesar's real domain or to a real rep without changing what the live site (api) does with the shared secrets.
let isNext = false;
// The test server (api-next) logs its own rows under other names (join_next, order_next, code_sent_next), so test
// sign-ups never count toward the live caps (codes for everyone a day, sign-ups per caller).
const N = (name: string) => (isNext ? name + "_next" : name);
const MAIL_KEYS = new Set(["RESEND_API_KEY", "MAIL_FROM", "REP_EMAIL", "CRM_WEBHOOK_URL", "CRM_WEBHOOK_KEY"]);
// Who gets mail and where specs go stays apart from the live site: on api-next REP_EMAIL and the CRM come only from
// their _NEXT secrets, never from the shared ones, so a test spec can't reach a real rep or Caesar's CRM.
// TURNSTILE_SECRET too: the test page has its own site key (security/human-check.js), so api-next checks only with TURNSTILE_SECRET_NEXT.
const NEXT_ONLY = new Set(["REP_EMAIL", "CRM_WEBHOOK_URL", "CRM_WEBHOOK_KEY", "TURNSTILE_SECRET"]);
// When the test server's own secrets can't be stored, it mails only this built-in test address (the person testing).
// It stays empty in git; only the deployed api-next copy carries an address. The live name (api) never reads it.
const TEST_FALLBACK = "";
const nextRep = () => Deno.env.get("REP_EMAIL_NEXT") || TEST_FALLBACK;
const nextTest = () => Deno.env.get("TEST_EMAILS_NEXT") || TEST_FALLBACK;
const env = (k: string) => isNext && k === "REP_EMAIL" ? nextRep() : isNext && NEXT_ONLY.has(k) ? Deno.env.get(k + "_NEXT")
  : (isNext && MAIL_KEYS.has(k) ? Deno.env.get(k + "_NEXT") : undefined) || Deno.env.get(k);
// The test server mails only the test addresses: REP_EMAIL_NEXT and TEST_EMAILS_NEXT (both comma lists).
// A sign-up code, a customer copy or a rep copy to any other address is not sent, so no real customer gets mail from it.
const testList = () => new Set([...repList(nextRep()), ...repList(nextTest())].map((a) => a.toLowerCase()));
const mayMail = (a: string) => !isNext || testList().has(a.trim().toLowerCase());

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// A new order's picture is looked for only in its customer's own folder, so a picture id can't pull in someone else's
// older picture. Orders saved before pictures had folders (before the app moved to this server) may look at viz/<viz>.jpg.
// GO-LIVE: set this to the hour this server goes live (review item 7), so an order saved after that can never use the old path.
const LEGACY_BEFORE = "2026-12-26T15:00:00+02:00";
const vizPaths = (viz: string, owner?: string, legacy?: boolean) => (owner && UUID.test(owner) ? [`${owner}/${viz}.jpg`] : []).concat(legacy ? [`${viz}.jpg`] : []);

// What deliver.ts needs from Supabase.
const deps: Deps = {
  env,
  fetch: (...a) => fetch(...a),
  // the mail service's answer can repeat an address; the log keeps the outcome, not the address
  log: async (orderId, r) => { await db.from("spec_deliveries").insert({ order_id: orderId, channel: r.channel, ok: r.ok, detail: r.detail.replace(/[^\s@"'<>,:]+@[^\s@"'<>,:]+/g, "[address]").slice(0, 300) }); },
  // Pictures live in the customer's folder (viz/<uid>/<viz>.jpg); pictures made before that are at viz/<viz>.jpg.
  vizFile: async (viz, owner, legacy) => {
    for (const p of vizPaths(viz, owner, legacy)) {
      const f = await db.storage.from("viz").download(p);
      if (!f.error && f.data) return new Uint8Array(await f.data.arrayBuffer());
    }
    return null;
  },
  vizSmall: async (viz, owner) => {
    if (!owner || !UUID.test(owner)) return null;
    const f = await db.storage.from("viz").download(`${owner}/${viz}.p.jpg`); // made by visualize when the phone asked for the small copy
    return !f.error && f.data ? new Uint8Array(await f.data.arrayBuffer()) : null;
  },
  vizLink: async (viz, owner, legacy) => {
    for (const p of vizPaths(viz, owner, legacy)) {
      const u = (await db.storage.from("viz").createSignedUrl(p, 60 * 60 * 24 * 30)).data?.signedUrl;
      if (u) return u;
    }
    return "";
  },
  allow: (a) => mayMail(a),
  setCrmRef: async (orderId, ref) => { await db.from("orders").update({ crm_ref: ref }).eq("id", orderId); },
};

// The customer's name, if they gave one at checkout. Kept on their account (not in a new column), newest wins.
async function nameOf(uid: string): Promise<string> {
  const u = await db.auth.admin.getUserById(uid);
  return text(u.data?.user?.user_metadata?.name, 60);
}
async function keepName(uid: string, name: string) {
  const u = await db.auth.admin.getUserById(uid);
  if (u.error || !u.data?.user || u.data.user.user_metadata?.name === name) return;
  const r = await db.auth.admin.updateUserById(uid, { user_metadata: { ...(u.data.user.user_metadata || {}), name } });
  if (r.error) console.error("keep name", cleanErr(r.error.message));
}

// Release 10 (spec): what the server's engine took off at the customer's word and its notes (a 0 for tables or chairs, #1034)
// ride on the order event, so a spec sent again from the back office still says "מה שהלקוח הוריד" and why there are no tables.
// Both are the server's own words (checkLines), never the browser's; capped so a row stays small.
export function keptNotes(removed: { id: string; name: string; reason: string }[], assumptions: string[]) {
  const r = (removed || []).slice(0, 30).map((x) => ({ id: String(x.id).slice(0, 40), name: String(x.name).slice(0, 120), reason: String(x.reason || "").slice(0, 160) }));
  const a = (assumptions || []).slice(0, 20).map((x) => String(x).slice(0, 300));
  return { ...(r.length ? { removed: r } : {}), ...(a.length ? { assumptions: a } : {}) };
}
// (spec night 29.12) the items' names and their notes in the customer's own language, as the page showed them (the server has
// no translator). They are the browser's words, so: only for lines the server itself kept, plain text, short, no Hebrew (a
// "translation" in Hebrew is no translation), and they reach only the customer's own copy; the rep's mail and the CRM stay Hebrew.
const PLAIN = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>"`\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim() : "");
export function localNames(v: unknown, ids: Iterable<string>): Record<string, [string, string]> | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const keep = new Set(ids), he = /[\u0590-\u05FF]/, out: Record<string, [string, string]> = {};
  for (const [id, x] of Object.entries(v as Record<string, unknown>).slice(0, 120)) {
    if (!keep.has(id) || !Array.isArray(x)) continue;
    const n = PLAIN(x[0], 120), r = PLAIN(x[1], 160);
    if (n && !he.test(n)) out[id] = [n, r && !he.test(r) ? r : ""];
  }
  return Object.keys(out).length ? out : undefined;
}
export const localBack = (lines: unknown, pr: Record<string, unknown>) => {
  const ln = localNames(pr.ln, Array.isArray(lines) ? (lines as Record<string, unknown>[]).map((l) => String(l?.id)) : []);
  return !ln || !Array.isArray(lines) ? lines : (lines as Record<string, unknown>[]).map((l) => ln[String(l?.id)] ? { ...l, ln: ln[String(l.id)][0], lr: ln[String(l.id)][1] || undefined } : l);
};
// (29.12) what the customer took out, with its name in their language where the page sent one (lines_l, or the stored ln)
export const removedLocal = <T extends { id: string }>(removed: T[], pr: Record<string, unknown>): (T & { ln?: string })[] => {
  const ln = localNames(pr.ln, removed.map((x) => x.id));
  return !ln ? removed : removed.map((x) => ln[x.id] ? { ...x, ln: ln[x.id][0] } : x);
};
export function notesBack(pr: Record<string, unknown>): { removed?: { id: string; name: string; reason: string }[]; assumptions?: string[] } {
  const r = Array.isArray(pr.removed) ? (pr.removed as Record<string, unknown>[]).filter((x) => x && typeof x.id === "string" && typeof x.name === "string").map((x) => ({ id: String(x.id), name: String(x.name), reason: typeof x.reason === "string" ? x.reason : "" })) : [];
  const a = Array.isArray(pr.assumptions) ? (pr.assumptions as unknown[]).filter((x): x is string => typeof x === "string") : [];
  return { ...(r.length ? { removed: removedLocal(r, pr) } : {}), ...(a.length ? { assumptions: a } : {}) };
}

// Release 12 (chat's short flow): which of the place and the seating the chat chose without asking, as known codes only
export const guessedIn = (v: unknown) => { const g = (Array.isArray(v) ? v : []).filter((k) => (GUESSABLE as readonly string[]).includes(String(k))).map(String); return g.length ? { guessed: [...new Set(g)] } : {}; };

// What the rep should know about the customer's past: specs sent before this one from the same email (one account per
// email) or the same phone, and how often they downloaded their spec. Test orders don't count on the live site.
// release 10 (spec): the page sends its event's id with each order (ev, a random uuid kept with that event only), and the
// order event keeps it in props. So a second spec from the same event is an update, one from another event is a new event,
// and an order with no id (sent before release 10) keeps the date rule.
export const EV_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const evIdOf = (v: unknown) => (typeof v === "string" && EV_ID.test(v) ? v.toLowerCase() : "");
async function historyOf(uid: string, phone: string, before: string, orderId: string, evId = ""): Promise<{ repeat?: Repeat; downloads?: { count: number; at: string } }> {
  const ids = new Set([uid]);
  if (phone) { const p = await db.from("profiles").select("id").eq("phone", phone).limit(20); for (const x of (p.data || []) as { id: string }[]) ids.add(x.id); }
  const o = await db.from("orders").select("id,created_at,event_date,note").in("user_id", [...ids]).lt("created_at", before).neq("id", orderId).order("created_at", { ascending: false }).limit(50);
  const prev = ((o.data || []) as { id: string; created_at: string; event_date: string | null; note: string | null }[]).filter((x) => isNext || !String(x.note || "").startsWith(TEST_NOTE));
  let ref = prev[0], sameEvent: boolean | undefined;
  if (prev.length && evId) {
    const e = await db.from("events").select("props").eq("name", N("order")).in("props->>order_id", prev.map((x) => x.id)).limit(50);
    const evOf = new Map(((e.data || []) as { props: Record<string, unknown> | null }[]).map((x) => [String(x.props?.order_id || ""), evIdOf(x.props?.ev)]));
    const hit = prev.find((x) => evOf.get(x.id) === evId);
    if (hit) { ref = hit; sameEvent = true; } else if (evOf.get(prev[0].id)) sameEvent = false;
  }
  const d = await db.from("events").select("at").eq("name", "spec_download").eq("user_id", uid).order("at", { ascending: false }).limit(50);
  return {
    repeat: prev.length ? { count: prev.length, no: orderNo(ref.id), at: String(ref.created_at), eventDate: String(ref.event_date), ...(sameEvent === undefined ? {} : { sameEvent }) } : undefined,
    downloads: d.data?.length ? { count: d.data.length, at: String(d.data[0].at) } : undefined,
  };
}

// Rebuilds the delivery spec from a saved order (for sending again).
async function specOf(orderId: string): Promise<Spec | null> {
  const o = await db.from("orders").select("id,created_at,user_id,guests,area,address,event_date,style,note,lines,visualization_url").eq("id", orderId).limit(1);
  const r = o.data?.[0];
  if (o.error || !r) return null;
  const who = await db.from("profiles").select("email,phone,verified").eq("id", r.user_id).limit(1);
  const style = r.style || "";
  // the seating picture kept with this order, checked again as strictly as when it came in
  const pp = planPath(r.user_id, r.id);
  const f = pp ? await db.storage.from("viz").download(pp) : null;
  const plan = f && !f.error && f.data ? checkPlanPng(planB64(new Uint8Array(await f.data.arrayBuffer()))) : "";
  // the chat's answers, kept on the order's own event row (orders has no column for them)
  const evr = await db.from("events").select("props").eq("name", N("order")).eq("props->>order_id", r.id).limit(1);
  const pr = (evr.data?.[0]?.props || {}) as Record<string, unknown>;
  const past = await historyOf(r.user_id, who.data?.[0]?.phone || "", r.created_at, r.id, evIdOf(pr.ev)).catch(() => ({}));
  return {
    ...past,
    orderId: r.id, no: orderNo(r.id), createdAt: r.created_at, guests: r.guests, date: String(r.event_date), address: r.address || "",
    area: r.area || "", areaName: AREA_NAMES[r.area] || r.area || "", style: style || null,
    layout: /שולחנות בר/.test(style) ? "bar" : /שולחן אחד ארוך/.test(style) ? "long" : "", note: String(r.note || "").replace(TEST_NOTE, "").trim(),
    lines: Array.isArray(r.lines) ? localBack(r.lines, pr) as Line[] : [], unchecked: !(Array.isArray(r.lines) && r.lines.length && r.lines.every((l: Record<string, unknown>) => l?.checked === true)) || undefined, viz: r.visualization_url || "", vizLegacy: Date.parse(r.created_at) < Date.parse(LEGACY_BEFORE), plan: plan || undefined,
    app: appNames(cleanAppNotes(pr.app, r.guests, ENGINE.catalog)), ...notesBack(pr),
    eventType: kindName(pr.kind) || undefined, kindSaid: kindName(pr.kind) ? undefined : saidText(pr.kind_said) || undefined, holiday: holidayName(pr.holiday) || undefined, details: (pr.details && typeof pr.details === "object" ? pr.details : undefined) as Spec["details"],
    chat: cleanChat(pr.chat).length ? cleanChat(pr.chat) : undefined,
    customer: { email: who.data?.[0]?.email || "", phone: who.data?.[0]?.phone || "", verified: who.data?.[0]?.verified === true, name: (await nameOf(r.user_id).catch(() => "")) || undefined }, userId: r.user_id,
    test: isNext || pr.test === true || String(r.note || "").startsWith(TEST_NOTE),
  };
}

// Work that may finish after the answer (Supabase keeps the function running for it); without that runtime, awaited.
// deno-lint-ignore no-explicit-any
async function later(p: Promise<unknown>) { const rt = (globalThis as any).EdgeRuntime; if (rt?.waitUntil) rt.waitUntil(p); else await p; }

// Specs from the last two days that never reached the rep (say, the mail service was down or not set up yet)
// go out with the next spec that does, and (when the repository variable MONITOR_SWEEP is on) every 15 minutes from the
// monitor (admin_sweep below), so a quiet day doesn't leave them waiting for a person. Older ones are left to the back
// office, so nothing stale is sent unasked. minAge: only tries older than this (the monitor gives the order's own
// request and the phone's retries 10 minutes first). Never more than 3 a run.
const STUCK_TRIES = 6;
async function sendStuck(exceptId: string, minAge = 0): Promise<{ stuck: number; sent: number; skipped?: string; left?: number }> {
  if (isNext) return { stuck: 0, sent: 0, skipped: "test server" }; // the test server never re-sends real customers' specs
  if (!repList(env("REP_EMAIL")).length || !env("RESEND_API_KEY")) return { stuck: 0, sent: 0, skipped: "not configured" };
  const now = Date.now(), since = new Date(now - 48 * 3600 * 1000).toISOString();
  // newest first (review 14.12): in a bad stretch the 48 hours can hold more rows than one read, and the newest are the ones that count
  const tried = await db.from("spec_deliveries").select("order_id,ok,detail,at").eq("channel", "rep_mail").gte("at", since).order("at", { ascending: false }).limit(1000);
  if (tried.error || !tried.data) return { stuck: 0, sent: 0, skipped: "log not readable" };
  const rows = tried.data as { order_id: string; ok: boolean; detail?: string; at?: string }[];
  // the mail plan's day or month limit was the newest answer in the last hour: trying again now only adds refused rows
  const newest = rows.reduce((a, x) => (!a || String(x.at || "") > String(a.at || "") ? x : a), null as (typeof rows)[number] | null);
  if (newest && !newest.ok && QUOTA_NAMES.some((q) => String(newest.detail || "").includes(q)) && now - Date.parse(String(newest.at)) < 3600e3)
    return { stuck: 0, sent: 0, skipped: "mail plan limit" };
  // done, or a key Resend already saw with another body (it would answer the same for 24h): left to "send again"
  const okIds = new Set(rows.filter((x) => x.ok || x.detail === SAME_KEY).map((x) => x.order_id));
  const fresh = new Set(rows.filter((x) => minAge && now - Date.parse(String(x.at || "")) < minAge).map((x) => x.order_id));
  // after STUCK_TRIES failed rep mails in 48 hours a spec is left to the back office's "send again" (the monitor already
  // reports it), so a spec Resend keeps refusing doesn't add a row every 15 minutes for two days
  const fails = new Map<string, number>(); for (const x of rows) if (!x.ok) fails.set(x.order_id, (fails.get(x.order_id) || 0) + 1);
  const all = [...new Set(rows.filter((x) => !x.ok && !okIds.has(x.order_id) && x.order_id !== exceptId && !fresh.has(x.order_id)).map((x) => x.order_id))];
  const left = all.filter((id) => (fails.get(id) || 0) >= STUCK_TRIES).length, todo = all.filter((id) => (fails.get(id) || 0) < STUCK_TRIES);
  let sent = 0;
  for (const id of todo.slice(0, 3)) {
    // one exact look before sending: an ok row this read did not reach means it already arrived
    const ok = await db.from("spec_deliveries").select("order_id").eq("channel", "rep_mail").eq("order_id", id).eq("ok", true).limit(1);
    if (ok.error || ok.data?.length) continue;
    const s = await specOf(id); if (s && (await deliver(deps, s, ["rep_mail"])).rep_mail) sent++;
  }
  return { stuck: all.length, sent, ...(left ? { left } : {}) };
}

// Step 1 of signing up: mail a 6-digit code to the address. Nothing else is sent to an address until it is proven.
async function join(b: Record<string, unknown>, source: string, ip = "") {
  const email = text(b.email, 120).toLowerCase(), phone = text(b.phone, 20).replace(/[^\d+]/g, "");
  if (!/^[^@\s,<>]+@[^@\s,<>]+\.[^@\s,<>]{2,}$/.test(email)) return json({ error: "email" }, 400);
  if (!/^\+?\d{9,15}$/.test(phone)) return json({ error: "phone" }, 400);
  if (!mayMail(email)) return json({ error: "test_only" }, 403); // the test server signs up only the test addresses
  // the human check (human.ts), before anything is counted, written or mailed; off while TURNSTILE_SECRET is unset
  if (await humanCheck(env("TURNSTILE_SECRET") || "", b.human, ip) === "no") return json({ error: "human" }, 403);
  if (await tooMany(source)) return json({ error: "limit" }, 429);
  const had = await db.from("email_codes").select("email,code_hash,phone,sent_at,tries").eq("email", email).limit(1);
  if (had.error) return json({ error: "server" }, 500);
  if (!canResend((had.data?.[0] as CodeRow) || null)) return json({ error: "wait" }, 429);
  // Caps on sending codes (verify.ts codeCapOk): per address a minute, an hour and a day, per caller an hour, and for
  // everyone in 24 hours. The send is CLAIMED first: its code_sent row goes in, then the rows up to and including it are
  // counted. Requests sent at the same moment all see the rows written before theirs, so a burst can't mail one address
  // twelve times or pass the caller's cap (review 13.12). A refused request removes its own row, so only sends that
  // passed stay logged, and one script can't use up everyone's daily cap.
  const eh = (await hmac("mail:" + mailbox(email))).slice(0, 16); // one mailbox, however the address is written
  const claim = await db.from("events").insert({ session: text(b.session, 40) || "-", name: N("code_sent"), source, props: { e: eh } }).select("id,at").single();
  if (claim.error || !claim.data) return json({ error: "server" }, 500);
  const mine = Date.parse(String(claim.data.at)), ago = (s: number) => new Date(mine - s * 1000).toISOString();
  // only rows up to this one's own id (events.id grows), so of requests sent together the earliest ones are sent
  const sent = () => db.from("events").select("id", { count: "exact", head: true }).eq("name", N("code_sent")).lte("id", claim.data.id);
  const [eMin, eHour, eDay, cHour, all] = await Promise.all([
    sent().eq("props->>e", eh).gt("at", ago(RESEND_SECONDS)), sent().eq("props->>e", eh).gt("at", ago(3600)), sent().eq("props->>e", eh).gt("at", ago(86400)),
    sent().eq("source", source).gt("at", ago(3600)), sent().gt("at", ago(86400)),
  ]);
  const before = (r: { count: number | null }) => Math.max(0, (r.count ?? 1) - 1); // the counts include this request's own row
  const failed = [eMin, eHour, eDay, cHour, all].some((r) => r.error);
  const refused = failed ? "server" : before(eMin) > 0 ? "wait"
    : !codeCapOk({ emailHour: before(eHour), emailDay: before(eDay), callerHour: before(cHour), allDay: before(all) }) ? "limit" : "";
  if (refused) {
    await db.from("events").delete().eq("id", claim.data.id);
    return json({ error: refused }, refused === "server" ? 500 : 429);
  }
  const code = newCode();
  const up = await db.from("email_codes").upsert({ email, code_hash: await hmac("mailcode:" + email + ":" + code), phone, sent_at: new Date().toISOString(), tries: 0 });
  if (up.error) { await db.from("events").delete().eq("id", claim.data.id); return json({ error: "server" }, 500); } // no code, so nothing is counted
  const m = codeEmail(code, text(b.lang, 4)); // the language picked on the start screen (index.html UIL), Hebrew when none
  if (!mayMail(email)) return json({ error: "test_only" }, 403);
  // one more try when the mail service is busy (codemail.ts); the key is this request's own claim, so a retry never mails twice
  const sentMail = await sendCodeMail({ fetch }, env("RESEND_API_KEY") || "", {
    from: env("MAIL_FROM") || "Caesar Events <onboarding@resend.dev>", to: [email], subject: (isNext ? "[בדיקה] " : "") + m.subject, html: m.html, text: m.text,
  }, "code/" + claim.data.id);
  if (!sentMail.ok) {
    console.error("code mail", sentMail.why, sentMail.detail); // never the address
    // the monitor's alert (admin health_report code_mail): the reason only, nothing about the customer
    await db.from("events").insert({ session: "-", name: N("code_mail_fail"), source: "fn", props: { why: sentMail.why, d: sentMail.detail.slice(0, 60) } }).then(() => {}, () => {});
    // only a refused address is the customer's to fix; anything on our side gets its own answer, so the app doesn't say "check the address"
    // "mail_off" (26.12): sending isn't set up on our side (no key, or the mail service refuses our sender, as Resend's test
    // sender does for every address but its owner's). Trying again won't help, so the app says sign-up opens soon, not "try in a few minutes".
    return sentMail.why === "address" ? json({ error: "mail" }, 502) : sentMail.why === "key" ? json({ error: "mail_off" }, 503) : json({ error: "mail_busy" }, 503);
  }
  return json({ ok: true, verify: true });
}

// Step 2: the right code gives the ticket. The address is now proven, so the phone sent with the code is kept.
async function verify(b: Record<string, unknown>, source: string) {
  const email = text(b.email, 120).toLowerCase(), code = text(b.code, 6);
  if (!/^\d{6}$/.test(code)) return json({ error: "code" }, 400);
  const st: CodeStore = {
    get: async (e) => {
      const g = await db.from("email_codes").select("email,code_hash,phone,sent_at,tries").eq("email", e).limit(1);
      if (g.error) throw new Error("code read failed");
      return (g.data?.[0] as CodeRow) || null;
    },
    claim: async (e, tries) => {
      const c = await db.from("email_codes").update({ tries: tries + 1 }).eq("email", e).eq("tries", tries).lt("tries", MAX_TRIES).select("email");
      if (c.error) throw new Error("code claim failed");
      return !!c.data?.length;
    },
  };
  const { v, row } = await tryCode(st, email, await hmac("mailcode:" + email + ":" + code));
  if (v === "locked") return json({ error: "tries" }, 429);
  if (v === "expired" || v === "wrong") return json({ error: "code" }, 400);
  if (v === "busy") return json({ error: "busy" }, 409); // another guess for this address was being checked
  await db.from("email_codes").delete().eq("email", email);
  // The phone comes with the code, from whoever proved the address. Without one (an older phone), a profile that
  // already has a phone keeps it, so someone who asks for a code to another person's address with their own number
  // cannot put that number on the other person's profile (security review item 5).
  let id: string | null = null;
  const found = await db.from("profiles").select("id,phone").eq("email", email).limit(1);
  if (found.error) return json({ error: "server" }, 500);
  const phone = phoneAfterCode(text(b.phone, 20), found.data?.[0]?.phone, row!.phone);
  if (found.data?.length) id = found.data[0].id;
  else {
    const made = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { phone } });
    if (made.error || !made.data?.user) return json({ error: "server" }, 500);
    id = made.data.user.id;
  }
  const up = await db.from("profiles").upsert({ id, email, phone: phone || null, verified: true });
  if (up.error) return json({ error: "server" }, 500);
  await db.from("events").insert({ session: text(b.session, 40) || "-", user_id: id, name: N("join"), source });
  return json({ ok: true, ticket: await ticket(id!) });
}

// Is this just-saved order over the customer's daily cap or the day's cap for everyone? Counts the orders saved in the
// 24 hours up to and including it (each server counts only its own: test orders' notes start with TEST_NOTE).
// A count that fails keeps the order: it already passed the caps before it was saved, and a database hiccup must not
// cost the customer their spec until tomorrow (spec team review, 13.12).
async function overCap(row: Found, uid: string) {
  const at = row.created_at, since = new Date(Date.parse(at) - 24 * 3600 * 1000).toISOString();
  const day = () => db.from("orders").select("id", { count: "exact", head: true }).gt("created_at", since).lte("created_at", at);
  const [mine, every, tests] = await Promise.all([day().eq("user_id", uid), day(), day().like("note", TEST_NOTE + "%")]);
  if (mine.error || every.error || tests.error) { console.error("order recount failed, order kept"); return false; }
  const own = isNext ? (tests.count ?? 0) : (every.count ?? 0) - (tests.count ?? 0);
  return (mine.count ?? 0) > (isNext ? ORDERS_PER_DAY_NEXT : ORDERS_PER_DAY) || own > (isNext ? ORDERS_ALL_DAY_NEXT : ORDERS_ALL_DAY);
}

async function order(b: Record<string, unknown>, source: string) {
  const uid = await whoIs(b.ticket);
  if (!uid) return json({ error: "join first" }, 401);
  const me = await db.from("profiles").select("verified").eq("id", uid).limit(1);
  if (me.error) return json({ error: "server" }, 500);
  if (me.data?.[0]?.verified !== true) return json({ error: "join first" }, 401); // a ticket from before email codes: sign up again
  // order_key: the phone's one key per spec. The same key again is the same order, answered without sending anything.
  const key = cleanKey(b.order_key ?? (b.order as Record<string, unknown> | undefined)?.order_key);
  if (key) {
    const had = await db.from("orders").select("id,user_id,created_at").eq("id", key).limit(1);
    if (had.error) return json({ error: "server" }, 500);
    if (had.data?.[0]?.user_id === uid) return await repeated(had.data[0] as Found);
    if (had.data?.length) return json({ error: "order_key" }, 409);
  }
  if (await tooMany(source)) return json({ error: "limit" }, 429);
  // a few specs a day per customer is plenty; more is a script, and each one mails a rep
  const dayAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const mine = await db.from("orders").select("id", { count: "exact", head: true }).eq("user_id", uid).gte("created_at", dayAgo);
  if (mine.error || (mine.count ?? 0) >= (isNext ? ORDERS_PER_DAY_NEXT : ORDERS_PER_DAY)) return json({ error: "limit" }, 429);
  // live and test orders share the table: each server counts only its own (test orders' notes start with TEST_NOTE),
  // so test runs never use up the live day and live orders never block the test server
  const day = () => db.from("orders").select("id", { count: "exact", head: true }).gte("created_at", dayAgo);
  const [every, tests] = await Promise.all([day(), day().like("note", TEST_NOTE + "%")]);
  const ownCount = isNext ? (tests.count ?? 0) : (every.count ?? 0) - (tests.count ?? 0);
  if (every.error || tests.error || ownCount >= (isNext ? ORDERS_ALL_DAY_NEXT : ORDERS_ALL_DAY)) { console.error("orders: daily cap for everyone reached"); return json({ error: "limit" }, 429); }
  const o = (b.order && typeof b.order === "object" ? b.order : {}) as Record<string, unknown>;
  const guests = Math.round(Number(o.guests));
  // (29.12, Noam: "אני רוצה שיהיה אופציה רק עד 100 אורחים") a new order above MAX_GUESTS is refused with its own key, so the page can say so.
  // Orders already stored keep working: the back office, the re-send and the sweep read the stored order and never come here.
  if (guests > MAX_GUESTS) return json({ error: "guests_max", max: MAX_GUESTS }, 400);
  if (!(guests >= MIN_GUESTS && guests <= (o.engine === 1 ? ENGINE_MAX_GUESTS : MAX_GUESTS))) return json({ error: "guests" }, 400);
  const overMax = guests > MAX_GUESTS; // Caesar's own limit: such a request needs a rep, so the rep email says so first
  const area = text(o.area, 12);
  if (!(area in AREA_NAMES)) return json({ error: "area" }, 400);
  const address = text(o.address, 200), date = text(o.event_date, 10);
  if (address.length < 5) return json({ error: "address" }, 400);
  // (24.12) a real day only: "2027-02-30" passed the pattern and rolled over to March in the rep's mail
  const day0 = new Date(date + "T12:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(+day0) || day0.toISOString().slice(0, 10) !== date || date < new Date().toISOString().slice(0, 10)) return json({ error: "date" }, 400);
  const viz = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(text(o.viz, 36)) ? text(o.viz, 36) : "";
  const note = customerNote(noteText(o.note, 300)); // the test mark is the server's own: never from what the customer typed
  const app = cleanAppNotes(o.app_notes, guests, ENGINE.catalog); // the phone's own notes: ids and a number, worded here
  const plan = checkPlanPng(o.plan_png); // the seating diagram as a picture for the rep; anything else is dropped
  const name = text(o.name, 60) || text(o.customer_name, 60); // optional, from the sign-up screen (older clients: customer_name); travels with the order to the rep and the CRM
  const layout = o.layout === "bar" || o.layout === "long" ? o.layout as string : "";
  const asked = Array.isArray(o.lines) ? o.lines.slice(0, 40) : [];
  let lines: Record<string, unknown>[] = [];
  let removed: { id: string; name: string; reason: string }[] = [], assumptions: string[] = [];
  let checked = true, dateSeason = "", catalogV = 0;
  const dropped: Dropped[] = []; // pieces the staff took down that this customer had picked (rep only)
  if (o.engine === 1) {
    // The quantity engine's list (contract.md v1). The server runs the engine itself on the input the phone sends
    // (lines.ts), so every name, quantity, reason and "added automatically" the rep reads is the system's own, never
    // text from the browser. An older phone without engine_input gets catalog names only, marked as not checked.
    // No prices ride on these lines: a rep reads the spec and writes the quote.
    const cat = await catalogNow(); // the same list the page read (the api's catalog action), so the rep reads what the customer saw
    catalogV = cat.v;
    const c = checkLines(ENGINE, dropHidden(cleanInput(o.engine_input, guests, date), cat.appHide, dropped), asked);
    if ("error" in c) return json({ error: c.error }, 400);
    lines = c.lines; removed = c.removed; assumptions = c.assumptions; checked = c.checked; dateSeason = c.season || "";
  } else {
    const { data: products, error } = await db.from("products").select("id,kind,name").eq("active", true);
    if (error || !products) return json({ error: "server" }, 500);
    const byId = new Map((products as { id: string; kind: string; name: string }[]).map((p) => [p.id, p]));
    const tables = Math.ceil(guests / SEATS), kinds: Record<string, number> = {};
    for (const l of asked as Record<string, unknown>[]) {
      const p = byId.get(String(l?.id));
      if (!p || lines.some((x) => x.id === p.id)) return json({ error: "lines" }, 400);
      // a light standing event has no dining tables, chairs or tablecloths
      if (layout === "bar" && (p.kind === "chair" || p.kind === "table" || p.id === "cloth")) continue;
      kinds[p.kind] = (kinds[p.kind] || 0) + 1;
      // quantities follow from the guest count; the phone does not get to choose them
      const q = layout === "bar" && p.id === "hibar" ? Math.ceil(guests / PER_BAR_TABLE)
        : p.kind === "chair" || p.id === "dish" ? guests : p.kind === "table" || p.id === "cloth" ? tables : 1;
      lines.push({ id: p.id, name: p.name, q, color: COLORS.includes(text(l.color, 12)) ? text(l.color, 12) : null, reason: text(l.reason, 160) || null, origin: l.origin === "auto" ? "auto" : "picked" });
    }
    if (layout === "bar" ? !lines.some((l) => l.id === "hibar") : kinds.chair !== 1 || kinds.table !== 1) return json({ error: "lines" }, 400);
  }
  // a piece the phone found no floor for in the photo (app_notes.tight, catalog ids only) keeps its line, and the customer's copy says the rep checks it
  if (app.tight?.length) for (const l of lines) if (app.tight.includes(String(l.id))) l.room = true;
  const ev = (o.event && typeof o.event === "object" ? o.event : {}) as Record<string, unknown>;
  // only the names the chat itself writes reach the rep; free text in these fields is dropped (lines.ts)
  const eventType = kindName(ev.kind_name), holiday = holidayName(ev.holiday_name);
  // no known kind: the customer's own answer to "what's the event" (engine_input.event.kind_text, lines.ts), for the rep only, shown as theirs
  const ei = (o.engine_input && typeof o.engine_input === "object" ? (o.engine_input as Record<string, unknown>).event : null) as Record<string, unknown> | null;
  const kindSaid = eventType ? "" : saidText(ei?.kind_text);
  // what the chat learned, for the rep: only the app's known codes pass
  const pick = (v: unknown, ok: string[]) => (typeof v === "string" && ok.includes(v) ? v : undefined);
  // where the customer came from (?from= on the app link, UX 14.12): known words only, kept on the order event for the rep card and the counts
  const from = pick(o.from, ["ad", "site", "rep"]), place = from === "site" ? pick(o.place, ["home", "header", "product", "thanks"]) : undefined;
  // what the customer asked a rep to call back about (chat, 13.12): known ids only, each once
  const callback = Array.isArray(ev.callback) ? [...new Set(ev.callback.filter((c): c is string => typeof c === "string" && CALLBACK_IDS.includes(c)))].slice(0, 5) : [];
  // the event date decides the season, as in the engine (13.12); the chat's word only when no date reached the engine
  const details = { season: pick(dateSeason || ev.season, ["summer", "mid", "winter"]), time: pick(ev.time, ["morning", "noon", "day", "evening"]), setting: pick(ev.setting, ["outdoor", "indoor", "both"]), food: pick(ev.food, ["buffet", "served", "light", "none"]), seating: pick(ev.seating, ["full", "mixed", "standing"]), lang: pick(ev.lang, ["en", "ru", "ar"]), ...(callback.length ? { callback } : {}), fallback: pick(ev.fallback, FALLBACK_IDS), ...guessedIn(ev.guessed) };
  // the chat itself (chatbrief.ts): plain text, short, at most 40 turns; the rep reads a brief, and the whole chat in the back office
  const chat = cleanChat(ev.answers);
  const pay = o.pay_method === "visa" ? "visa" : "apple";
  // the emptied photo of the customer's place (visualize keeps it in their own folder): its id only, so the rep desk can show it
  // beside the picture. The path is built from the signed-in customer's id, so an id can't point into anyone else's folder.
  const place_photo = typeof o.place_photo === "string" && UUID.test(o.place_photo) ? o.place_photo : undefined; // not "place": that is the page on Caesar's site the customer came from (#526)
  const style = [text(o.style, 40), LAYOUT_NAMES[layout] || ""].filter(Boolean).join(" · ") || null;
  // no prices: the money columns stay at zero until a rep writes a quote
  const put = (id?: string) => db.from("orders").insert({
    ...(id ? { id } : {}), user_id: uid, guests, area, address, event_date: date, style,
    // a test order is marked in the shared table: "[בדיקה]" leads its note and it is filed as cancelled, so it never waits for a quote
    note: isNext ? (TEST_NOTE + " " + note).trim() : note || null,
    lines, subtotal_ils: 0, vat_ils: 0, total_ils: 0, pay_method: pay, status: isNext ? "cancelled" : "new", visualization_url: viz || null,
  }).select("id,user_id,created_at").single();
  let ins: { data: Found | null; error: unknown };
  if (key) {
    const placed = await placeOnce({
      find: async (id) => { const f = await db.from("orders").select("id,user_id,created_at").eq("id", id).limit(1); if (f.error) throw new Error("order read failed"); return (f.data?.[0] as Found) || null; },
      insert: async (id) => { const r = await put(id); if (r.error?.code === "23505") return "taken"; if (r.error || !r.data) throw new Error("order insert failed"); return { row: r.data as Found }; },
    }, key, uid);
    if (placed.v === "foreign") return json({ error: "order_key" }, 409);
    if (placed.v === "repeat") return await repeated(placed.row);
    ins = { data: placed.row, error: null };
  } else ins = await put();
  if (ins.error || !ins.data) return json({ error: "server" }, 500);
  // The caps above are counted before the spec is built, so requests sent at the same moment all pass them together.
  // The saved order is counted again with the orders saved up to and including it, before anything is mailed; one
  // over a cap is removed again (review 13.12: twelve specs at once used to mean twelve rep mails).
  if (await overCap(ins.data, uid)) {
    await db.from("orders").delete().eq("id", ins.data.id);
    return json({ error: "limit" }, 429);
  }
  const no = orderNo(ins.data.id);
  // the seating picture is kept with the order, in this customer's own folder, so a spec sent again has it too
  const pp = plan ? planPath(uid, ins.data.id) : "";
  if (pp) {
    const up = await db.storage.from("viz").upload(pp, planBytes(plan), { contentType: "image/png", upsert: false, cacheControl: PIC_CACHE });
    if (up.error) console.error("plan not kept", cleanErr(up.error.message));
  }
  await db.from("events").insert({ session: text(b.session, 40) || "-", user_id: uid, name: N("order"), source, props: { guests, layout: layout || "rows", order_id: ins.data.id, test: isNext || undefined, from, place, catalog_v: catalogV || undefined, place_photo, ev: evIdOf(b.ev ?? o.ev) || undefined, kind: eventType || undefined, kind_said: kindSaid || undefined, holiday: holiday || undefined, details, app: Object.keys(app).length ? app : undefined, app_names: flaggedNames(app), chat: chat.length ? chat : undefined, brief: chat.length || note ? briefFor(chat, note) : undefined, ...keptNotes(removed, assumptions), ln: localNames(o.lines_l, lines.map((l) => String(l.id)).concat(removed.map((x) => x.id))) } });
  // the chat's answers are kept with the order event, so sending again (back office) shows the rep the same details
  const who = await db.from("profiles").select("email,phone,verified").eq("id", uid).limit(1);
  const email = who.data?.[0]?.email || "", phone = who.data?.[0]?.phone || "", verified = who.data?.[0]?.verified === true;
  if (name) await keepName(uid, name).catch((e) => console.error("keep name", cleanErr(e)));
  const customerName = name || (await nameOf(uid).catch(() => ""));
  const past = await historyOf(uid, phone, ins.data.created_at, ins.data.id, evIdOf(b.ev ?? o.ev)).catch((e) => { console.error("history", cleanErr(e)); return {}; });
  const sent = await deliver(deps, {
    orderId: ins.data.id, no, createdAt: ins.data.created_at, guests, date, address, area, areaName: AREA_NAMES[area],
    style, layout, note, lines: localBack(lines, { ln: localNames(o.lines_l, lines.map((l) => String(l.id))) }) as Spec["lines"], unchecked: !checked || undefined, viz, customer: { email, phone, verified, name: customerName || undefined }, userId: uid, eventType, kindSaid: kindSaid || undefined, removed: removedLocal(removed, { ln: o.lines_l }), dropped: dropped.length ? dropped : undefined, assumptions, overMax, details, holiday: holiday || undefined, plan: plan || undefined, test: isNext || undefined, app: appNames(app), chat: chat.length ? chat : undefined, ...past,
  });
  // Older specs that didn't reach the rep go out now, but only when this one did (when the mail service is slow or
  // down, trying three more would only make this customer wait longer), and after the answer, so the phone isn't kept.
  if (sent.rep_mail) await later(sendStuck(ins.data.id).catch((e) => console.error("stuck specs", cleanErr(e))));
  // delivered = Caesar actually has it (rep's inbox or CRM), not just our database
  return json({ ok: true, order_id: ins.data.id, no, duplicate: false, mailed: sent.customer_mail, delivered: sent.rep_mail || sent.crm });
}

// The answer to an order sent again: the first copy's order and what its delivery did so far. Nothing is sent.
// pending: the first copy is still sending (no delivery logged yet), so the app says saved, not delivered.
async function repeated(f: Found) {
  const log = await db.from("spec_deliveries").select("channel,ok").eq("order_id", f.id).limit(50);
  const rows = (log.data || []) as { channel: string; ok: boolean }[];
  const ok = (c: string) => rows.some((x) => x.channel === c && x.ok);
  return json({ ok: true, order_id: f.id, no: orderNo(f.id), duplicate: true, mailed: ok("customer_mail"), delivered: ok("rep_mail") || ok("crm"), pending: !rows.length });
}

async function track(b: Record<string, unknown>, req: Request) {
  const name = text(b.name, 40), session = text(b.session, 40);
  // SERVER_ONLY: every name family the functions write and count (the back office's caps on forget, the keeping-period run
  // and the picture sweep count admin_* rows; the monitor reads fn_error and code_* rows). A row posted here under one of
  // them could block a customer's deletion or a run for an hour, or fake an alert (security pass 14.12).
  if (!/^[a-z_]{2,40}$/.test(name) || SERVER_EVENTS.has(name) || SERVER_ONLY.test(name) || !session) return json({ error: "event" }, 400);
  const props = b.props && typeof b.props === "object" && JSON.stringify(b.props).length < 600 ? b.props : {};
  // the caller is kept as "e:" and a hash, so one phone (or script) can't fill the table
  const source = "e:" + (await caller(req)).slice(2);
  const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString(), minuteAgo = new Date(Date.now() - 60 * 1000).toISOString();
  const isErr = ERROR_EVENTS.includes(name);
  // each pool counts only its own rows: error reports, or every other usage event
  const count = (since: string, mine: boolean) => {
    let q = db.from("events").select("id", { count: "exact", head: true }).gte("at", since);
    q = mine ? q.eq("source", source) : q.like("source", "e:%");
    return isErr ? q.in("name", ERROR_EVENTS) : q.not("name", "like", "client_error%");
  };
  const own = await count(hourAgo, true);
  if (own.error || (own.count ?? 0) >= (isErr ? ERRORS_PER_HOUR : EVENTS_PER_HOUR)) return json({ error: "limit" }, 429);
  const all = await count(minuteAgo, false);
  if (all.error || (all.count ?? 0) >= (isErr ? ERRORS_PER_MINUTE_ALL : EVENTS_PER_MINUTE_ALL)) return json({ error: "limit" }, 429);
  const hour = await count(hourAgo, false);
  if (hour.error || (hour.count ?? 0) >= (isErr ? ERRORS_PER_HOUR_ALL : EVENTS_PER_HOUR_ALL)) return json({ error: "limit" }, 429);
  // funnel steps from the test site are kept apart (funnel_open_next …), so the stats tab's funnel counts only real visits
  // and carry no account: the counts don't need it, so a visit's steps are never tied to a person
  const funnel = /^funnel_[a-z_]+$/.test(name);
  const stored = funnel ? N(name) : name;
  await db.from("events").insert({ session, user_id: funnel ? null : await whoIs(b.ticket), name: stored, props, source });
  return json({ ok: true });
}

// Back office: wrong codes are counted per caller (8 an hour) and for all callers together (30 an hour). Past the caller's 8 that caller is locked for the hour; past the shared 30 only a long code (ADMIN_STRONG) still gets in.
// Two codes (release 17, spec's admin/roles.ts): ADMIN_CODE is the manager's; STAFF_CODE (24+ characters, never the manager's) is
// Caesar's staff's, and may read the delivery log and send a spec again, never run the sweep. Both count toward the same caps.
const STAFF_OK = new Set(["admin_deliveries", "admin_redeliver"]);
async function adminOk(req: Request, action = "") {
  const code = Deno.env.get("ADMIN_CODE") || "", staff = Deno.env.get("STAFF_CODE") || "";
  if (code.length < 8) return json({ error: "disabled" }, 503);
  const source = "d:" + (await hmac("ip:" + clientIp(req))).slice(0, 16);
  const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
  const sent = await hmac("code:" + (req.headers.get("x-admin-code") || ""));
  const isManager = sent === (await hmac("code:" + code));
  const isStaff = !isManager && staff.length >= ADMIN_STRONG && staff !== code && sent === (await hmac("code:" + staff));
  const right = isManager || isStaff;
  // A wrong code is written down first and then counted, its own row left out of the count, so wrong codes sent
  // together are held to the same caps as codes sent one by one. A try that is locked out takes its row back.
  let mine = "";
  if (!right) {
    const ins = await db.from("events").insert({ session: "-", name: "admin_fail", source }).select("id").single();
    if (ins.error || !ins.data) return json({ error: "locked" }, 429);
    mine = ins.data.id;
  }
  const own = mine ? 1 : 0;
  const locked = async () => {
    if (mine) await db.from("events").delete().eq("id", mine);
    return json({ error: "locked" }, 429);
  };
  const fails = await db.from("events").select("id", { count: "exact", head: true }).eq("source", source).eq("name", "admin_fail").gte("at", hourAgo);
  if (fails.error || (fails.count ?? 0) - own >= 8) return await locked();
  // Wrong codes are also capped for everyone together, so a caller with many addresses still gets few guesses.
  // With a long random code (ADMIN_STRONG characters or more) guessing is hopeless, so the right code still opens the
  // back office when that shared cap is full: a stranger's wrong guesses can't lock Caesar's staff out (review item 10).
  const all = await db.from("events").select("id", { count: "exact", head: true }).eq("name", "admin_fail").like("source", "d:%").gte("at", hourAgo);
  if (all.error || (all.count ?? 0) - own >= ADMIN_FAILS_ALL) {
    if (isManager && code.length >= ADMIN_STRONG) return null;
    if (isStaff) return STAFF_OK.has(action) ? null : json({ error: "role" }, 403); // a staff code is always 24+ characters
    return await locked();
  }
  if (!right) return json({ error: "code" }, 401);
  // a staff code is a right code (not counted as a wrong try), but opens only the staff's actions
  if (isStaff && !STAFF_OK.has(action)) return json({ error: "role" }, 403);
  return null;
}
// Which of these orders are test specs (their note starts with TEST_NOTE). null: the read failed.
async function testOrders(ids: string[]): Promise<Set<string> | null> {
  const out = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const r = await db.from("orders").select("id").in("id", ids.slice(i, i + 200)).like("note", TEST_NOTE + "%");
    if (r.error) return null;
    for (const x of (r.data || []) as { id: string }[]) out.add(String(x.id));
  }
  return out;
}
async function adminDeliveries(b: Record<string, unknown>) {
  const ids = (Array.isArray(b.ids) ? b.ids : []).map((x) => text(x, 36)).filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 100);
  let q = db.from("spec_deliveries").select("order_id,channel,ok,detail,at").order("at", { ascending: false }).limit(1000);
  if (ids.length) q = q.in("order_id", ids);
  const r = await q;
  if (r.error) return json({ error: "server" }, 500);
  let rows = (r.data || []) as { order_id: string; channel: string; ok: boolean; detail: string | null; at: string }[];
  if (isNext) { // the test copy shows only test specs' deliveries, like admin-next lists only test specs
    const tests = await testOrders([...new Set(rows.map((x) => x.order_id))]);
    if (!tests) return json({ error: "server" }, 500);
    rows = rows.filter((x) => tests.has(x.order_id));
  }
  // newest attempt per order and channel
  const out: Record<string, Record<string, unknown>> = {};
  for (const x of rows) { out[x.order_id] ||= {}; if (!out[x.order_id][x.channel]) out[x.order_id][x.channel] = { ok: x.ok, detail: x.detail, at: x.at }; }
  return json({ ok: true, deliveries: out, setup: { mail: !!env("RESEND_API_KEY"), rep: repList(env("REP_EMAIL")).length > 0, crm: (env("CRM_WEBHOOK_URL") || "").startsWith("https://") } });
}
async function adminRedeliver(b: Record<string, unknown>) {
  const id = text(b.id, 36);
  if (!/^[0-9a-f-]{36}$/.test(id)) return json({ error: "input" }, 400);
  const ch = (Array.isArray(b.channels) ? b.channels : ["rep_mail"]).filter((c) => ["rep_mail", "customer_mail", "crm"].includes(String(c))) as Channel[];
  if (!ch.length) return json({ error: "input" }, 400);
  if (isNext) { // the test copy never sends a real customer's spec again: it would go to the test rep list and log a
    // delivery on the real order that the real back office would then show
    const tests = await testOrders([id]);
    if (!tests) return json({ error: "server" }, 500);
    if (!tests.has(id)) return json({ error: "test_copy" }, 403);
  }
  const s = await specOf(id);
  if (!s) return json({ error: "not found" }, 404);
  // "Send again" is safe to press twice (two tabs, two reps, or a press while the first send is still on its way):
  // - a send already running for this spec on this server answers busy, and nothing more is sent;
  // - a channel that reached its target in the last 10 minutes is not sent again (already), so a slow success that the page
  //   didn't see yet doesn't become a second copy. Older than that, a press is a real "send me another copy".
  // - two presses on two servers at once: the database claim (spec_resends, 20261214_spec_resends.sql) lets one through.
  if (resending.has(id)) return json({ ok: true, busy: true, sent: {} });
  resending.add(id);
  const claim = await claimResend(id);
  if (claim === "busy") { resending.delete(id); return json({ ok: true, busy: true, sent: {} }); }
  try {
    const since = new Date(Date.now() - 10 * 60e3).toISOString();
    const done = await db.from("spec_deliveries").select("channel,ok").eq("order_id", id).eq("ok", true).gte("at", since).limit(20);
    const already = ch.filter((c) => !done.error && (done.data || []).some((r: { channel: string }) => r.channel === c));
    const todo = ch.filter((c) => !already.includes(c));
    // a new mail key: the rep asked for another copy, so the mail service must not treat it as the first one again
    const sent = todo.length ? await deliver(deps, s, todo, "again-" + Date.now()) : {} as Record<Channel, boolean>;
    for (const c of already) sent[c] = true;
    return json({ ok: true, sent, ...(already.length ? { already } : {}) });
  } finally { resending.delete(id); if (claim === "mine") await db.from("spec_resends").delete().eq("order_id", id); }
}
const resending = new Set<string>(); // specs being sent again right now, on this server
// The claim across servers. "busy": another server holds it. "none": the table isn't there yet (or the read failed), so the
// guard above is all there is, as before the migration. A claim older than 2 minutes is a server that stopped mid-send.
async function claimResend(id: string): Promise<"mine" | "busy" | "none"> {
  await db.from("spec_resends").delete().eq("order_id", id).lt("at", new Date(Date.now() - 2 * 60e3).toISOString());
  const r = await db.from("spec_resends").insert({ order_id: id });
  return !r.error ? "mine" : r.error.code === "23505" ? "busy" : "none";
}

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  isNext = new URL(req.url).pathname.includes("api-next");
  if (isHealth(req)) return await health(req, db, { mail: !!env("RESEND_API_KEY"), from: !!env("MAIL_FROM"), rep: repList(env("REP_EMAIL")).length > 0, crm: (env("CRM_WEBHOOK_URL") || "").startsWith("https://") }, ["mail", "rep"], cors); // docs/monitoring.md
  if (req.method === "GET") return json({ ok: true, verify_email: true, engine: ENGINE_STAMP, mail: !!env("RESEND_API_KEY"), rep: repList(env("REP_EMAIL")).length > 0, crm: (env("CRM_WEBHOOK_URL") || "").startsWith("https://"), human: !!env("TURNSTILE_SECRET"),
    // on the test server only: which of its own settings are set (yes or no, never a value)
    ...(isNext ? { next: { key: !!Deno.env.get("RESEND_API_KEY_NEXT"), from: !!Deno.env.get("MAIL_FROM_NEXT"), rep: repList(nextRep()).length, test_list: repList(nextTest()).length, builtin: !!TEST_FALLBACK && !Deno.env.get("TEST_EMAILS_NEXT"), crm: !!Deno.env.get("CRM_WEBHOOK_URL_NEXT") } } : {}) });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: Record<string, unknown>;
  try {
    const raw = await readBody(req, 1_500_000); // bytes; the checks below count characters
    if (raw === null || raw.length > 500000) return json({ error: "too large" }, 413);
    b = JSON.parse(raw);
    // only an order's seating diagram (a PNG, checked in order()) may make a request longer than 20,000 characters
    const o = b?.action === "order" && b.order && typeof b.order === "object" ? b.order as Record<string, unknown> : null;
    const pic = o && typeof o.plan_png === "string" ? o.plan_png.length : 0;
    if (raw.length - pic > 20000) return json({ error: "too large" }, 413);
  } catch { return json({ error: "bad json" }, 400); }
  try {
    if (b?.action === "join") return await join(b, await caller(req), clientIp(req));
    if (b?.action === "verify") return await verify(b, await caller(req));
    if (b?.action === "order") return await order(b, await caller(req));
    if (b?.action === "event") return await track(b, req);
    // the back office's catalog changes, cleaned through the shared loader, for the page to merge over its base the same way the
    // server does (code's condition 7). Read only, no prices (the loader never carries a price field), and the base when there are none.
    if (b?.action === "catalog") { const c = await catalogNow(); return json({ ok: true, v: c.v, overlay: c.overlay }); }
    if (b?.action === "admin_deliveries" || b?.action === "admin_redeliver" || b?.action === "admin_sweep") {
      const no = await adminOk(req, b.action);
      if (no) return no;
      // admin_sweep: the monitor's 15-minute run sends specs that never reached the rep (rep mail only, never the customer)
      if (b.action === "admin_sweep") return json({ ok: true, ...(await sendStuck("", 10 * 60e3)) });
      return b.action === "admin_deliveries" ? await adminDeliveries(b) : await adminRedeliver(b);
    }
    return json({ error: "action" }, 400);
  } catch (e) {
    console.error("api failed", cleanErr(e));
    await fnError(req, db, "api", e);
    return json({ error: "server" }, 500);
  }
}));
