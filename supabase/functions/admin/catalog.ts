// Caesar's staff run the catalog from the back office (Noam 29.12: "שקיסר יוכלו לנהל את האתר בלעדי להוסיף או להוריד ריהוט").
// The repo's catalog (engine/site-catalog.json, engine/catalog.json) stays the base. On top of it is ONE public file in the
// "products" bucket, catalog/live.json, which the app and the api merge with the base (engine's shared loader). This file holds
// the pure part: what a save may hold, how it changes the file, and how a change is undone. No database change: the private
// change log is events rows (name "catalog_change", written only here, by the service role), and every version is also kept as
// catalog/v/<n>.json, created with upsert off, which is what refuses a save made on an old version (two people at once).
// No price field exists anywhere in it (Noam 22.12). Code's conditions: caesar/day-29-12/catalog-admin-conditions.md.

export const GROUPS = ["seating", "tables", "lounge", "bar", "buffet", "service", "custom", "comfort", "decor", "textile", "tableware", "kitchen"] as const;
export const GROUP_HE: Record<string, string> = {
  seating: "ישיבה", tables: "שולחנות", lounge: "לאונג׳", bar: "בר", buffet: "מזנונים", service: "שירות", custom: "מיוחד",
  comfort: "נוחות", decor: "עיצוב", textile: "טקסטיל", tableware: "כלי אוכל", kitchen: "מטבח",
};
export const ID_RE = /^(site-\d{1,6}|c-[0-9a-f]{8})$/; // the same test as engine's loader; never mint site-N here
export const APP_ID_RE = /^[a-z][a-z0-9-]{1,39}$/; // an app piece from engine/catalog.json, e.g. tb-oak
// a picture only from our own copy in the repo or our own catalog folder in storage (server-made uuid names)
export const IMG_RE = /^(assets\/products\/site\/(t\/)?[\w-]+\.(jpe?g|png|webp)|catalog\/img\/[0-9a-f-]{36}(-t)?\.(jpg|png|webp))$/;
export const PHOTOS_PER_DAY = 100;

export type Item = { name: string; group: string; sc?: string; size?: string; img?: string; thumb?: string; per_table?: number; model_of?: string };
export type Overlay = { v: number; at: string; hide: string[]; edit: Record<string, Partial<Item>>; add: Record<string, Item> };
export type State = { hidden: boolean; edit: Partial<Item> | null; add: Item | null }; // one id's place in the file
export type Change = { id: string; op: "add" | "edit" | "hide" | "show"; fields?: Record<string, unknown> };
export type LogRow = { id: string; before: State; after: State; by: string; role: string; v: number; kind: "save" | "undo_item" | "undo_save" | "reset" };

export const emptyOverlay = (v = 0, at = new Date(0).toISOString()): Overlay => ({ v, at, hide: [], edit: {}, add: {} });

// plain text: no tags, no control characters, collapsed spaces, cut to n
const plain = (v: unknown, n: number) => String(v ?? "").replace(/<[^>]*>/g, "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

// the fields of one add or edit, checked; a string is the error's code
export function cleanItem(f: Record<string, unknown>, adding: boolean): Partial<Item> | string {
  const out: Partial<Item> = {};
  if (adding || "name" in f) { const n = plain(f.name, 80); if (n.length < 2) return "name"; out.name = n; }
  if (adding || "group" in f) { const g = String(f.group ?? ""); if (!(GROUPS as readonly string[]).includes(g)) return "group"; out.group = g; }
  if ("sc" in f) out.sc = plain(f.sc, 80);
  if ("size" in f) out.size = plain(f.size, 80);
  for (const k of ["img", "thumb"] as const) if (k in f && f[k] !== "" && f[k] != null) { const s = String(f[k]); if (!IMG_RE.test(s)) return "image"; out[k] = s; }
  if (adding && !out.img) return "image"; // a new item comes with its picture
  if ("model_of" in f && f.model_of !== "" && f.model_of != null) { const m = String(f.model_of); if (!APP_ID_RE.test(m)) return "model"; out.model_of = m; }
  if ("per_table" in f && f.per_table !== "" && f.per_table != null) { const p = Number(f.per_table); if (!Number.isInteger(p) || p < 2 || p > 20) return "seats"; out.per_table = p; }
  if ((adding || out.model_of) && (out.group ?? f.group) === "tables" && out.model_of && !out.per_table) return "seats"; // a table model needs its diners
  for (const k of Object.keys(f)) if (/price|cost|ils|usd/i.test(k)) return "price"; // never a price, whatever it is called
  return out;
}

export function stateOf(o: Overlay, id: string): State {
  return { hidden: o.hide.includes(id), edit: o.edit[id] ? { ...o.edit[id] } : null, add: o.add[id] ? { ...o.add[id] } : null };
}
function setState(o: Overlay, id: string, s: State) {
  o.hide = o.hide.filter((x) => x !== id); if (s.hidden) o.hide.push(id);
  if (s.edit && Object.keys(s.edit).length) o.edit[id] = s.edit; else delete o.edit[id];
  if (s.add) o.add[id] = s.add; else delete o.add[id];
}
const copy = (o: Overlay): Overlay => JSON.parse(JSON.stringify(o));

// known: is this id in the repo's catalog (site piece or app piece)? guard: why it may not be hidden (engine's: a rule names it,
// a style's default, a model's twin), or null. newId makes a c-xxxxxxxx id for an added item, never one already used.
export type Ctx = { known: (id: string) => boolean; guard: (id: string, o: Overlay) => string | null; newId: () => string; used: Set<string> };

export function applyChanges(cur: Overlay, changes: Change[], ctx: Ctx, by: string, role: string, now: string):
  { next: Overlay; log: LogRow[]; added: string[] } | { error: string; id?: string } {
  if (!Array.isArray(changes) || !changes.length || changes.length > 50) return { error: "changes" };
  const next = copy(cur), log: LogRow[] = [], added: string[] = [], v = cur.v + 1;
  for (const c of changes) {
    const op = c && c.op;
    if (op === "add") {
      const f = cleanItem((c.fields ?? {}) as Record<string, unknown>, true); if (typeof f === "string") return { error: f };
      let id = ""; for (let i = 0; i < 5 && (!id || ctx.used.has(id) || ctx.known(id) || next.add[id]); i++) id = ctx.newId();
      if (!ID_RE.test(id) || ctx.used.has(id) || next.add[id]) return { error: "id" };
      const before = stateOf(next, id); next.add[id] = f as Item; added.push(id); ctx.used.add(id);
      log.push({ id, before, after: stateOf(next, id), by, role, v, kind: "save" }); continue;
    }
    const id = String(c?.id ?? "");
    if (!(ID_RE.test(id) || APP_ID_RE.test(id)) || !(ctx.known(id) || next.add[id])) return { error: "id", id };
    const before = stateOf(next, id);
    if (op === "edit") {
      const f = cleanItem((c.fields ?? {}) as Record<string, unknown>, false); if (typeof f === "string") return { error: f, id };
      if (!Object.keys(f).length) continue;
      if (next.add[id]) next.add[id] = { ...next.add[id], ...f } as Item; else next.edit[id] = { ...(next.edit[id] ?? {}), ...f };
    } else if (op === "hide") {
      const why = ctx.guard(id, next); if (why) return { error: "guard", id };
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
  const ids = new Set([...cur.hide, ...Object.keys(cur.edit), ...Object.keys(cur.add)]), v = cur.v + 1, next = emptyOverlay(v, now);
  return { next, log: [...ids].map((id) => ({ id, before: stateOf(cur, id), after: stateOf(next, id), by, role, v, kind: "reset" as const })) };
}
function restore(cur: Overlay, to: [string, State][], ctx: Ctx, by: string, role: string, now: string, kind: LogRow["kind"]) {
  const next = copy(cur), v = cur.v + 1, log: LogRow[] = [];
  for (const [id, s] of to) {
    if (s.hidden && ctx.guard(id, next)) return { error: "guard", id } as const; // the rule changed since: don't hide a piece now in the calculation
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
    if (!o || !Number.isInteger(o.v) || o.v < 0 || !Array.isArray(o.hide) || typeof o.edit !== "object" || typeof o.add !== "object") return null;
    return { v: o.v, at: String(o.at || ""), hide: o.hide.filter((x: unknown) => typeof x === "string"), edit: o.edit || {}, add: o.add || {} };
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
