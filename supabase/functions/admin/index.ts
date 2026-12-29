// Back office for Caesar's staff: usage figures, AI costs, customer specs, and the catalog
// (add, edit, hide or delete products, with a picture, name and measurements; pictures and names also from a file, import.ts).
// No prices for now (Noam, 22.12: not for customers and not for Caesar's staff): the catalog is read and edited without price_ils,
// and the column keeps whatever it holds, so prices can come back later.
// Every call must carry the admin code (the ADMIN_CODE secret) in the x-admin-code header.
import { siblingsOf, type SibRow } from "./siblings.ts";
import "jsr:@supabase/functions-js@2.120.0/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2.120.0";
import { placePath, planPathOf, vizPaths } from "./viz.ts";
import { appIds, extrasOf, fromCounts, noBidi } from "./extras.ts";
import { funnelCounts } from "./funnel.ts";
import { cleanTrack, missingTable, todayIL, TRACK_COLS } from "./track.ts";
import { eraseCustomer, forgetCustomer, FORGET_PER_HOUR, type ForgetDeps, sameEmail } from "./forget.ts";
import { type Account, activeAmong, CHECK_CAP, cutoff, EXPIRE_PER_RUN, expiredCustomers, keepMonths, PLACEHOLDER_MONTHS, RECENT_CAP, type SpecDates } from "./expire.ts";
import { planImport, templateCsv, type Product } from "./import.ts";
import { oldPictures, specsFor, type SpecRef, type StoredFile } from "./sweep.ts";
import { isTestCopy, isTestNote, testCopyRefusal, TEST_NOTE } from "./testcopy.ts";
import { callerNet, cleanErr, fnError, health, isHealth, readBody } from "./health.ts";
import { isPicture, pictureSize } from "./picture.ts";
import { bounceCheck, neverTried, sentId, undelivered } from "./deliveries.ts";
import { withCors } from "./cors.ts";
import { CHAT_EVENTS, dailyCosts } from "./costs.ts";
import { allowed, CODE_MIN, roleOf, staffStats } from "./roles.ts";
import { ACTS, UNDOABLE, ALL_DAYS, ALL_ROWS, bounds, repFailed, cleanLimits, LIMITS, type Limits, withStuck, CRM, type Crm, crmTo, counts, FILE_DAYS, FILE_HEAD, FILE_ROWS, fileRows, FILES_PER_DAY, type LeadIn, leadRow, range, SPEC_HEAD, specRows, staffMayExport, SUM_HEAD, summaryRows, type Track } from "./leads.ts";
import { book, workbook } from "./xlsx.ts";
import { applyChanges, type Ctx, type Item, LOADER, type LogRow, type Overlay, parseOverlay, photoType, PHOTOS_PER_DAY, resetAll, stripJpeg, undoItem, undoSave } from "./catalog.ts";

// ---- the leads (leads.ts): the specs in an Israel-day range, with the customer's name, phone and mail, the event's kind and
// the follow-up row; null when a read fails
async function leadRows(r: { from: string; to: string }, max: number, test: boolean, today: string) {
  const bd = bounds(r);
  let q = db.from("orders").select("id,created_at,status,guests,area,event_date,user_id,note").gte("created_at", bd.gte).lt("created_at", bd.lt);
  if (test) q = q.like("note", TEST_NOTE + "%");
  const o = await q.order("created_at", { ascending: false }).limit(max);
  if (o.error) return null;
  const rows = ((o.data ?? []) as { id: string; created_at: string; status: string | null; guests: number | null; area: string | null; event_date: string | null; user_id: string }[])
    .filter((x) => { const d = todayIL(new Date(x.created_at)); return d >= r.from && d <= r.to; });
  const ids = [...new Set(rows.map((x) => x.user_id))], oids = rows.map((x) => x.id);
  const [p, ev, fu, dl] = await Promise.all([
    ids.length ? db.from("profiles").select("id,email,phone").in("id", ids) : Promise.resolve({ data: [], error: null }),
    oids.length ? db.from("events").select("props").in("name", ["order", "order_next"]).in("props->>order_id", oids) : Promise.resolve({ data: [], error: null }),
    oids.length && (await tracking()) ? db.from("order_followups").select("order_id,updated_at," + TRACK_COLS.join(",")).in("order_id", oids) : Promise.resolve({ data: [], error: null }),
    oids.length ? db.from("spec_deliveries").select("order_id,channel,ok,detail").eq("channel", "rep_mail").in("order_id", oids) : Promise.resolve({ data: [], error: null }),
  ]);
  const sent = (dl.error ? null : (dl.data ?? [])) as { order_id: unknown; channel: unknown; ok: unknown; detail?: unknown }[] | null; // a failed read flags nothing
  if (p.error || ev.error) return null;
  const who = new Map(((p.data ?? []) as { id: string; email: string | null; phone: string | null }[]).map((x) => [x.id, x]));
  const props = new Map(((ev.data ?? []) as { props: Record<string, unknown> }[]).map((e) => [String(e.props?.order_id), e.props]));
  const tr = new Map(((fu.data ?? []) as unknown as (Track & { order_id: string })[]).map((x) => [String(x.order_id), x]));
  // the names, ten accounts at a time (code 29.12: "everything" can be thousands of rows)
  const names = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 10) for (const [id, nm] of await Promise.all(ids.slice(i, i + 10).map(async (id) => [id, await db.auth.admin.getUserById(id).then((u: { data?: { user?: { user_metadata?: { name?: unknown } } | null } }) => String(u.data?.user?.user_metadata?.name ?? "")).catch(() => "")] as const))) names.set(id, nm);
  return rows.map((x) => {
    const e = extrasOf(props.get(x.id), names.get(x.user_id)), w = who.get(x.user_id);
    const li: LeadIn = { ...x, name: e.name || "", phone: String(w?.phone ?? ""), email: String(w?.email ?? ""), kind: e.kind || e.kind_said || "", track: tr.get(x.id) ?? null };
    return { ...leadRow(li, today), user: x.user_id, rep_fail: sent ? repFailed(x.id, x.created_at, sent) : false };
  });
}

async function leadLimits(): Promise<Limits> {
  const r = await db.from("events").select("props").eq("name", "lead_limits").order("id", { ascending: false }).limit(1);
  return cleanLimits(r.data?.[0]?.props) ?? LIMITS;
}
// a lead's follow-up save, for one lead or many: the version check (two people on one lead), the status as the two stored
// fields (crmTo), and a log line with before and after, the code's role and the typed name
async function saveLead(idIn: string, fields: unknown, seen: string | null, crm: Crm | null, by: string, role: string): Promise<{ code: number; body: Record<string, unknown> }> {
  const id = idIn.slice(0, 36);
  if (!/^[0-9a-f-]{36}$/.test(id)) return { code: 400, body: { error: "input" } };
  if (!(await tracking())) return { code: 409, body: { error: "not_ready" } };
  const set = cleanTrack((fields && typeof fields === "object" ? fields : {}) as Record<string, unknown>, todayIL());
  if (typeof set === "string") return { code: 400, body: { error: set } };
  const [now0, ord] = await Promise.all([db.from("order_followups").select("order_id,updated_at," + TRACK_COLS.join(",")).eq("order_id", id).limit(1), db.from("orders").select("status").eq("id", id).limit(1)]);
  if (ord.error || !ord.data?.length) return { code: 404, body: { error: "not found" } };
  const cur = (now0.data?.[0] ?? null) as (Track & { updated_at?: string }) | null, status0 = String((ord.data[0] as { status?: string }).status ?? "new");
  if (seen !== null && seen !== String(cur?.updated_at ?? "")) return { code: 409, body: { error: "stale", track: cur ?? {}, status: status0 } };
  let status = status0;
  if (crm) { const c = crmTo(crm, status0); status = c.status; set.follow_up = c.follow_up; }
  if (status !== status0) { const u = await db.from("orders").update({ status }).eq("id", id); if (u.error) return { code: 500, body: { error: "server" } }; }
  const r = await db.from("order_followups").upsert({ order_id: id, ...set, updated_at: new Date().toISOString() }, { onConflict: "order_id" }).select("order_id,updated_at," + TRACK_COLS.join(","));
  if (r.error && missingTable(r.error)) { trackOn = false; trackAt = Date.now(); return { code: 409, body: { error: "not_ready" } }; }
  if (r.error) return { code: r.error.code === "23503" ? 404 : 500, body: { error: r.error.code === "23503" ? "not found" : "server" } };
  await db.from("events").insert({ session: "-", name: "lead_change", source: "admin:" + role, props: { order: id,
    before: { ...(cur ? Object.fromEntries(TRACK_COLS.map((k) => [k, cur[k as keyof Track] ?? null])) : {}), status: status0 }, after: { ...set, status }, by: by.replace(/[<>]/g, ""), role } });
  return { code: 200, body: { ok: true, track: r.data?.[0] || {}, status } };
}

// ---- Caesar's catalog on top of the repo's (catalog.ts). The public file is the only thing the app reads; who changed what lives
// in events ("catalog_change"), written here only. Every version is also created once as catalog/v/<n>.json with upsert off, so of
// two saves made on the same version only the first lands and the second gets the fresh file back (409 "stale").
// the live file, and the test copy's own (the api-next copy reads catalog/next.json, engine's catalog-live.ts), so tries there
// never touch what customers see
import SITE_BASE from "./engine/site.json" with { type: "json" };
import APP_IDS from "./engine/app-ids.json" with { type: "json" };
const BASE = new Map(LOADER.unslim(SITE_BASE).map((i) => [String(i.id), i as Item]));
const fileOf = (test: boolean) => (test ? "catalog/next.json" : "catalog/live.json"), versionsOf = (test: boolean) => (test ? "catalog/v-next" : "catalog/v");
async function readOverlay(test: boolean): Promise<{ o: Overlay | null; missing: boolean }> {
  const r = await db.storage.from("products").download(fileOf(test));
  if (r.error || !r.data) return { o: parseOverlay(null), missing: true }; // never saved yet: the repo catalog as it is
  return { o: parseOverlay(await r.data.text()), missing: false };
}
async function catalogLog(n = 400): Promise<LogRow[]> {
  const r = await db.from("events").select("at,props").eq("name", "catalog_change").order("id", { ascending: false }).limit(n);
  return ((r.data ?? []) as { at: string; props: unknown }[]).map((x) => ({ ...(x.props as LogRow), at: x.at } as LogRow));
}
// the pieces that can't be taken down: engine's protect list (guard over rules.json, 35 app ids, admin/engine/protect.json). An app
// piece is never in the overlay at all (hide takes only site-N and c-…), so it is refused here with its reason
import PROTECT from "./engine/protect.json" with { type: "json" };
// a site piece linked to an app piece (app_ids) is shown to customers as that app piece, so the app's piece is what to change, and
// it is locked here too (71 of the 972: hiding or renaming it would change nothing the customer sees)
// the app's own pieces (engine/catalog.json's ids; tests keep the copy equal): a name and a photo for all of them, and hiding for
// those no rule counts (engine's contract 29.12). A site piece linked to one is written under the app id (catalog.ts appTarget).
const APP = new Set<string>(APP_IDS as string[]);
const catalogGuard = (id: string) => (PROTECT as Record<string, string>)[id] || null;
async function writeOverlay(next: Overlay, log: LogRow[], role: string, test: boolean): Promise<"ok" | "stale" | "error"> {
  const body = JSON.stringify(next), blob = new Blob([body], { type: "application/json" });
  const v = await db.storage.from("products").upload(`${versionsOf(test)}/${next.v}.json`, blob, { contentType: "application/json", upsert: false });
  if (v.error) return /exist|duplicate|409/i.test(v.error.message) ? "stale" : "error";
  const live = await db.storage.from("products").upload(fileOf(test), new Blob([body], { type: "application/json" }), { contentType: "application/json", upsert: true, cacheControl: "30" });
  if (live.error) return "error";
  if (log.length) await db.from("events").insert(log.map((props) => ({ session: "-", name: "catalog_change", source: "admin:" + role, props })));
  return "ok";
}


// The caller's address for per-caller caps. cf-connecting-ip and x-real-ip are set by the platform's proxy (Cloudflare),
// so a client can't choose them; the first x-forwarded-for entry is the client's own word and is used by nothing here.
// IPv6 callers are counted by their /64 (health.ts callerNet), so one line can't rotate addresses past the caps.
const clientIp = (req: Request) =>
  callerNet((req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") || "").split(",").pop() || "").trim() || "unknown");

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-admin-code",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(Deno.env.get("SUPABASE_URL")!, SERVICE, { auth: { persistSession: false } });
const enc = new TextEncoder();
async function digest(text: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(SERVICE), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text)))).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const KINDS = ["chair", "table", "extra"];
// Specs the old site sent keep a price on each line (orders.lines[].price). No prices for now (Noam, 22.12: not for
// customers and not for Caesar's staff), so the spec list sends the lines without any price, cost or total field.
export const noPrice = (ls: unknown) => (Array.isArray(ls) ? ls.map((l) => (l && typeof l === "object" && !Array.isArray(l) ? Object.fromEntries(Object.entries(l).filter(([k]) => !/price|cost|total|sum|vat/i.test(k))) : l)) : ls);
const COLS = "id,kind,name,short_name,description,width_m,depth_m,height_m,image_url,sprite_key,active,sort,updated_at";
const STORE_HOST = (() => { try { return new URL(Deno.env.get("SUPABASE_URL") || "").hostname; } catch { return ""; } })();

// Rep follow-up (track.ts) is on once public.order_followups exists. Until then it is looked up again
// at most once a minute, so the controls appear soon after the migration runs, with no redeploy.
let trackOn = false, trackAt = 0;
async function tracking() {
  if (trackOn || Date.now() - trackAt < 60_000) return trackOn;
  trackAt = Date.now();
  const r = await db.from("order_followups").select("order_id," + TRACK_COLS.join(",")).limit(1);
  trackOn = !r.error;
  if (r.error && !missingTable(r.error)) console.error("followups check failed", cleanErr(r.error.message));
  return trackOn;
}

// Checks and normalises the editable fields of a product; returns an error code or the cleaned set.
function clean(f: Record<string, unknown>, creating: boolean): Record<string, unknown> | string {
  const set: Record<string, unknown> = {};
  if (creating || "name" in f) { const v = text(f.name, 80); if (v.length < 2) return "name"; set.name = v; set.short_name = v.split(" ").slice(0, 2).join(" "); }
  if ("description" in f) set.description = text(f.description, 200);
  for (const k of ["width_m", "depth_m", "height_m"]) if (k in f) {
    if (f[k] === null || f[k] === "") { set[k] = null; continue; }
    const v = Number(f[k]); if (!(v > 0 && v <= 20)) return "size"; set[k] = Math.round(v * 100) / 100;
  }
  if ("active" in f) set.active = f.active === true;
  // price_ils is not read from the back office while there are no prices (22.12): a field sent anyway is left out, and the column keeps its value
  if (creating) { const k = text(f.kind, 10); if (!KINDS.includes(k)) return "kind"; set.kind = k; }
  return set;
}
// Stores an uploaded product picture (JPEG/PNG/WebP as base64) in the public bucket and returns its address.
async function savePicture(id: string, b64: unknown, mime: unknown) {
  if (typeof b64 !== "string" || b64.length < 500 || b64.length > 2_600_000 || !/^[A-Za-z0-9+/=]+$/.test(b64.slice(0, 2000)) || !isPicture(b64)) return null; // its first bytes must be a JPEG, PNG or WebP
  const type = mime === "image/png" ? "image/png" : mime === "image/webp" ? "image/webp" : "image/jpeg";
  const path = `${id}-${Date.now()}.${type.split("/")[1]}`;
  const up = await db.storage.from("products").upload(path, Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { contentType: type });
  if (up.error) { console.error("picture failed", cleanErr(up.error.message)); return null; }
  return db.storage.from("products").getPublicUrl(path).data.publicUrl;
}

// The database and storage calls behind "delete this customer" (forget.ts). Each returns null when done, else the error.
const err = (r: { error: { message?: string } | null }) => (r.error ? String(r.error.message || "error") : null);
const forgetDeps: ForgetDeps = {
  ownerOf: async (id) => (await db.from("orders").select("user_id").eq("id", id).maybeSingle()).data?.user_id ?? null,
  // ilike for any case; % _ \ are escaped so the email matches only itself, and the exact match is checked again here
  ownersByEmail: async (email) => ((await db.from("profiles").select("id,email").ilike("email", email.replace(/[\\%_]/g, (c) => "\\" + c)).limit(3)).data || [])
    .filter((p: { email: string }) => sameEmail(p.email, email)).map((p: { id: string }) => p.id),
  profileOf: async (uid) => { const r = await db.from("profiles").select("email").eq("id", uid).maybeSingle(); return r.data ? { email: String(r.data.email || "") } : null; },
  ordersOf: async (uid) => (await db.from("orders").select("id,visualization_url,created_at").eq("user_id", uid)).data || [],
  // storage lists 1000 names a page; a customer who made many pictures over a year can have more, so read every page
  folder: async (uid) => {
    const names: string[] = [];
    for (let page = 0; page < 50; page++) {
      const got = (await db.storage.from("viz").list(uid, { limit: 1000, offset: page * 1000 })).data || [];
      names.push(...got.map((f: { name: string }) => f.name));
      if (got.length < 1000) break;
    }
    return names;
  },
  removeFiles: async (paths) => err(await db.storage.from("viz").remove(paths)),
  // their own events, then the events their phone sent in the same sessions before they signed up (only the session ties
  // those to them; a row with someone else's account on it is never touched, and the shared "-" session is left out)
  // the lead log (lead_change rows: status changes, calls, notes) names the spec, not the account, so it goes by the specs' ids;
  // in batches of 200 ids
  deleteLeadLog: async (ids) => {
    for (let i = 0; i < ids.length; i += 200) { const e = err(await db.from("events").delete().eq("name", "lead_change").in("props->>order", ids.slice(i, i + 200))); if (e) return e; }
    return null;
  },
  deleteEvents: async (uid) => {
    const s = await db.from("events").select("session").eq("user_id", uid).neq("session", "-").limit(1000);
    if (s.error) return err(s);
    const sessions = [...new Set(((s.data || []) as { session: string | null }[]).map((r) => String(r.session || "")).filter((x) => x && x !== "-"))];
    // the session rows first: once their own rows are gone, nothing ties those sessions to them, so a failure in between
    // would leave the session rows behind for good; this way a second try finds them again
    if (sessions.length) { const pre = err(await db.from("events").delete().in("session", sessions).is("user_id", null)); if (pre) return pre; }
    const ev = err(await db.from("events").delete().eq("user_id", uid));
    if (ev) return ev;
    // the picture-count rows stay for the costs, but no longer name the account (privacy notice: after a delete only the
    // record that it happened is left). who is "user:<id>", "returned:user:<id>", or either with "next:" in front; uid is a
    // checked UUID. A test copy's row keeps its "next:", so it still counts in the test copy's site-wide day (engine, 24.12)
    const nx = err(await db.from("visualizations").update({ who: "next:deleted" }).ilike("who", "next:%user:" + uid));
    if (nx) return nx;
    return err(await db.from("visualizations").update({ who: "deleted" }).ilike("who", "%user:" + uid));
  },
  deleteOrders: async (uid) => err(await db.from("orders").delete().eq("user_id", uid)),
  deleteCodes: async (email) => err(await db.from("email_codes").delete().eq("email", email)),
  deleteUser: async (uid) => { const r = await db.auth.admin.deleteUser(uid); return r.error ? String(r.error.message || "error") : null; },
  logDeletion: async (uid, why) => err(await db.from("deletion_log").insert({ user_id: uid, why })),
};

// Every account, and the dates of every spec sent or planned on or after the cutoff, for the keeping period
// (expire.ts). Older specs can't keep anyone, so they aren't read. null: a read failed or came back at its cap.
async function customerDates(cut: number): Promise<{ accounts: Account[]; specs: SpecDates[] } | null> {
  const accounts: Account[] = [];
  for (let page = 1; page <= 20; page++) {
    const r = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (r.error) return null;
    const users = (r.data?.users || []) as { id: string; created_at?: string; last_sign_in_at?: string }[];
    for (const u of users) accounts.push({ id: u.id, created_at: u.created_at ?? null, last_sign_in_at: u.last_sign_in_at ?? null });
    if (users.length < 1000) break;
  }
  const specs: SpecDates[] = [];
  const iso = new Date(cut).toISOString();
  for (const [col, from] of [["created_at", iso], ["event_date", iso.slice(0, 10)]] as const) {
    for (let at = 0; ; at += 1000) {
      if (at >= RECENT_CAP) return null;
      const r = await db.from("orders").select("user_id,event_date,created_at").gte(col, from).order("id").range(at, at + 999);
      if (r.error) return null;
      specs.push(...((r.data || []) as SpecDates[]));
      if ((r.data || []).length < 1000) break;
    }
  }
  return { accounts, specs };
}

// The customers past the keeping period: no account date, spec or app record on or after the cutoff. Checks at most
// CHECK_CAP candidates a call (oldest first); `more` says others wait for the next call. null: a read failed.
async function dueCustomers(months: number): Promise<{ due: string[]; accounts: number; more: boolean } | null> {
  const cut = cutoff(Date.now(), months);
  const got = await customerDates(cut);
  if (!got) return null;
  const candidates = expiredCustomers(got.accounts, got.specs, Date.now(), months);
  const checked = candidates.slice(0, CHECK_CAP), since = new Date(cut).toISOString();
  const active = await activeAmong(checked, async (ids, limit) => {
    const r = await db.from("events").select("user_id").in("user_id", ids).gte("at", since).limit(limit);
    return r.error ? null : ((r.data || []) as { user_id: string }[]).map((x) => String(x.user_id));
  });
  if (!active) return null;
  return { due: checked.filter((id) => !active.has(id)), accounts: got.accounts.length, more: candidates.length > checked.length };
}

// Every file in the viz storage with its upload time: the top level (old pictures) and each customer's folder.
// Capped so one call stays short; whatever is past the cap is handled on the next run.
// Signed links (an hour) for many viz pictures in one storage request; a path with no file is left out. If the batch call
// itself fails, each path is asked on its own as before, so the list still shows its pictures.
async function signAll(paths: string[]): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  if (!paths.length) return m;
  const s = await db.storage.from("viz").createSignedUrls(paths, 3600).catch(() => ({ data: null, error: true }));
  if (!s.error && Array.isArray(s.data)) {
    s.data.forEach((r: { signedUrl?: string | null; error?: unknown } | null, i: number) => { if (r && r.signedUrl && !r.error) m.set(paths[i], r.signedUrl); });
    return m;
  }
  for (const p of paths) { const u = (await db.storage.from("viz").createSignedUrl(p, 3600)).data?.signedUrl; if (u) m.set(p, u); }
  return m;
}
async function vizFiles(maxFolders = 3000): Promise<StoredFile[] | null> {
  type Item = { name: string; id: string | null; created_at: string | null };
  const list = async (prefix: string): Promise<Item[] | null> => {
    const out: Item[] = [];
    for (let offset = 0; offset < 20000; offset += 1000) {
      const r = await db.storage.from("viz").list(prefix, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
      if (r.error) return null;
      out.push(...(r.data as Item[]));
      if ((r.data || []).length < 1000) break;
    }
    return out;
  };
  const top = await list("");
  if (!top) return null;
  const files: StoredFile[] = [];
  let folders = 0;
  for (const it of top) {
    if (it.id && it.created_at) { files.push({ path: it.name, created_at: it.created_at }); continue; }
    if (it.id || ++folders > maxFolders) continue;
    const inner = await list(it.name);
    if (!inner) return null;
    for (const f of inner) if (f.id && f.created_at) files.push({ path: `${it.name}/${f.name}`, created_at: f.created_at });
  }
  return files;
}

// What the launch-day monitor reads (docs/monitoring.md, tools/monitor.mjs): errors the customer screens reported, specs
// that didn't reach the rep, the customer or the CRM, and how many specs came in. Read-only. The test copy (admin-next)
// counts only the test copy's errors and test specs, the real one only real ones. null: that table couldn't be read.
async function healthReport(test: boolean, hoursIn: number) {
  const hours = hoursIn >= 1 && hoursIn <= 168 ? Math.round(hoursIn) : 24;
  const since = new Date(Date.now() - hours * 3600 * 1000).toISOString();
  const er = await db.from("events").select("props,at").eq("name", test ? "client_error_next" : "client_error").gte("at", since).order("at", { ascending: false }).limit(500);
  let errors: { count: number; top: { k: string; m: string; w: string; s: string; n: number; last: string }[] } | null = null;
  if (!er.error) {
    const by = new Map<string, { k: string; m: string; w: string; s: string; n: number; last: string }>();
    for (const r of er.data || []) {
      const p = (r.props || {}) as Record<string, unknown>, k = text(p.k, 20), m = text(p.m, 160), w = text(p.w, 160), s = text(p.s, 20);
      const key = k + "|" + m + "|" + w, x = by.get(key);
      if (x) x.n++; else by.set(key, { k, m, w, s, n: 1, last: String(r.at) });
    }
    errors = { count: (er.data || []).length, top: [...by.values()].sort((a, b) => b.n - a.n).slice(0, 10) };
  }
  // the functions' own failures (health.ts fnError), grouped like the screens' errors
  const fe = await db.from("events").select("props,at").eq("name", test ? "fn_error_next" : "fn_error").gte("at", since).order("at", { ascending: false }).limit(500);
  // count leaves out "busy" ones (a slow or overloaded model, health.ts BUSY): those are in busy and in top, marked
  let fnErrors: { count: number; busy: number; top: { fn: string; w: string; m: string; n: number; last: string; busy?: boolean }[] } | null = null;
  if (!fe.error) {
    const by = new Map<string, { fn: string; w: string; m: string; n: number; last: string; busy?: boolean }>();
    let busy = 0;
    for (const r of fe.data || []) {
      const p = (r.props || {}) as Record<string, unknown>, fn = text(p.fn, 30), w = text(p.w, 60), m = text(p.m, 160), b = p.busy === true;
      if (b) busy++;
      const key = fn + "|" + w + "|" + m + "|" + b, x = by.get(key);
      if (x) x.n++; else by.set(key, { fn, w, m, n: 1, last: String(r.at), ...(b ? { busy: true } : {}) });
    }
    fnErrors = { count: (fe.data || []).length - busy, busy, top: [...by.values()].sort((a, b) => b.n - a.n).slice(0, 10) };
  }
  // sign-up code mails that didn't go (api codemail.ts): the reason only. quota/key/busy are ours and stop sign-ups;
  // address is a customer's typo, shown but not an alert. null: couldn't be read
  const cm = await db.from("events").select("props").eq("name", test ? "code_mail_fail_next" : "code_mail_fail").gte("at", since).limit(1000);
  let codeMail: { count: number; by_why: Record<string, number> } | null = null;
  if (!cm.error) {
    const by_why: Record<string, number> = {};
    for (const r of (cm.data || []) as { props: unknown }[]) {
      const w = text(((r.props || {}) as Record<string, unknown>).why, 10);
      const k = ["address", "quota", "key", "busy"].includes(w) ? w : "busy";
      by_why[k] = (by_why[k] || 0) + 1;
    }
    codeMail = { count: (cm.data || []).length, by_why };
  }
  const dl = await db.from("spec_deliveries").select("order_id,channel,at,detail").eq("ok", false).gte("at", since).limit(500);
  const od = await db.from("orders").select("id,note,created_at").gte("created_at", since).order("created_at", { ascending: false }).limit(1000);
  const mine = (note: unknown) => isTestNote(note) === test;
  type Row = Record<string, unknown>;
  let failed: { count: number; by_channel: Record<string, number> } | null = null;
  // what is still undelivered after the stuck sweep or send-again (deliveries.ts); null: couldn't be worked out
  let still: { count: number; by_channel: Record<string, number>; quota: number } | null = null;
  if (!dl.error) {
    const ids = [...new Set(((dl.data || []) as Row[]).map((r) => String(r.order_id)))];
    // order ids go in the request address, so they are read 100 at a time (hundreds of failures would pass its length limit)
    const notes: { data: Row[]; error: unknown } = { data: [], error: null };
    for (let i = 0; i < ids.length && !notes.error; i += 100) {
      const part = await db.from("orders").select("id,note").in("id", ids.slice(i, i + 100));
      if (part.error) notes.error = part.error; else notes.data.push(...((part.data || []) as Row[]));
    }
    if (!notes.error) {
      const keep = new Set(notes.data.filter((o: Row) => mine(o.note)).map((o: Row) => String(o.id)));
      const rows = ((dl.data || []) as Row[]).filter((r: Row) => keep.has(String(r.order_id)));
      const by_channel: Record<string, number> = {};
      for (const r of rows) by_channel[String(r.channel)] = (by_channel[String(r.channel)] || 0) + 1;
      failed = { count: rows.length, by_channel };
      const mineIds = [...keep], good: Row[] = [];
      let bad: unknown = null;
      for (let i = 0; i < mineIds.length && !bad; i += 100) {
        const part = await db.from("spec_deliveries").select("order_id,channel").eq("ok", true).in("order_id", mineIds.slice(i, i + 100)).limit(1000);
        if (part.error) bad = part.error; else good.push(...((part.data || []) as Row[]));
      }
      if (!bad) still = undelivered(rows as { order_id: unknown; channel: unknown; detail?: unknown }[], good as { order_id: unknown; channel: unknown }[]);
    }
  }
  const specs = od.error ? null : ((od.data || []) as Row[]).filter((o: Row) => mine(o.note));
  // (24.12) specs with no delivery row at all: saved, then the run stopped before mailing. null: couldn't be worked out
  let never: { count: number } | null = null;
  if (specs) {
    const ids = specs.map((o: Row) => String(o.id)), logged: Row[] = [];
    let bad: unknown = null;
    for (let i = 0; i < ids.length && !bad; i += 100) {
      const part = await db.from("spec_deliveries").select("order_id").in("order_id", ids.slice(i, i + 100)).limit(2000);
      if (part.error) bad = part.error; else logged.push(...((part.data || []) as Row[]));
    }
    if (!bad) never = neverTried(specs as { id: unknown; created_at: unknown }[], logged as { order_id: unknown }[], Date.now());
  }
  // rep mails Resend took but the rep's mailbox may have refused: the newest few sent over 10 minutes ago, this copy's only
  let bounces: Awaited<ReturnType<typeof bounceCheck>> = null;
  const mailKey = Deno.env.get("RESEND_API_KEY") || "";
  if (specs && mailKey) {
    const ours = new Set(specs.map((o: Row) => String(o.id)));
    const sent = await db.from("spec_deliveries").select("order_id,detail,at").eq("channel", "rep_mail").eq("ok", true).gte("at", since)
      .lte("at", new Date(Date.now() - 10 * 60e3).toISOString()).order("at", { ascending: false }).limit(50);
    if (!sent.error) {
      const ids = ((sent.data || []) as Row[]).filter((r: Row) => ours.has(String(r.order_id))).map((r: Row) => sentId(r.detail)).filter(Boolean);
      bounces = await bounceCheck(ids, mailKey, fetch);
    }
  }
  return { ok: true, test, hours, client_errors: errors, server_errors: fnErrors, failed_deliveries: failed, undelivered: still, never_tried: never, rep_mail_bounces: bounces, code_mail: codeMail, specs: specs ? specs.length : null, last_spec_at: specs?.[0]?.created_at ?? null, usage: await usage24(test) };
}

// The cost watch's counts for the last 24 hours (caesar/cost-watch.md), so tools/monitor.mjs can alert on them every hour in
// launch week. Read-only counts; null when a table can't be read. The test copy counts only test rows, live only live rows.
async function usage24(test: boolean) {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const N = (n: string) => (test ? n + "_next" : n);
  const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => { const r = await q; return r.error ? null : r.count ?? 0; };
  const ev = (names: string[]) => count(db.from("events").select("id", { count: "exact", head: true }).in("name", names).gte("at", since));
  const pics = test ? db.from("visualizations").select("who").like("who", "next:%") : db.from("visualizations").select("who").not("who", "like", "next:%");
  const pr = await pics.gte("at", since).limit(5000);
  let pictures: number | null = null, topCustomer: number | null = null;
  if (!pr.error) {
    const by = new Map<string, number>();
    for (const r of (pr.data || []) as { who: string }[]) { const w = String(r.who).replace(/^(next:)?returned:/, "$1"); by.set(w, (by.get(w) || 0) + 1); }
    pictures = (pr.data || []).length; topCustomer = by.size ? Math.max(...by.values()) : 0;
  }
  const [chat, codes, joins, adminFails, events] = await Promise.all([
    ev(["chat_turn", "size", "advise"].map(N)), ev([N("code_sent")]), ev([N("join")]), test ? Promise.resolve(0) : ev(["admin_fail"]),
    count(db.from("events").select("id", { count: "exact", head: true }).gte("at", since)), // every row, test or live: a flood fills the same table
  ]);
  return { pictures, top_customer_pictures: topCustomer, chat_calls: chat, codes_sent: codes, signups: joins, admin_fails: adminFails, all_events: events };
}

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const code = Deno.env.get("ADMIN_CODE") || "";
  // staff_code: true when no staff code is set (only the manager's opens) or when it is long enough; false is "weak" (code 29.12)
  const staffCode = Deno.env.get("STAFF_CODE") || "";
  if (isHealth(req)) return await health(req, db, { code: code.length >= 8, code_strong: code.length >= CODE_MIN, staff_code: !staffCode || (staffCode.length >= CODE_MIN && staffCode !== code) }, ["code", "staff_code"], cors); // docs/monitoring.md
  if (req.method === "GET") return json({ enabled: code.length >= 8 });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (code.length < 8) return json({ error: "disabled" }, 503);
  // No code header at all is not a guess, so it writes no admin_fail row (code, night 27.12: the live checks after each deploy left
  // "failed tries" on the desk that were only calls without a code). A header that is sent, even empty or only spaces, is still
  // written down and counted toward the lock below.
  if (!req.headers.has("x-admin-code")) return json({ error: "code" }, 401);

  // Wrong codes are counted per caller; after 8 in an hour that caller is locked out for the rest of the hour.
  // Like the other caps here, each try is written down first and then counted, own row included, so tries sent together
  // are held to the same 8. A locked try takes its row back; a right code takes its row back once checked.
  const source = "a:" + (await digest("ip:" + clientIp(req))).slice(0, 16);
  const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
  const attempt = await db.from("events").insert({ session: "-", name: "admin_fail", source, props: { pending: true } }).select("id").single();
  if (attempt.error || !attempt.data) return json({ error: "locked" }, 429);
  const fails = await db.from("events").select("id", { count: "exact", head: true }).eq("source", source).eq("name", "admin_fail").gte("at", hourAgo);
  if (fails.error || (fails.count ?? 0) > 8) {
    await db.from("events").delete().eq("id", attempt.data.id);
    return json({ error: "locked" }, 429);
  }
  // two codes (Noam 29.12): ADMIN_CODE is the manager's (everything, the costs included); STAFF_CODE, when set, is Caesar's staff's
  // (orders and the catalog, never a cost figure). The server decides by the code, not the page (roles.ts).
  const role = await roleOf(req.headers.get("x-admin-code") || "", code, staffCode, digest);
  if (!role) return json({ error: "code" }, 401);
  await db.from("events").delete().eq("id", attempt.data.id);

  let b: Record<string, unknown>;
  try {
    const raw = await readBody(req, 9_000_000); // bytes (a Hebrew price file is up to 3 bytes a character); characters below
    if (raw === null || raw.length > 3_000_000) return json({ error: "too large" }, 413);
    b = JSON.parse(raw);
  } catch { return json({ error: "bad json" }, 400); }
  if (!allowed(role, String(b.action))) return json({ error: "manager" }, 403);
  if (role === "staff" && b.action === "catalog_undo" && b.kind !== "item") return json({ error: "manager" }, 403); // restoring a whole save is the manager's
  // the test copy (admin-next): only test specs, and nothing that changes what the real back office or the old site shows
  const test = isTestCopy(req.url);
  if (test) {
    const why = testCopyRefusal(b);
    if (why) return json({ error: "test_copy", detail: why }, 403);
    if (b.action === "order_status" || b.action === "order_track") {
      const o = await db.from("orders").select("note").eq("id", text(b.id, 36)).limit(1);
      if (o.error || !isTestNote(o.data?.[0]?.note)) return json({ error: "test_copy", detail: "only test specs" }, 403);
    }
    if (b.action === "leads_set" || b.action === "lead_act" || b.action === "lead_log") {
      const ids = b.action === "leads_set" ? (Array.isArray(b.items) ? b.items.slice(0, 50) : []).map((x: { id?: unknown }) => text(x?.id, 36)) : [text(b.id, 36)];
      const o = ids.length ? await db.from("orders").select("note").in("id", ids) : { data: [], error: null };
      if (o.error || (o.data ?? []).length !== new Set(ids).size || !(o.data ?? []).every((x: { note?: unknown }) => isTestNote(x.note))) return json({ error: "test_copy", detail: "only test specs" }, 403);
    }
  }
  try {
    if (b.action === "health_report") return json(await healthReport(test, Number(b.hours)));
    if (b.action === "stats") {
      const days = Math.round(Number(b.days)) || 30;
      const r = await db.rpc("admin_stats", { days });
      if (r.error) return json({ error: "server" }, 500);
      // where the specs came from (UX 14.12): read from the order events; the figures above still show if this read fails
      const since = new Date(Date.now() - Math.min(Math.max(days, 1), 365) * 864e5).toISOString();
      const fr = await db.from("events").select("from:props->>from").eq("name", test ? "order_next" : "order").gte("at", since).limit(5000);
      // the customer funnel by route (UX 14.12): head counts only, no rows read; any failed count leaves the funnel out
      const funnel = await funnelCounts(async (ev, route) => {
        try {
          let q = db.from("events").select("id", { count: "exact", head: true }).eq("name", ev).gte("at", since);
          q = route === "none" ? q.is("props->>from", null) : q.eq("props->>from", route);
          const c = await q;
          return c.error ? null : c.count ?? 0;
        } catch { return null; }
      }, test).catch(() => null);
      // one source for "specs sent" (coordinator 29.12: 8 at the top over a funnel of zeros): the order events, which also give
      // the "from where" line. The top figure, the funnel's last step and the routes then always agree.
      const from = fr.error ? null : fromCounts(fr.data);
      if (from && funnel) funnel.sent = { ...from };
      const st = { ...r.data, ...(from ? { orders: from.ad + from.site + from.rep + from.none } : {}), from, by_from: funnel };
      return json({ ok: true, role, stats: role === "manager" ? st : staffStats(st) });
    }
    // the daily cost by Israel day (costs.ts): reads only, no database change; 62 days so this month and the last both fit
    if (b.action === "leads") {
      // the leads of the last 180 days, newest first, one short line each, and the counts of "what do I do now"; the page
      // searches and narrows by date on this list, and a file is made by leads_xlsx for the range on screen
      const today = todayIL(), r = range(new Date(Date.parse(today + "T12:00:00Z") - 179 * 864e5).toISOString().slice(0, 10), today, today, 180)!;
      const [rows0, lim] = await Promise.all([leadRows(r, 1000, test, today), leadLimits()]);
      if (!rows0) return json({ error: "server" }, 500);
      const rows = rows0.map((x) => withStuck(x, lim));
      return json({ ok: true, today, limits: lim, leads: rows, counts: counts(rows.map((x) => x.state), rows.map((x) => x.idle), lim), tracking: await tracking(), export: role === "manager" || staffMayExport(Deno.env.get("LEADS_EXPORT_STAFF")) });
    }
    if (b.action === "leads_xlsx" || b.action === "lead_xlsx") {
      // a ready Excel file (code's conditions 16-20): both codes, unless LEADS_EXPORT_STAFF=off for the staff; 10 files a day per
      // code; a range of at most 90 days and 500 rows, "everything" (a year, 5,000 rows) for the manager only; built here in
      // the answer, never a stored or public link; a log line with who, the range and the count, no customer details
      if (role !== "manager" && !staffMayExport(Deno.env.get("LEADS_EXPORT_STAFF"))) return json({ error: "export_off" }, 403);
      const by = text(b.by, 40).replace(/[<>]/g, "");
      if (by.length < 2) return json({ error: "by" }, 400);
      const day = new Date(Date.now() - 864e5).toISOString();
      const n = await db.from("events").select("id", { count: "exact", head: true }).eq("name", "leads_export").eq("source", "admin:" + role).gte("at", day);
      if (n.error) return json({ error: "server" }, 500);
      if ((n.count ?? 0) >= FILES_PER_DAY) return json({ error: "files_cap" }, 429);
      const today = todayIL();
      let file: Uint8Array, name: string, log: Record<string, unknown>;
      if (b.action === "leads_xlsx") {
        const all = b.all === true;
        if (all && role !== "manager") return json({ error: "manager" }, 403);
        // the whole year's file starts a year back unless the manager chose its days (the default range is the last 30)
        const r = range(all && !b.from ? new Date(Date.parse(today + "T12:00:00Z") - (ALL_DAYS - 1) * 864e5).toISOString().slice(0, 10) : b.from, b.to, today, all ? ALL_DAYS : FILE_DAYS);
        if (!r) return json({ error: "range" }, 400);
        const [rows0, lim] = await Promise.all([leadRows(r, all ? ALL_ROWS : FILE_ROWS, test, today), leadLimits()]);
        if (!rows0) return json({ error: "server" }, 500);
        const rows = rows0.map((x) => withStuck(x, lim)); // the summary counts the stuck ones by the manager's limits
        file = book([{ name: "סיכום", head: SUM_HEAD, rows: summaryRows(rows, r.from, r.to), filter: false }, { name: "לידים", head: FILE_HEAD, rows: fileRows(rows) }]);
        name = `לידים ${r.from} עד ${r.to}.xlsx`;
        log = { kind: all ? "leads_all" : "leads", from: r.from, to: r.to, rows: rows.length };
      } else {
        const id = text(b.id, 36);
        if (!/^[0-9a-f-]{36}$/.test(id)) return json({ error: "input" }, 400);
        const o = await db.from("orders").select("id,created_at,guests,area,event_date,lines,note").eq("id", id).limit(1);
        if (o.error || !o.data?.length) return json({ error: "not found" }, 404);
        const x = o.data[0] as { created_at: string; guests: number | null; area: string | null; event_date: string | null; lines: unknown; note: unknown };
        if (test && !isTestNote(x.note)) return json({ error: "test_copy" }, 403);
        const head: (string | number | Date | null)[][] = [["אורחים", x.guests, ""], ["תאריך האירוע", x.event_date ? new Date(x.event_date + "T12:00:00Z") : null, ""], ["אזור", x.area || "", ""], ["נכנס", new Date(x.created_at), ""], ["", null, ""]];
        file = workbook("מפרט", SPEC_HEAD, [...head, ...specRows(noPrice(x.lines))]); name = `מפרט ${id.slice(0, 8)}.xlsx`;
        log = { kind: "spec", order: id.slice(0, 8), rows: Array.isArray(x.lines) ? x.lines.length : 0 };
      }
      await db.from("events").insert({ session: "-", name: "leads_export", source: "admin:" + role, props: { ...log, by, role } });
      let bin = ""; for (let i = 0; i < file.length; i += 0x8000) bin += String.fromCharCode(...file.subarray(i, i + 0x8000));
      return json({ ok: true, name, b64: btoa(bin) });
    }
    if (b.action === "catalog_list") {
      const [{ o, missing }, log] = await Promise.all([readOverlay(test), catalogLog(200)]);
      return json({ ok: true, overlay: o, broken: o === null, missing, log });
    }
    if (["catalog_save", "catalog_undo", "catalog_reset"].includes(String(b.action))) {
      const by = text(b.by, 40).replace(/[<>]/g, ""); // the name the staff member typed at entry (one shared code for now)
      if (by.length < 2) return json({ error: "by" }, 400);
      const { o: cur } = await readOverlay(test), now = new Date().toISOString();
      if (b.action !== "catalog_reset") {
        if (!cur) return json({ error: "broken" }, 409); // only the manager's "back to the repo" replaces a broken file
        if (Number(b.v) !== cur.v) return json({ error: "stale", overlay: cur }, 409);
      }
      const log = await catalogLog(1000);
      const ctx: Ctx = { base: (id) => BASE.get(id) ?? null, guard: (id) => catalogGuard(id), app: (id) => APP.has(id), newId: () => "c-" + crypto.randomUUID().replace(/-/g, "").slice(0, 8),
        used: new Set([...log.map((r) => r.id), ...(cur?.add ?? []).map((x) => String(x.id))]) };
      const r = b.action === "catalog_save" ? applyChanges(cur!, b.changes as never, ctx, by, role, now)
        : b.action === "catalog_reset" ? resetAll(cur ?? { v: Math.max(0, ...log.map((x) => x.v)), at: "", hide: [], edit: {}, add: [], app: {} }, by, role, now)
        : b.kind === "save" ? undoSave(cur!, log, ctx, by, role, now) : undoItem(cur!, String(b.id ?? ""), log, ctx, by, role, now);
      if ("error" in r) return json({ error: r.error, id: (r as { id?: string }).id }, 400);
      const w = await writeOverlay(r.next, r.log, role, test);
      if (w === "stale") return json({ error: "stale", overlay: (await readOverlay(test)).o }, 409);
      if (w === "error") return json({ error: "server" }, 500);
      return json({ ok: true, overlay: r.next, added: (r as { added?: string[] }).added ?? [] });
    }
    if (b.action === "catalog_photo") {
      // a new picture for an item: the phone sends it already made smaller (JPEG, at most 1000 px) and a 160 px thumb; here only
      // a JPEG of at most 5 MB is taken, by its bytes, its EXIF and GPS blocks are cut, and the names are made here (uuid)
      const day = new Date(Date.now() - 864e5).toISOString();
      const used = await db.from("events").select("id", { count: "exact", head: true }).eq("name", "catalog_photo").gte("at", day);
      if ((used.count ?? 0) >= PHOTOS_PER_DAY) return json({ error: "photos_cap" }, 429);
      const bytes = (v: unknown) => { try { return typeof v === "string" && v.length < 7_200_000 ? Uint8Array.from(atob(v), (c) => c.charCodeAt(0)) : null; } catch { return null; } };
      const big = bytes(b.photo), small = bytes(b.thumb);
      if (!big || !small || photoType(big) !== "jpg" || photoType(small) !== "jpg") return json({ error: "image" }, 400);
      const a = stripJpeg(big), t = stripJpeg(small);
      if (a.length < 500 || t.length < 200) return json({ error: "image" }, 400);
      // viz 29.12: the picture model copies the piece from this photo; below 400 px on the short side it comes out soft, and a
      // strip longer than 3:1 is a panorama, not a piece (the page's photo-prep makes the long side 1600 px)
      const sz = pictureSize(b.photo as string);
      if (!sz || Math.min(sz.w, sz.h) < 400) return json({ error: "small" }, 400);
      if (Math.max(sz.w, sz.h) > 3 * Math.min(sz.w, sz.h)) return json({ error: "shape" }, 400);
      // engine's loader takes a picture only as catalog/img/<uuid>(-t).jpg, relative (CaesarCatalog.src makes it full)
      const name = crypto.randomUUID(), path = `catalog/img/${name}.jpg`, tpath = `catalog/img/${name}-t.jpg`;
      if (!LOADER.isImg(path) || !LOADER.isThumb(tpath)) return json({ error: "server" }, 500);
      for (const [p, data] of [[path, a], [tpath, t]] as const) {
        const up = await db.storage.from("products").upload(p, new Blob([data as Uint8Array<ArrayBuffer>], { type: "image/jpeg" }), { contentType: "image/jpeg", upsert: false });
        if (up.error) return json({ error: "server" }, 500);
      }
      await db.from("events").insert({ session: "-", name: "catalog_photo", source: "admin:" + role, props: { path } });
      return json({ ok: true, img: path, thumb: tpath });
    }
    if (b.action === "costs_days") {
      const since = new Date(Date.now() - 62 * 864e5).toISOString();
      const [v, e] = await Promise.all([
        db.from("visualizations").select("at,provider,ok,ms").gt("at", since).order("at").limit(20000),
        db.from("events").select("at,name,props").in("name", [...CHAT_EVENTS, test ? "viz_cost_next" : "viz_cost"]).gt("at", since).order("at").limit(20000),
      ]);
      return v.error || e.error ? json({ error: "server" }, 500) : json({ ok: true, costs: dailyCosts(v.data ?? [], e.data ?? [], Date.now(), test ? "viz_cost_next" : "viz_cost") });
    }
    if (b.action === "costs") {
      const num = (v: unknown, d: number) => (Number(v) > 0 && Number(v) < 100 ? Number(v) : d);
      const r = await db.rpc("admin_costs", { days: Math.round(Number(b.days)) || 30, image_ils: num(b.image_ils, 0.41), chat_ils: num(b.chat_ils, 0.03) });
      return r.error ? json({ error: "server" }, 500) : json({ ok: true, costs: r.data });
    }
    // A light check for the rep page: how many specs came in after a time, so the page can say a new one arrived without
    // reloading the whole list (pictures, sign-ups, chat answers). Ids and times only, nothing about the customer. The page checks
    // at most once a minute and stops on any answer but ok, so a tab left open with an old code never locks the office out.
    if (b.action === "orders_new") {
      const raw = typeof b.after === "string" && b.after.length <= 40 && /^\d{4}-\d{2}-\d{2}T/.test(b.after) ? b.after : "";
      const after = raw ? Date.parse(raw) : NaN; // an ISO time, as the page got it from orders; "12" would parse as a year
      if (!Number.isFinite(after)) return json({ error: "after" }, 400);
      let q = db.from("orders").select("id,created_at").gt("created_at", new Date(after).toISOString());
      if (test) q = q.like("note", TEST_NOTE + "%");
      const o = await q.order("created_at", { ascending: false }).limit(20);
      if (o.error) return json({ error: "server" }, 500);
      const rows = (o.data || []) as { id: string; created_at: string }[];
      return json({ ok: true, orders: rows.map((r) => ({ id: r.id, created_at: r.created_at })) }); // newest first; ids mark the new cards
    }
    if (b.action === "orders") {
      let q = db.from("orders").select("id,created_at,guests,area,address,event_date,style,note,lines,pay_method,status,user_id,visualization_url");
      if (test) q = q.like("note", TEST_NOTE + "%");
      // the customer card (29.12): one customer's specs, or one spec, with everything the desk shows
      if (typeof b.user === "string" && /^[0-9a-f-]{36}$/.test(b.user)) q = q.eq("user_id", b.user);
      else if (typeof b.id === "string" && /^[0-9a-f-]{36}$/.test(b.id)) q = q.eq("id", b.id);
      const o = await q.order("created_at", { ascending: false }).limit(100);
      if (o.error) return json({ error: "server" }, 500);
      const ids = [...new Set((o.data || []).map((x: { user_id: string }) => x.user_id))];
      const p = ids.length ? await db.from("profiles").select("id,email,phone,verified").in("id", ids) : { data: [], error: null };
      if (p.error) return json({ error: "server" }, 500);
      const who = new Map(((p.data || []) as { id: string; email: string | null; phone: string | null; verified: boolean | null }[]).map((x) => [x.id, x]));
      // the event type, holiday and chat answers are on the "order" event; the name is in the customer's sign-up
      const oids = (o.data || []).map((x: { id: unknown }) => String(x.id));
      const ev = oids.length ? await db.from("events").select("props").in("name", ["order", "order_next"]).in("props->>order_id", oids) : { data: [] };
      const propsOf = new Map(((ev.data || []) as { props: Record<string, unknown> }[]).map((e) => [String(e.props?.order_id), e.props]));
      // the pieces the phone flagged are catalog ids; the desk shows their names (UX rep audit 13.12)
      const flagged = [...new Set([...propsOf.values()].flatMap(appIds))];
      const pn = flagged.length ? await db.from("products").select("id,name").in("id", flagged) : { data: [] };
      const productName = new Map(((pn.data || []) as { id: string; name: string }[]).map((r) => [String(r.id), String(r.name || "")]));
      const names = new Map(await Promise.all(ids.map(async (id) => [id, await db.auth.admin.getUserById(id).then((u: { data?: { user?: { user_metadata?: { name?: unknown } } | null } }) => u.data?.user?.user_metadata?.name).catch(() => "")] as const)));
      const tr = await tracking();
      const fu = tr && oids.length ? await db.from("order_followups").select("order_id," + TRACK_COLS.join(",")).in("order_id", oids) : { data: [] };
      const trackOf = new Map(((fu.data || []) as Record<string, unknown>[]).map((r) => [String(r.order_id), { handler: r.handler, follow_up: r.follow_up, callback_on: r.callback_on, rep_note: r.rep_note }]));
      // the pictures' signed links in one request (up to 100 orders were up to 100 storage calls one after another, before the
      // first card could show), and the small copy (<id>.p.jpg, made when the phone asked for it) for the card's thumbnail
      const rows = (o.data || []) as { id: unknown; visualization_url: unknown; user_id: unknown; created_at: unknown }[];
      const full = rows.map((x) => vizPaths(x.visualization_url, x.user_id, x.created_at)), small = full.map((ps) => ps.map((p) => p.replace(/\.jpg$/, ".p.jpg")));
      const placeP = rows.map((x) => placePath(propsOf.get(String(x.id))?.place_photo, x.user_id)), planP = rows.map((x) => planPathOf(x.user_id, String(x.id)));
      const signed = await signAll([...new Set([...full.flat(), ...small.flat(), ...placeP, ...planP].filter(Boolean) as string[])]);
      const sibs = siblingsOf((o.data || []) as SibRow[]); // the same customer's other specs in this list (siblings.ts)
      const out = [];
      for (const [i, x] of (o.data || []).entries()) {
        const picture = full[i].map((p) => signed.get(p)).find(Boolean) || "", thumb = small[i].map((p) => signed.get(p)).find(Boolean) || "";
        // the place as the customer photographed it, emptied, and the seating plan: shown beside the picture (14.12)
        const place_photo = (placeP[i] && signed.get(placeP[i])) || "", plan = (planP[i] && signed.get(planP[i])) || "";
        out.push({ ...x, address: noBidi((x as { address?: unknown }).address), note: noBidi((x as { note?: unknown }).note), style: noBidi((x as { style?: unknown }).style), lines: noPrice((x as { lines?: unknown }).lines), ...extrasOf(propsOf.get(String(x.id)), names.get(x.user_id), (id) => productName.get(id) || "", (x as { event_date?: unknown }).event_date, (x as { lines?: unknown }).lines), picture, thumb, place_photo, plan, no: "K-" + String(x.id).slice(0, 6).toUpperCase(), email: who.get(x.user_id)?.email || "", phone: who.get(x.user_id)?.phone || "", verified: who.get(x.user_id)?.verified === true, user_id: undefined, visualization_url: undefined, ...(tr ? { track: trackOf.get(String(x.id)) || {} } : {}), ...(sibs.get(String(x.id)) || {}) });
      }
      return json({ ok: true, orders: out, tracking: tr, today: todayIL() });
    }
    if (b.action === "order_status") {
      const status = text(b.status, 12);
      if (!["new", "confirmed", "paid", "cancelled"].includes(status) || !/^[0-9a-f-]{36}$/.test(text(b.id, 36))) return json({ error: "input" }, 400);
      const r = await db.from("orders").update({ status }).eq("id", text(b.id, 36)).select("id");
      return r.error || !r.data?.length ? json({ error: "not found" }, 404) : json({ ok: true });
    }
    if (b.action === "order_track") {
      const r = await saveLead(String(b.id ?? ""), b.fields, "seen" in b ? String(b.seen ?? "") : null, null, text(b.by, 40), role);
      return json(r.body, r.code);
    }
    if (b.action === "leads_set") {
      // the list row, and several leads at once (29.12): status, handler, call-back date and note; each lead keeps its own
      // version check, so one lead someone else just changed is refused without stopping the others
      const items = Array.isArray(b.items) ? b.items.slice(0, 50) : [];
      if (!items.length) return json({ error: "input" }, 400);
      const out = [];
      for (const it of items as Record<string, unknown>[]) {
        const crm = CRM.includes(it?.crm as Crm) ? (it.crm as Crm) : null;
        const r = await saveLead(String(it?.id ?? ""), it?.fields, typeof it?.seen === "string" ? it.seen : null, crm, text(b.by, 40), role);
        out.push({ id: String(it?.id ?? "").slice(0, 36), code: r.code, ...r.body });
      }
      return json({ ok: true, results: out });
    }
    if (b.action === "lead_act") {
      // "התקשרתי", "נשלח וואטסאפ" or a note on the lead's log; it counts as touching the lead (its version moves on)
      const id = text(b.id, 36), act = String(b.act ?? "");
      if (!/^[0-9a-f-]{36}$/.test(id) || !(act in ACTS)) return json({ error: "input" }, 400);
      const note = String(b.text ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
      if (act === "note" && note.length < 2) return json({ error: "input" }, 400);
      if (!(await tracking())) return json({ error: "not_ready" }, 409);
      // an undo names the press it takes back by its time: one of the undoable acts on this lead, by the same name, within the hour
      let ref: string | null = null;
      if (act === "undo") {
        ref = text(b.ref, 40); const by0 = text(b.by, 40).replace(/[<>]/g, "");
        if (!ref || isNaN(Date.parse(ref)) || Date.now() - Date.parse(ref) > 36e5) return json({ error: "too_late" }, 400);
        const hit = await db.from("events").select("props").eq("name", "lead_change").eq("props->>order", id).eq("at", ref).limit(1);
        const p0 = hit.data?.[0]?.props as Record<string, unknown> | undefined;
        if (hit.error || !p0 || !UNDOABLE.includes(String(p0.act)) || String(p0.by ?? "") !== by0) return json({ error: "not found" }, 404);
      }
      const o = await db.from("orders").select("id").eq("id", id).limit(1);
      if (o.error || !o.data?.length) return json({ error: "not found" }, 404);
      const at = new Date().toISOString();
      const up = await db.from("order_followups").upsert({ order_id: id, updated_at: at }, { onConflict: "order_id" }).select("updated_at");
      if (up.error) return json({ error: "server" }, 500);
      await db.from("events").insert({ session: "-", name: "lead_change", source: "admin:" + role, props: { order: id, act, text: act === "undo" ? null : note || null, ...(ref ? { ref } : {}), by: text(b.by, 40).replace(/[<>]/g, ""), role } });
      return json({ ok: true, v: up.data?.[0]?.updated_at ?? at });
    }
    if (b.action === "lead_limits_set") {
      const lim = cleanLimits(b.limits);
      if (!lim) return json({ error: "input" }, 400);
      await db.from("events").insert({ session: "-", name: "lead_limits", source: "admin:" + role, props: { ...lim, by: text(b.by, 40).replace(/[<>]/g, "") } });
      return json({ ok: true, limits: lim });
    }
    if (b.action === "lead_log") {
      const id = text(b.id, 36);
      if (!/^[0-9a-f-]{36}$/.test(id)) return json({ error: "input" }, 400);
      const r = await db.from("events").select("at,props").eq("name", "lead_change").eq("props->>order", id).order("id", { ascending: false }).limit(100);
      return r.error ? json({ error: "server" }, 500) : json({ ok: true, log: (r.data ?? []).map((x: { at: string; props: Record<string, unknown> }) => ({ at: x.at, ...x.props })) });
    }
    if (b.action === "customer_forget") {
      // At most FORGET_PER_HOUR tries an hour from the whole back office, so a leaked code can't empty the list.
      // The try is written down first and then counted, own row included, so requests sent together can't all pass.
      const mine = await db.from("events").insert({ session: "-", name: "admin_forget", source, props: { pending: true } }).select("id").single();
      if (mine.error || !mine.data) return json({ error: "server" }, 500);
      const recent = await db.from("events").select("id", { count: "exact", head: true }).eq("name", "admin_forget").like("source", "a:%").gte("at", hourAgo);
      if (recent.error || (recent.count ?? 0) > FORGET_PER_HOUR) {
        await db.from("events").delete().eq("id", mine.data.id);
        return recent.error ? json({ error: "server" }, 500) : json({ error: "busy" }, 429);
      }
      const r = await forgetCustomer(forgetDeps, b.id, b.email);
      await db.from("events").update({ props: r.ok ? { orders: r.orders, files: r.files } : { error: r.error, done: r.done } }).eq("id", mine.data.id);
      if (!r.ok) {
        if (r.error === "server") console.error("customer_forget stopped after", (r.done || []).join(","));
        return json({ error: r.error, done: r.done }, r.error === "input" || r.error === "confirm" ? 400 : r.error === "not found" ? 404 : 500);
      }
      return json({ ok: true, orders: r.orders, files: r.files });
    }
    if (b.action === "customers_expire") {
      // The keeping period (expire.ts). Without run: how many customers are past it (with the placeholder period while
      // the CUSTOMER_KEEP_MONTHS secret is not set). With run: delete up to EXPIRE_PER_RUN of them, only when the secret
      // is set. Like the picture sweep, each call is written down first and then counted, own row included: a count at
      // most once a minute, a delete at most once an hour.
      const run = b.run === true, months = keepMonths(Deno.env.get("CUSTOMER_KEEP_MONTHS"));
      if (run && months === null) return json({ error: "off" }, 409);
      const mine = await db.from("events").insert({ session: "-", name: "admin_expire", source, props: { run, pending: true } }).select("id").single();
      if (mine.error || !mine.data) return json({ error: "server" }, 500);
      const since = new Date(Date.now() - (run ? 3600 : 60) * 1000).toISOString();
      let q = db.from("events").select("id", { count: "exact", head: true }).eq("name", "admin_expire").like("source", "a:%").gte("at", since);
      if (run) q = q.eq("props->>run", "true");
      const recent = await q;
      if (recent.error || (recent.count ?? 0) > 1) {
        await db.from("events").delete().eq("id", mine.data.id);
        return recent.error ? json({ error: "server" }, 500) : json({ error: "busy" }, 429);
      }
      const use = months ?? PLACEHOLDER_MONTHS, got = await dueCustomers(use);
      if (!got) {
        await db.from("events").update({ props: { run, months: use, failed: "read" } }).eq("id", mine.data.id);
        return json({ error: "server" }, 500);
      }
      const due = got.due;
      const base = { months: use, on: months !== null, expired: due.length, accounts: got.accounts, ...(got.more ? { more: true } : {}) };
      if (!run) {
        await db.from("events").update({ props: { run, ...base } }).eq("id", mine.data.id);
        return json({ ok: true, ...base });
      }
      let erased = 0, failed = 0;
      for (const uid of due.slice(0, EXPIRE_PER_RUN)) {
        const prof = await forgetDeps.profileOf(uid);
        const r = await eraseCustomer(forgetDeps, uid, prof?.email || "", "expire");
        if (r.ok) erased++; else failed++;
      }
      await db.from("events").update({ props: { run, ...base, erased, failed } }).eq("id", mine.data.id);
      return failed ? json({ error: "partly", ...base, erased, failed }, 500) : json({ ok: true, ...base, erased, left: due.length - erased });
    }
    if (b.action === "pictures_sweep") {
      // Without run: how many old pictures there are. With run: delete them.
      // Each call is written down first and then counted, own row included: a count at most once a minute, a delete
      // at most once an hour, so a leaked code can't make the function list or delete in a loop.
      const run = b.run === true;
      const mine = await db.from("events").insert({ session: "-", name: "admin_sweep", source, props: { run, pending: true } }).select("id").single();
      if (mine.error || !mine.data) return json({ error: "server" }, 500);
      const since = new Date(Date.now() - (run ? 3600 : 60) * 1000).toISOString();
      let q = db.from("events").select("id", { count: "exact", head: true }).eq("name", "admin_sweep").like("source", "a:%").gte("at", since);
      if (run) q = q.eq("props->>run", "true");
      const recent = await q;
      if (recent.error || (recent.count ?? 0) > 1) {
        await db.from("events").delete().eq("id", mine.data.id);
        return recent.error ? json({ error: "server" }, 500) : json({ error: "busy" }, 429);
      }
      const files = await vizFiles();
      const specs = files && await specsFor(files, async (by, ids) => {
        if (by === "place_photo") { // the emptied place photo is named on the spec's order event (api order(), props.place_photo)
          const e = await db.from("events").select("props,at").in("name", ["order", "order_next"]).in("props->>place_photo", ids).limit(1000);
          if (e.error) return null;
          return ((e.data || []) as { props: Record<string, unknown> | null; at: string }[])
            .filter((x) => typeof x.props?.place_photo === "string" && typeof x.props?.order_id === "string")
            .map((x) => ({ id: String(x.props!.order_id), visualization_url: String(x.props!.place_photo), created_at: x.at }));
        }
        const r = await db.from("orders").select("id,visualization_url,created_at").in(by, ids);
        return r.error ? null : (r.data || []) as SpecRef[];
      });
      if (!files || !specs) return json({ error: "server" }, 500);
      const { orphans, sent } = oldPictures(files, specs, Date.now());
      if (!run) {
        await db.from("events").update({ props: { run, orphans: orphans.length, sent: sent.length } }).eq("id", mine.data.id);
        return json({ ok: true, orphans: orphans.length, sent: sent.length });
      }
      const all = orphans.concat(sent);
      let removed = 0;
      for (let i = 0; i < all.length; i += 100) {
        const r = await db.storage.from("viz").remove(all.slice(i, i + 100));
        if (r.error) break;
        removed += Math.min(100, all.length - i);
      }
      await db.from("events").update({ props: { run, orphans: orphans.length, sent: sent.length, removed } }).eq("id", mine.data.id);
      return removed === all.length ? json({ ok: true, removed }) : json({ error: "storage", removed }, 500);
    }
    if (b.action === "products") {
      const r = await db.from("products").select(COLS).order("sort");
      return r.error ? json({ error: "server" }, 500) : json({ ok: true, products: r.data });
    }
    if (b.action === "product_create") {
      const set = clean((b.fields && typeof b.fields === "object" ? b.fields : {}) as Record<string, unknown>, true);
      if (typeof set === "string") return json({ error: set }, 400);
      const id = "c-" + crypto.randomUUID().slice(0, 8);
      const url = await savePicture(id, b.image, b.image_mime);
      if (!url) return json({ error: "image" }, 400);
      const r = await db.from("products").insert({ id, ...set, price_ils: 0, image_url: url, active: set.active !== false, sort: 500, seats: set.kind === "table" ? 8 : null }).select(COLS);
      return r.error || !r.data?.length ? json({ error: "server" }, 500) : json({ ok: true, product: r.data[0] });
    }
    if (b.action === "product_update") {
      const id = text(b.id, 40);
      const set = clean((b.fields && typeof b.fields === "object" ? b.fields : {}) as Record<string, unknown>, false);
      if (typeof set === "string") return json({ error: set }, 400);
      if (b.image) { const url = await savePicture(id.replace(/[^a-z0-9-]/gi, ""), b.image, b.image_mime); if (!url) return json({ error: "image" }, 400); set.image_url = url; }
      if (!id || !Object.keys(set).length) return json({ error: "input" }, 400);
      set.updated_at = new Date().toISOString();
      const r = await db.from("products").update(set).eq("id", id).select(COLS);
      return r.error || !r.data?.length ? json({ error: "not found" }, 404) : json({ ok: true, product: r.data[0] });
    }
    if (b.action === "products_template" || b.action === "products_import") {
      const all = await db.from("products").select("id,name,image_url").order("sort");
      if (all.error) return json({ error: "server" }, 500);
      const products = (all.data || []) as Product[];
      if (b.action === "products_template") return json({ ok: true, csv: templateCsv(products) });
      const plan = planImport(typeof b.csv === "string" ? b.csv : "", products, STORE_HOST);
      if ("error" in plan) return json({ error: plan.error }, 400);
      const report = { changes: plan.changes, problems: plan.problems, unchanged: plan.unchanged, rows: plan.rows };
      // the dry run, or a file with a problem: nothing is written
      if (b.dry_run !== false || plan.problems.length) return json({ ok: true, dry_run: true, ...report });
      const at = new Date().toISOString(), done: string[] = [], failed: string[] = [];
      for (const [id, set] of Object.entries(plan.updates)) {
        const r = await db.from("products").update({ ...set, updated_at: at }).eq("id", id).select("id");
        (r.error || !r.data?.length ? failed : done).push(id);
      }
      if (failed.length) console.error("products_import failed for", failed.join(","));
      return json({ ok: !failed.length, dry_run: false, ...report, updated: done.length, failed });
    }
    if (b.action === "product_delete") {
      // only products that were added here can be deleted for good; the built-in ones are switched off instead
      const id = text(b.id, 40);
      if (!/^c-[0-9a-f]{8}$/.test(id)) return json({ error: "builtin" }, 400);
      const r = await db.from("products").delete().eq("id", id).select("id");
      return r.error || !r.data?.length ? json({ error: "not found" }, 404) : json({ ok: true });
    }
    return json({ error: "action" }, 400);
  } catch (e) {
    console.error("admin failed", cleanErr(e));
    await fnError(req, db, "admin", e);
    return json({ error: "server" }, 500);
  }
}));
