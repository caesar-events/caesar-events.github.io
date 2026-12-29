// The site's pieces as the server reads them: the repo's base (engine/site.json, the slim copy) plus the back office's changes, the
// overlay file in storage (products/catalog/live.json; the test copy api-next reads catalog/next.json, so tries there never touch
// live). One shared loader merges it (engine/catalog-source.js), the same one the page uses, so the screen, the rep's mail, the
// customer's mail and the file read the same list (code's condition 7). Read once, cached for a minute, with a 1.5 s timeout: a
// missing, slow or broken file gives the base alone, so the site never shows an empty list (code's condition 6).
import "./engine/catalog-source.js";

type Item = Record<string, unknown>;
type Overlay = { v: number; hide: string[]; edit: Record<string, Item>; add: Item[]; app?: Record<string, Item> };
type Merged = { items: Item[]; v: number; skipped: { id: string; why: string }[]; overlay: Overlay | null; app?: Record<string, Item>; appHide?: string[] };
type Loader = {
  merge: (base: Item[], overlay: unknown, opt?: { protect?: string[]; app?: Record<string, Item>; appGuard?: Record<string, string> }) => Merged;
  guard: (rules: unknown, catalog: unknown) => Record<string, string>;
  slim: (items: Item[]) => Record<string, unknown>;
  unslim: (s: unknown) => Item[];
};
export const CATALOG_SRC = (globalThis as unknown as { CaesarCatalog: Loader }).CaesarCatalog;

// app / appHide (release 17): the engine's own pieces with the staff's names and photos, and the ones they took down; none = as in the repo
export type LiveCatalog = { v: number; site: Record<string, unknown>; overlay: Overlay | null; at: number; app?: Record<string, Item>; appHide?: string[] };

// read: the storage read, resolving to the file's text or null. now: the clock (tests pass their own).
export function liveCatalog(base: unknown, read: () => Promise<string | null>, opt: { ttl?: number; ms?: number; now?: () => number; app?: Record<string, Item>; appGuard?: Record<string, string> } = {}) {
  const ttl = opt.ttl ?? 60_000, ms = opt.ms ?? 1500, now = opt.now ?? (() => Date.now());
  const baseItems = CATALOG_SRC.unslim(base);
  const plain: LiveCatalog = { v: 0, site: base as Record<string, unknown>, overlay: null, at: 0 };
  let cur: LiveCatalog = plain, pending: Promise<LiveCatalog> | null = null;
  const fetchOnce = async (): Promise<LiveCatalog> => {
    let text: string | null = null, trouble = false;
    try {
      const SLOW = "\u0000slow";
      const t = await Promise.race([read(), new Promise<string>((ok) => setTimeout(() => ok(SLOW), ms))]);
      if (t === SLOW) { trouble = true; console.warn("catalog overlay: no answer in", ms, "ms, keeping the last good list (the repo list if none)"); }
      text = t === SLOW ? null : t;
    } catch (e) { trouble = true; console.warn("catalog overlay: read failed, keeping the last good list (the repo list if none)", String(e).slice(0, 200)); text = null; }
    let o: unknown = null;
    if (typeof text === "string" && text.length && text.length < 2_000_000) { try { o = JSON.parse(text); } catch { o = null; } }
    // a file that isn't there is the normal case before the first save; anything else that falls back says so in the log (code 29.12)
    if (text !== null && (!o || typeof o !== "object" || Array.isArray(o))) { trouble = true; console.warn("catalog overlay: unreadable or too big, keeping the last good list (the repo list if none)"); }
    // a read that went wrong (slow, failed, broken or half-written) keeps the last list that was read well, so a piece the staff took
    // down doesn't come back for a minute; with none yet, the repo's list. No file at all is the repo's list (the staff went back to it).
    if (!o || typeof o !== "object" || Array.isArray(o)) return trouble && cur.v > 0 ? { ...cur, at: now() } : { ...plain, at: now() };
    const m = CATALOG_SRC.merge(baseItems, o, { app: opt.app, appGuard: opt.appGuard });
    if (m.skipped.length) console.warn("catalog overlay: skipped", m.skipped.length, JSON.stringify(m.skipped.slice(0, 5)));
    return { v: m.v, site: CATALOG_SRC.slim(m.items), overlay: m.overlay, at: now(), ...(m.app ? { app: m.app, appHide: m.appHide || [] } : {}) };
  };
  return {
    // the list for this request: the cached one while it's fresh, else one read (shared by requests that arrive together)
    async get(): Promise<LiveCatalog> {
      if (cur.at && now() - cur.at < ttl) return cur;
      if (!pending) pending = fetchOnce().then((c) => { cur = c; return c; }).finally(() => { pending = null; });
      return await pending;
    },
    // after a back-office save (spec's catalog_save), the next request reads the file again
    drop() { cur = { ...cur, at: 0 }; },
  };
}

// The staff file's read: null only when there is no file (the normal case before the first save, or after "back to the repo");
// any other storage error throws, so catalog-live treats it as trouble and keeps the last good list (code 29.12: a storage outage
// must not bring the taken-down pieces back).
export type Download = { data: { text(): Promise<string> } | null; error: unknown };
export async function catalogRead(download: (path: string) => Promise<Download>, path: string): Promise<string | null> {
  const r = await download(path);
  if (r.error) {
    const e = r.error as { message?: string; statusCode?: string | number; status?: number }, em = String(e.message || r.error);
    if (/not.?found|404/i.test(em) || String(e.statusCode ?? e.status ?? "") === "404") return null;
    throw new Error("storage: " + em.slice(0, 200));
  }
  return r.data ? await r.data.text() : null;
}
