// The spec's list as the server checks it. The phone sends the quantity engine's INPUT (the event, the guest count, the
// table and chair, what the customer took out or asked for), and the server runs the same engine (engine/, copied here by
// tools/sync-engine.sh). Every name, quantity, reason and "added automatically" mark the rep reads comes from that run,
// never from text the browser wrote, so a customer cannot forge a line that looks like the system's ("price agreed: 0").
// An older phone that sends only its list gets the catalog names for its ids and nothing else, marked as not checked.

export type Engine = { compute: (input: Record<string, unknown>) => { lines: Record<string, unknown>[]; removed?: Record<string, unknown>[]; assumptions?: string[]; season?: string; season_from?: string; seated?: number; chairs?: number } ; catalog: Record<string, { name: string; unit?: string; group?: string }>;
  // the pieces from Caesar's site (engine/site-catalog.json, the copy in engine/site.json), which the engine does not count:
  // a piece the customer picks from that list is kept as the customer's own line, named from here (23.12)
  site?: Record<string, { n: string; g?: string; s?: string; p?: number; m?: number; a?: string[] }> };
export type CheckedLine = {
  id: string; name: string; q: number; unit: string | null; group: string | null; optional: boolean; rule: string | null;
  color: string | null; reason: string | null; origin: "auto" | "picked"; checked: boolean;
  size?: string; // (23.12) a site piece's size from the site list, as it is written there ("200/80 ס״מ, גובה 75")
};
export type Checked = { lines: CheckedLine[]; removed: { id: string; name: string; reason: string }[]; assumptions: string[]; checked: boolean;
  season?: string }; // the season the engine took from the event date (13.12), which the rep and the CRM read in place of the chat's word

export const GROUPS = ["tables", "seating", "lounge", "bar", "buffet", "comfort", "decor", "service", "textile", "tableware", "kitchen", "custom"]; // contract.md: decor, kitchen and custom are the site catalog's (22.12)
export const COLORS = ["white", "sand", "sage", "blue", "pink", "black"];
// The products the event screen names its own way: the spec shows the screen's name (spec/spec.js SAME_AS_SCREEN).
export const SCREEN_NAMES: Record<string, string> = { tablecloth: "מפה לשולחן", "tablecloth-linen": "מפה לשולחן" };
// The event kinds and holidays the chat can name (chat/words.js KINDS and HOLIDAYS; tests/lines.test.mts keeps them the same).
export const KIND_NAMES = ["ברית / בריתה", "חינה", "מסיבת גיוס", "יום הולדת", "אירוח משפחתי", "בר / בת מצווה", "מימונה", "מסיבת רווקות", "הרמת כוסית", "חתונה קטנה", "אירוע חברה", "חג"];
export const HOLIDAY_NAMES = ["ראש השנה", "סוכות", "חנוכה", "פורים", "פסח", "שבועות", "יום העצמאות"];

const ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
const MAX_QTY = 5000;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "");
// a catalog entry by its own key only: an id like "constructor" is not a product (code review 23.12)
export const own = <T>(o: Record<string, T> | undefined | null, k: string): T | undefined => (o && Object.hasOwn(o, k) ? o[k] : undefined);
const ids = (v: unknown, n = 40) => (Array.isArray(v) ? v.slice(0, n).map((x) => str(x, 40)).filter((x) => ID.test(x)) : []);
// a piece from Caesar's site (site-N), or one the staff add in the back office (c-xxxxxxxx): engine/catalog-source.js isId, the same
// test the app uses. An id that isn't in the site list the server reads is skipped below, as before.
const SITE_ID = /^(?:site-\d{1,6}|c-[0-9a-f]{8})$/;
const MAX_SITE = 60;
// the site pieces the customer picked: [{id: "site-1512", q: 2}], each once, ids only (the server names them from its own copy)
const siteLines = (v: unknown) => {
  const out: { id: string; q: number }[] = [];
  for (const x of (Array.isArray(v) ? v : []).slice(0, MAX_SITE) as Record<string, unknown>[]) {
    const id = str(x?.id, 20), q = Math.round(Number(x?.q));
    if (SITE_ID.test(id) && q > 0 && q <= MAX_QTY && !out.some((o) => o.id === id)) out.push({ id, q });
  }
  return out;
};
const group = (g: unknown) => { const g0 = str(g, 12), g1 = g0 === "table" ? "tables" : g0 === "chair" ? "seating" : g0; return GROUPS.includes(g1) ? g1 : null; };

// The kind as the rep reads it: only a name the chat itself writes ("חג (חנוכה)" included); anything else is dropped.
export function kindName(v: unknown) {
  const t = str(v, 40), m = /^(.+?) \((.+)\)$/.exec(t);
  if (m) return KIND_NAMES.includes(m[1]) && HOLIDAY_NAMES.includes(m[2]) ? t : "";
  return KIND_NAMES.includes(t) ? t : "";
}
export const holidayName = (v: unknown) => { const t = str(v, 40); return HOLIDAY_NAMES.includes(t) ? t : ""; };
// (26.12) the customer's own words for an event with no known kind ("אזכרה לאבא"): one short plain line, for the rep only,
// always shown in quotes as the customer's (deliver.ts kindOrSaid), never as a name the system gives
// cut at a word, not inside one, with "…" (night 29.12: the desk showed "…על הגג, קו"); still at most 60 characters
export const saidText = (v: unknown) => {
  const t = str(typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>"`]/g, " ") : "", 120).replace(/\s+/g, " ").trim();
  if (t.length <= 60) return t;
  const c = t.slice(0, 59), sp = c.lastIndexOf(" ");
  return (sp >= 30 ? c.slice(0, sp) : c).replace(/[\ud800-\udbff]$/, "").replace(/[\s,.;:\-–]+$/, "") + "…";
};

// The engine input, cut down to what the engine reads. Strings are bounded; nothing here is ever shown to the rep:
// the engine writes its reasons from rules.json and catalog.json, with numbers only.
// date: the order's own event date (YYYY-MM-DD); the engine takes the season from it (rules.season_by_month).

export function cleanInput(v: unknown, guests: number, date = ""): Record<string, unknown> | null {
  if (!v || typeof v !== "object") return null;
  const i = v as Record<string, unknown>, ev0 = (i.event && typeof i.event === "object" ? i.event : {}) as Record<string, unknown>;
  const event: Record<string, string> = {};
  for (const k of ["kind", "holiday", "season", "time", "setting", "food", "seating", "layout", "style"]) { const s = str(ev0[k], 40); if (s) event[k] = s; }
  // the customer's own words for the event type: the engine only tests them against rules.json's kids' event words
  const kt = str(ev0.kind_text, 120); if (kt) event.kind_text = kt;
  // (release 12, short chat) what the chat filled in without asking: only "setting" and "seating", once each. The engine then offers
  // what hangs on a guessed place (heaters, umbrellas) instead of adding it (engine.js guessed, contract.md)
  const guessed = Array.isArray(ev0.guessed) ? [...new Set(ev0.guessed.filter((k) => k === "setting" || k === "seating"))] as string[] : [];
  const table = str(i.table, 40), chair = str(i.chair, 40);
  return {
    guests, event: guessed.length ? { ...event, guessed } : event, date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "", month: Number.isInteger(i.month) && (i.month as number) >= 1 && (i.month as number) <= 12 ? i.month as number : 0, table: ID.test(table) ? table : "", chair: ID.test(chair) ? chair : "",
    cloth: i.cloth === true ? true : i.cloth === "style" ? "style" : false,
    tableware: i.tableware === "yes" || i.tableware === "no" ? i.tableware : "ask",
    off: ids(i.off), want: ids(i.want), mine: ids(i.mine), asked: ids(i.asked), asked_qty: barCounts(i.asked_qty), hand_qty: handCounts(i.hand_qty), ...(Number.isInteger(i.lounge) && (i.lounge as number) >= 0 && (i.lounge as number) <= 20 ? { lounge: i.lounge as number } : {}), site: siteLines(i.site),
    // the number the customer typed over the counter's top (index.html S.big, the chat's "כמה אורחים יגיעו בערך?"): the engine names the
    // large pieces the rep sizes with them (large_note). A whole number above the guests and up to 5000, the same as AppNotes.big.
    ...(Number.isInteger(i.big) && (i.big as number) > guests && (i.big as number) <= 5000 ? { big: i.big } : {}),
  };
}

// a number of bars the customer named (engine asked_qty): only drinks-bar ids (never a stool or a high bar table) with a whole
// number 1 to 100, at most 4 keys; everything else is dropped, so the server's own run gives the same count the page showed
const DRINKS_BAR = /^bar(-(?!stool)|$)/;
// a count the customer set with − and + on a card (engine hand_qty, release 10): catalog-shaped ids only, whole numbers 0 to 5000,
// at most 80 keys; the engine drops an id it doesn't know, so the saved order counts what the phone showed and nothing else
function handCounts(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [k, n] of Object.entries(v as Record<string, unknown>).slice(0, 80)) {
    if (ID.test(k) && Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 5000) out[k] = n as number;
  }
  return out;
}
function barCounts(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [k, n] of Object.entries(v as Record<string, unknown>).slice(0, 4)) {
    if (ID.test(k) && DRINKS_BAR.test(k) && Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 100) out[k] = n as number;
  }
  return out;
}

// asked: the lines the phone sent (used for colours only, and for the old-phone path).
export function checkLines(E: Engine | null, input: Record<string, unknown> | null, asked: unknown[]): Checked | { error: string } {
  const colorOf = new Map<string, string>();
  for (const l of asked as Record<string, unknown>[]) { const id = str(l?.id, 40), c = str(l?.color, 12); if (ID.test(id) && COLORS.includes(c)) colorOf.set(id, c); }
  const nameOf = (id: string, fallback: string) => own(SCREEN_NAMES, id) || own(E?.catalog, id)?.name || fallback;
  if (E && input) {
    let out;
    // (28.12, spec) a drinks bar picked from Caesar's site list is the model of the ratio's bars, not a second bar: the engine takes
    // its app id as bar_pick, and the site piece is then skipped below as that same line (the screen does the same, index.html engineIn)
    const barPick = ((input.site as { id: string }[] | undefined) || []).flatMap((p) => { const a = own(E.site, p?.id)?.a; return Array.isArray(a) ? a : []; })
      .find((a) => typeof a === "string" && /^bar(-(?!stool)|$)/.test(a) && own(E.catalog, a));
    try { out = E.compute(barPick ? { ...input, bar_pick: barPick } : input); } catch { return { error: "lines" }; }
    const lines: CheckedLine[] = [];
    for (const l of out.lines || []) {
      const id = String(l.id), q = Math.round(Number(l.qty ?? l.q));
      if (!(q > 0 && q <= MAX_QTY) && id !== "crew") continue;
      lines.push({
        id, name: nameOf(id, String(l.name || id)), q, unit: str(l.unit, 20) || null, group: group(l.group), optional: l.optional === true,
        rule: str(l.rule, 60) || null, color: colorOf.get(id) || null, reason: str(l.reason, 160) || null, origin: l.origin === "picked" ? "picked" : "auto", checked: true,
      });
    }
    // the pieces from Caesar's site the customer picked: their own lines, named from the server's copy of the site list.
    // A site table or chair that takes the place of the app's own ("another model": the app's one is in removed) gets the
    // engine's count, not the phone's: tables = seated guests / how many sit at it, chairs = the engine's chairs (23.12).
    // a swap: the table (chair) the customer had is the one the engine lists as removed (or, with none named, any table/chair)
    const offGroups = new Set((out.removed || []).map((r) => {
      const id = String(r.id), g = String(own(E.catalog, id)?.group || ""), had = g === "tables" ? input.table : g === "seating" ? input.chair : "";
      return (g === "tables" || g === "seating") && (!had || id === had) ? g : "";
    }).filter(Boolean));
    // the model: the first site table that says how many sit at it, and the first site chair (the screen sends the model first);
    // an added table with no count (a DJ stand, a set with its chairs) is never the model (UX's edge case on #706, 23.12)
    const sent = ((input.site as { id: string; q: number }[] | undefined) || []);
    // m marks a model in the server's own copy (tools/site-catalog.mjs, the same rule as the screen's): a kids' chair or a pouf is not one
    const modelOf = (g: string) => sent.find((p) => { const c = own(E.site, p.id); return c?.g === g && c.m === 1 && (g !== "tables" || Math.round(Number(c.p)) > 0); })?.id;
    const model = { tables: offGroups.has("tables") ? modelOf("tables") : undefined, seating: offGroups.has("seating") ? modelOf("seating") : undefined };
    let tablesOff = false; // the customer removed the model tables (a 0 on the model's card)
    const zeroed: Record<string, string> = {}; // the model the customer removed, by group: what the removed list names (UX #1098, 29.12)
    for (const p of sent) {
      const c = own(E.site, p.id);
      if (!c || lines.some((x) => x.id === p.id)) continue;
      // (26.12) a site piece that is one of the engine's own pieces (a: its app ids) and is already on the engine's list is
      // that line, not a second one: the engine's count stands. A model is not skipped: it takes the app piece's place.
      if (p.id !== model.tables && p.id !== model.seating && Array.isArray(c.a) && c.a.some((a) => typeof a === "string" && lines.some((x) => x.id === a))) continue;
      const size = str(c.s, 80), seated = Math.round(Number(out.seated)), per = Math.round(Number(c.p));
      // (24.12) the reason is the one the phone showed (ui/catalog.js modelLines): the rep and both mails read the same
      // words as the customer's screen. A piece picked from the site is "הלקוח ביקש" (the customer copy says "בחרתם").
      let q = p.q, reason = "הלקוח ביקש";
      // (29.12, release 14) a model keeps the count the customer set on its card (or on the app piece before the model), as the
      // screen does (ui/catalog.js modelLines): the page sends it as hand_qty under the model's id, like any count of theirs.
      // The site line's q is still never taken for a model (lines.test: the phone's number does not stand). Ours stands beside
      // theirs for the rep (deliver.ts HAND_RE).
      const hq = (input.hand_qty as Record<string, number> | undefined) || {}, h = own(hq, p.id);
      const mine = (calc: number) => Number.isInteger(h) && (h as number) > 0 && h !== calc ? h as number : null;
      // a 0 of theirs is the model's "להסיר מהאירוע": no chairs, or no tables (and their cloths, below), as on the screen
      if (h === 0 && (p.id === model.tables || p.id === model.seating)) { if (p.id === model.tables) tablesOff = true; zeroed[p.id === model.tables ? "tables" : "seating"] = p.id; continue; }
      if (p.id === model.tables && seated > 0 && per > 0) { const c = Math.ceil(seated / per), n = mine(c); q = n ?? c; reason = n !== null ? `${n} כמו שקבעתם (לפי החישוב שלנו: ${c})` : `${seated} אורחים ליד שולחנות, עד ${per} לשולחן`; }
      else if (p.id === model.seating && Number(out.chairs) > 0) { const c = Math.round(Number(out.chairs)), n = mine(c); q = n ?? c; reason = n !== null ? `${n} כמו שקבעתם (לפי החישוב שלנו: ${c})` : `כיסא לכל אחד מ-${seated} היושבים ליד שולחן, ועוד 5% רזרבה`; }
      lines.push({ id: p.id, name: str(c.n, 120), q, unit: null, group: group(c.g), optional: false, rule: null, color: colorOf.get(p.id) || null, reason, origin: "picked", checked: true, ...(size ? { size } : {}) });
    }
    if (!lines.length) return { error: "lines" };
    // (24.12, sample run) the cloths follow the table the customer has: one per site table when a site model took the
    // app table's place (the CEO's "a cloth for every table"), and none only because the app table needs one
    // (cloth_needed) once that table is gone. A cloth the customer asked for (cloth: true or by the style) stays.
    const tq = model.tables ? lines.find((l) => l.id === model.tables)?.q || 0 : 0;
    if (tablesOff) { const at = lines.findIndex((l) => l.id === "tablecloth" && l.rule === "cloth"); if (at >= 0) lines.splice(at, 1); } // no tables, no cloths for them
    if (tq > 0) {
      // a cloth the customer took out (off) stays out, whatever the cloth answer says (edge check 24.12)
      const clothOff = ((input.off as string[] | undefined) || []).includes("tablecloth");
      const asked = !clothOff && (input.cloth === true || input.cloth === "style");
      const at = lines.findIndex((l) => l.id === "tablecloth" && l.rule === "cloth");
      if (at >= 0 && asked) lines[at].q = tq;
      else if (at >= 0) lines.splice(at, 1);
      else if (asked && !lines.some((l) => l.id === "tablecloth")) {
        lines.push({ id: "tablecloth", name: nameOf("tablecloth", "מפה לשולחן"), q: tq, unit: own(E.catalog, "tablecloth")?.unit || null, group: group(own(E.catalog, "tablecloth")?.group || "textile"), optional: false, rule: "cloth", color: colorOf.get("tablecloth") || null, reason: input.cloth === "style" ? "מפה לכל שולחן, לפי סגנון האירוע" : "מפה לכל שולחן, לבקשת הלקוח", origin: input.cloth === true ? "picked" : "auto", checked: true }); // the customer's own cloths read "מה שבחרתם" (UX walk 26.12)
      }
    }
    // (23.12, UX #704 "another model") a site table or chair the customer picked takes the place of the app's own: the screen
    // sends the app's one in off, so the engine lists it as removed. It was swapped, not removed, so the rep's mail doesn't say so.
    const swapped = new Set<string>((["tables", "seating"] as const).filter((g) => model[g] && lines.some((l) => l.id === model[g])));
    const removed = (out.removed || []).slice(0, 20)
      .filter((r) => {
        // only the piece the site model took the place of: the table or chair the customer had (input.table / input.chair);
        // another seating piece the customer took out on purpose stays on the rep's line (code's nit, 23.12)
        const id = String(r.id), g = String(own(E.catalog, id)?.group || ""), had = g === "tables" ? input.table : g === "seating" ? input.chair : "";
        return !(swapped.has(g) && (!had || id === had));
      })
      .map((r) => {
        // the customer removed the site model, not the app piece it stood in for: the rep and both mails name the model, as the screen does
        const id = String(r.id), g = String(own(E.catalog, id)?.group || ""), had = g === "tables" ? input.table : g === "seating" ? input.chair : "", z = zeroed[g];
        if (z && (!had || id === had)) return { id: z, name: str(own(E.site, z)?.n, 120) || nameOf(id, String(r.name || id)), reason: str(r.reason, 160) };
        return { id, name: nameOf(id, String(r.name || id)), reason: str(r.reason, 160) };
      });
    // the season the engine worked out itself (from the event date, or from the holiday when no date or season was said, #344),
    // so the rep and the CRM read the season the list was built for, not the one the chat answer guessed
    const season = (out.season_from === "date" || out.season_from === "holiday") && ["summer", "winter", "mid"].includes(String(out.season)) ? String(out.season) : undefined;
    // the rules file's standing notes ("pending": open questions for Caesar, the same on every order) stay in our own docs, never on
    // the rep's mail, the desk or the CRM: a rep reads only what is about this order (coordinator, 28.12)
    const standing = new Set(((E as unknown as { rules?: { pending?: unknown[] } }).rules?.pending || []).map((p) => String(p)));
    return { lines, removed, assumptions: (out.assumptions || []).filter((a) => !standing.has(String(a))).slice(0, 10).map((a) => str(a, 200)).filter(Boolean), checked: true, season };
  }
  // An older phone: its ids and quantities stand (the rep sees they were not checked), every word is the catalog's.
  const lines: CheckedLine[] = [];
  for (const l of asked.slice(0, 40) as Record<string, unknown>[]) {
    const id = str(l?.id, 40), q = Math.round(Number(l?.q));
    if (!ID.test(id) || !(q >= 0 && q <= MAX_QTY) || lines.some((x) => x.id === id)) return { error: "lines" };
    const c = own(E?.catalog, id), sc = SITE_ID.test(id) ? own(E?.site, id) : undefined;
    if (E && !c && !sc && id !== "crew") return { error: "lines" }; // only products Caesar has (its site's pieces too)
    if (!q && id !== "crew") continue;
    lines.push({ id, name: sc ? str(sc.n, 120) : nameOf(id, id === "crew" ? "צוות הקמה במקום" : id), q, unit: c?.unit || null, group: group(sc ? sc.g : c?.group ?? l.group), optional: l.optional === true, rule: null, color: colorOf.get(id) || null, reason: null, origin: "picked", checked: false, ...(sc?.s ? { size: str(sc.s, 80) } : {}) });
  }
  if (!lines.length) return { error: "lines" };
  return { lines, removed: [], assumptions: [], checked: false };
}

// What the phone itself noticed (security review follow-up): the guests above the app's 100, and the pieces that may
// not fit the photo of the place. The phone sends ids and a number only; the words are written here from the catalog,
// so nothing the customer typed can pass as the app's own note. Kept apart from the customer's note.
export type AppNotes = { big?: number; nofit?: string[]; tight?: string[]; sample?: boolean; more?: number; photo?: "small" | "people" | "place" | "floor"; room?: { floor: number; need: number } }; // photo: why the customer's photo got no picture; sample: no photo, the notes are about the sample place
export function cleanAppNotes(v: unknown, guests: number, catalog: Engine["catalog"] | undefined): AppNotes {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const ids = (x: unknown) => [...new Set((Array.isArray(x) ? x : []).slice(0, 20).filter((i): i is string => typeof i === "string" && ID.test(i) && !!own(catalog, i)))];
  const big = Math.round(Number(o.big)), out: AppNotes = {};
  if (big > guests && big <= 5000) out.big = big;
  const nofit = ids(o.nofit), tight = ids(o.tight);
  if (nofit.length) out.nofit = nofit;
  if (tight.length) out.tight = tight;
  if (o.sample === true && (out.nofit || out.tight)) out.sample = true;
  // more: the site pieces the customer picked past the 60 a request takes (MAX_SITE); a number only, worded in deliver.ts (23.12)
  const more = Math.round(Number(o.more));
  if (more > 0 && more <= 1000) out.more = more;
  if (o.photo === "small" || o.photo === "people" || o.photo === "place" || o.photo === "floor") out.photo = o.photo; // a known word only, worded in deliver.ts
  // room (coordinator 26.12): the photo check's free floor and the list's rough furniture area, both in m², two numbers only, worded in deliver.ts
  const r = (o.room && typeof o.room === "object" ? o.room : {}) as Record<string, unknown>, fl = Math.round(Number(r.floor)), need = Math.round(Number(r.need));
  if (fl > 0 && fl <= 100000 && need > 0 && need <= 100000) out.room = { floor: fl, need };
  return out;
}

// The test server marks its orders by starting the note with TEST_NOTE, and the caps, the repeat-customer count and a
// resend all read that mark. A customer's own note must never carry it, so it is taken out of what they typed, on both
// servers, before anything else sees the note (code team's finding on the split cap, Dec 11 2026).
export const TEST_NOTE = "[בדיקה]";
export const customerNote = (typed: string) => typed.replace(/\[\s*בדיקה\s*\]/g, " ").replace(/ {2,}/g, " ").replace(/ *\n */g, "\n").trim();
