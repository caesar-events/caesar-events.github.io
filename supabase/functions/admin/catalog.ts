// Caesar's staff run the catalog from the back office (Noam 29.12: "שקיסר יוכלו לנהל את האתר בלעדי להוסיף או להוריד ריהוט").
// The repo's catalog (engine/site-catalog.json, engine/catalog.json) stays the base. On top of it is ONE public file in the
// "products" bucket, catalog/live.json, which the app and the api merge with the base (engine's shared loader). This file holds
// the pure part: what a save may hold, how it changes the file, and how a change is undone. No database change: the private
// change log is events rows (name "catalog_change", written only here, by the service role), and every version is also kept as
// catalog/v/<n>.json, created with upsert off, which is what refuses a save made on an old version (two people at once).
// No price field exists anywhere in it (Noam 22.12). Code's conditions: caesar/day-29-12/catalog-admin-conditions.md.

import "./engine/catalog-source.js"; // engine's one loader (a copy of engine/catalog-source.js; tests keep them equal)
type Loader = { GROUPS: string[]; isId: (id: unknown) => boolean; isImg: (v: unknown) => boolean; isThumb: (v: unknown) => boolean; src: (v: unknown) => string; check: (i: unknown, opt?: { fresh?: boolean }) => string;
  merge: (base: Item[], overlay: unknown, opt?: { protect?: string[] }) => { items: Item[]; v: number; skipped: { id: string; why: string }[] }; unslim: (s: unknown) => Item[] };
export const LOADER = (globalThis as unknown as { CaesarCatalog: Loader }).CaesarCatalog;
export const GROUPS = LOADER.GROUPS;
export const GROUP_HE: Record<string, string> = {
  seating: "ישיבה", tables: "שולחנות", lounge: "לאונג׳", bar: "בר", buffet: "מזנונים", service: "שירות", custom: "מיוחד",
  comfort: "נוחות", decor: "עיצוב", textile: "טקסטיל", tableware: "כלי אוכל", kitchen: "מטבח",
};
export const ADD_ID = /^c-[0-9a-f]{8}$/; // never mint site-N here (it would collide when Caesar's site grows)
export const PHOTOS_PER_DAY = 100;

// the shape is engine's loader's (#1106): add is a list of items with their id; these are the fields the staff may set
export type Item = { id?: string; name?: string; group?: string; site_category?: string; size?: string; img?: string; thumb?: string; per_table?: number; model?: boolean; app_ids?: string[] };
// app: the app's own pieces (engine/catalog.json's 78 ids; engine's contract 29.12): a new name, a new photo, or hidden. The 35 a
// rule counts (protect.json) take a name and a photo only. A site piece linked to an app piece is written here under that app id.
export type AppEdit = { name?: string; img?: string; hide?: true };
export type Overlay = { v: number; at: string; hide: string[]; edit: Record<string, Item>; add: Item[]; app: Record<string, AppEdit> };
export type State = { hidden: boolean; edit: Item | null; add: Item | null; app?: AppEdit | null }; // one id's place in the file
export type Change = { id: string; op: "add" | "edit" | "hide" | "show"; fields?: Record<string, unknown> };
export type LogRow = { id: string; before: State; after: State; by: string; role: string; v: number; kind: "save" | "undo_item" | "undo_save" | "reset" };

export const emptyOverlay = (v = 0, at = new Date(0).toISOString()): Overlay => ({ v, at, hide: [], edit: {}, add: [], app: {} });

// plain text: no tags, no control characters, collapsed spaces, cut to n
const plain = (v: unknown, n: number) => String(v ?? "").replace(/<[^>]*>/g, "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

// the fields of one add or edit, cleaned; a string is the error's code. The loader's check() then decides, so the back office
// never saves an item the app or the server would skip.
export function cleanItem(f: Record<string, unknown>, adding: boolean): Item | string {
  for (const k of Object.keys(f)) if (/price|cost|ils|usd|מחיר/i.test(k)) return "price"; // never a price, whatever it is called
  const out: Item = {};
  if (adding || "name" in f) { const n = plain(f.name, 80); if (n.length < 2) return "name"; out.name = n; }
  if (adding || "group" in f) { const g = String(f.group ?? ""); if (!GROUPS.includes(g)) return "group"; out.group = g; }
  if ("site_category" in f) out.site_category = plain(f.site_category, 60); // the loader's caps: name 120, size 80, site_category 60
  if ("size" in f) out.size = plain(f.size, 80);
  for (const k of ["img", "thumb"] as const) if (k in f && f[k] !== "" && f[k] != null) out[k] = String(f[k]);
  if ("per_table" in f && f.per_table !== "" && f.per_table != null) { const p = Number(f.per_table); if (!Number.isInteger(p) || p < 2 || p > 20) return "seats"; out.per_table = p; }
  if (adding && "app_ids" in f && Array.isArray(f.app_ids) && f.app_ids.length) { out.app_ids = f.app_ids.slice(0, 3).map(String); out.model = true; } // a model of an app piece
  return out;
}
const why = (i: Item, fresh: boolean) => { const w = LOADER.check(i, { fresh }); return w === "picture" ? "image" : w; };

export function stateOf(o: Overlay, id: string): State {
  const a = o.add.find((x) => x.id === id), p = (o.app || {})[id];
  return { hidden: o.hide.includes(id), edit: o.edit[id] ? { ...o.edit[id] } : null, add: a ? { ...a } : null, ...(p ? { app: { ...p } } : {}) };
}
function setState(o: Overlay, id: string, s: State) {
  o.hide = o.hide.filter((x) => x !== id); if (s.hidden) o.hide.push(id);
  if (s.edit && Object.keys(s.edit).length) o.edit[id] = s.edit; else delete o.edit[id];
  const n = o.add.findIndex((x) => x.id === id);
  if (s.add) { if (n >= 0) o.add[n] = s.add; else o.add.push(s.add); } else if (n >= 0) o.add.splice(n, 1);
  o.app = o.app || {}; if (s.app && Object.keys(s.app).length) o.app[id] = s.app; else delete o.app[id];
}
const copy = (o: Overlay): Overlay => JSON.parse(JSON.stringify(o));

// base: the repo's piece for an id (site.json through the loader), or null; guard: why it may not be hidden (engine's protect
// list), or null; newId makes a c-xxxxxxxx id, never one already used (the log's and the file's)
// app(id): true for one of the app's own pieces; guard(id) for an app id: why a rule needs it, so it can't be hidden
export type Ctx = { base: (id: string) => Item | null; guard: (id: string) => string | null; newId: () => string; used: Set<string>; app?: (id: string) => boolean };

// the app piece a change is written to: the id itself when it is the app's, or the one a linked site piece stands for
export function appTarget(id: string, ctx: Ctx): string | null {
  if (ctx.app && ctx.app(id)) return id;
  const l = ctx.base(id)?.app_ids; return ctx.app && Array.isArray(l) && l.length && ctx.app(String(l[0])) ? String(l[0]) : null;
}
// one change to an app piece: a name (2 to 80, like the rest) and a photo only; group, size and seats stay the app's own
function appChange(next: Overlay, id: string, c: Change, ctx: Ctx): string | null {
  const cur: AppEdit = { ...((next.app || {})[id] || {}) };
  if (c.op === "edit") {
    const f = (c.fields ?? {}) as Record<string, unknown>;
    for (const k of Object.keys(f)) { if (/price|cost|ils|usd|מחיר/i.test(k)) return "price"; if (!["name", "img", "thumb"].includes(k)) return "app_field"; }
    if ("name" in f) { const n = plain(f.name, 80); if (n.length < 2) return "name"; cur.name = n; }
    if (f.img != null && f.img !== "") { if (!LOADER.isImg(f.img) || !/^catalog\/img\//.test(String(f.img))) return "image"; cur.img = String(f.img); }
  } else if (c.op === "hide") { if (ctx.guard(id)) return "guard"; cur.hide = true; }
  else if (c.op === "show") delete cur.hide;
  else return "op";
  next.app = next.app || {}; if (Object.keys(cur).length) next.app[id] = cur; else delete next.app[id];
  return null;
}

export function applyChanges(cur: Overlay, changes: Change[], ctx: Ctx, by: string, role: string, now: string):
  { next: Overlay; log: LogRow[]; added: string[] } | { error: string; id?: string } {
  if (!Array.isArray(changes) || !changes.length || changes.length > 50) return { error: "changes" };
  const next = copy(cur), log: LogRow[] = [], added: string[] = [], v = cur.v + 1;
  for (const c of changes) {
    const op = c && c.op;
    if (op === "add") {
      const f = cleanItem((c.fields ?? {}) as Record<string, unknown>, true); if (typeof f === "string") return { error: f };
      let id = ""; for (let i = 0; i < 5 && (!id || ctx.used.has(id) || next.add.some((x) => x.id === id)); i++) id = ctx.newId();
      if (!ADD_ID.test(id) || ctx.used.has(id) || next.add.some((x) => x.id === id)) return { error: "id" };
      const item: Item = { id, ...f }, w = why(item, true); if (w) return { error: w };
      const before = stateOf(next, id); next.add.push(item); added.push(id); ctx.used.add(id);
      log.push({ id, before, after: stateOf(next, id), by, role, v, kind: "save" }); continue;
    }
    const at = String(c?.id ?? ""), tgt = next.add.some((x) => x.id === at) ? null : appTarget(at, ctx);
    if (tgt) {
      const before = stateOf(next, tgt), e = appChange(next, tgt, c, ctx); if (e) return { error: e, id: at };
      log.push({ id: tgt, before, after: stateOf(next, tgt), by, role, v, kind: "save" }); continue;
    }
    const id = at, mine = next.add.find((x) => x.id === id), base = mine ? null : ctx.base(id);
    if (!LOADER.isId(id) || (!mine && !base)) return { error: ctx.guard(id) ? "guard" : "id", id }; // an app piece is engine's, not the overlay's
    const before = stateOf(next, id);
    if ((op === "edit" || op === "hide") && !mine && ctx.guard(id)) return { error: "guard", id }; // a locked piece is the app's
    if (op === "edit") {
      const f = cleanItem((c.fields ?? {}) as Record<string, unknown>, false); if (typeof f === "string") return { error: f, id };
      if (!Object.keys(f).length) continue;
      if (mine) { const a = { ...mine, ...f }, w = why(a, true); if (w) return { error: w, id }; setState(next, id, { ...before, add: a }); }
      else { const e = { ...(next.edit[id] ?? {}), ...f }, w = why({ ...base!, ...e, id }, false); if (w) return { error: w, id }; next.edit[id] = e; }
    } else if (op === "hide") {
      if (ctx.guard(id)) return { error: "guard", id };
      if (!next.hide.includes(id)) next.hide.push(id);
    } else if (op === "show") next.hide = next.hide.filter((x) => x !== id);
    else return { error: "op", id };
    log.push({ id, before, after: stateOf(next, id), by, role, v, kind: "save" });
  }
  if (!log.length) return { error: "nothing" };
  next.v = v; next.at = now;
  return { next, log, added };
}

// "לבטל" for one item: its state before its own last change. rows are its log rows, newest first.
export function undoItem(cur: Overlay, id: string, rows: LogRow[], ctx: Ctx, by: string, role: string, now: string) {
  const last = rows.find((r) => r.id === id); if (!last) return { error: "nothing" } as const;
  return restore(cur, [[id, last.before]], ctx, by, role, now, "undo_item");
}
// "לבטל את השמירה האחרונה": every item the newest save changed goes back to its state before that save
export function undoSave(cur: Overlay, rows: LogRow[], ctx: Ctx, by: string, role: string, now: string) {
  const top = rows.filter((r) => r.v === cur.v); if (!top.length) return { error: "nothing" } as const;
  const first = new Map<string, State>(); for (const r of [...top].reverse()) if (!first.has(r.id)) first.set(r.id, r.before); // the oldest before in that save
  return restore(cur, [...first], ctx, by, role, now, "undo_save");
}
// back to the repo catalog in one step (for us): an empty file, one version up, logged item by item
export function resetAll(cur: Overlay, by: string, role: string, now: string) {
  const ids = new Set([...cur.hide, ...Object.keys(cur.edit), ...cur.add.map((x) => String(x.id)), ...Object.keys(cur.app || {})]), v = cur.v + 1, next = emptyOverlay(v, now);
  return { next, log: [...ids].map((id) => ({ id, before: stateOf(cur, id), after: stateOf(next, id), by, role, v, kind: "reset" as const })) };
}
function restore(cur: Overlay, to: [string, State][], ctx: Ctx, by: string, role: string, now: string, kind: LogRow["kind"]) {
  const next = copy(cur), v = cur.v + 1, log: LogRow[] = [];
  for (const [id, s] of to) {
    if ((s.hidden || s.app?.hide) && ctx.guard(id)) return { error: "guard", id } as const; // the rule changed since: don't hide a piece now in the calculation
    const before = stateOf(next, id); setState(next, id, s); log.push({ id, before, after: stateOf(next, id), by, role, v, kind });
  }
  next.v = v; next.at = now;
  return { next, log };
}

// the file read from storage, checked. A missing file is the empty overlay at version 0. A broken one is null, NOT an empty file
// (a save on top of it would wipe the staff's work): the page says so, and only the manager's "back to the repo" replaces it.
export function parseOverlay(text: string | null): Overlay | null {
  if (text === null) return emptyOverlay();
  try {
    const o = JSON.parse(text);
    if (!o || !Number.isInteger(o.v) || o.v < 0 || !Array.isArray(o.hide) || !o.edit || typeof o.edit !== "object" || Array.isArray(o.edit) || !Array.isArray(o.add)) return null;
    if (o.app != null && (typeof o.app !== "object" || Array.isArray(o.app))) return null;
    return { v: o.v, at: String(o.at || ""), hide: o.hide.filter((x: unknown) => typeof x === "string"), edit: o.edit, add: o.add.filter((x: unknown) => x && typeof x === "object"), app: o.app || {} };
  } catch { return null; }
}

// the photo: JPEG, PNG or WebP by its first bytes, at most 5 MB; a JPEG loses its APP1 (EXIF, GPS) and APP13 blocks here even
// though the phone already re-encoded it, because a desktop browser may send the file as it is
export function photoType(b: Uint8Array): "jpg" | "png" | "webp" | null {
  if (b.length < 12 || b.length > 5 * 1024 * 1024) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "webp";
  return null;
}
export function stripJpeg(b: Uint8Array): Uint8Array {
  const out: number[] = [0xff, 0xd8]; let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const m = b[i + 1];
    if (m === 0xda) { for (let k = i; k < b.length; k++) out.push(b[k]); return Uint8Array.from(out); } // start of scan: the rest is the picture
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2 || i + 2 + len > b.length) return Uint8Array.from([]); // broken: refuse
    if (m !== 0xe1 && m !== 0xed && m !== 0xfe) for (let k = i; k < i + 2 + len; k++) out.push(b[k]); // drop EXIF/XMP, IPTC, comments
    i += 2 + len;
  }
  return Uint8Array.from([]);
}
