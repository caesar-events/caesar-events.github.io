// One catalog loader for the app (ui/catalog.js), the server (supabase/functions/api: lines.ts and the mails) and the tools
// (tools/site-catalog.mjs). It reads today's base, the 972 pieces from Caesar's site (engine/site-catalog.json, or the api's slim
// copy engine/site.json), and merges the staff's changes over it when there are any: an overlay { v, at, by, hide: [ids],
// edit: { id: {...} }, add: [items] } (spec's back-office plan, caesar/day-29-12/admin-catalog-plan.md, 29.12). Every overlay entry
// is checked, and a bad one is skipped. With no overlay, or one that can't be read in time or is broken, the base stands as is,
// so the app behaves exactly as before. The engine's own 78 pieces (engine/catalog.json) and the rules stay in the repo.
// No prices anywhere (Noam, 22.12).
(function (root) {
  'use strict';
  // the groups of a site piece (contract.md; api/lines.ts GROUPS)
  const GROUPS = ['tables', 'seating', 'lounge', 'bar', 'buffet', 'comfort', 'decor', 'service', 'textile', 'tableware', 'kitchen', 'custom'];
  // site-N: a piece from Caesar's site; c-xxxxxxxx: one the staff added in the back office (the admin's own mark for "added here")
  const SITE_ID = /^site-\d{1,6}$/, ADD_ID = /^c-[0-9a-f]{8}$/;
  const isId = id => typeof id === 'string' && (SITE_ID.test(id) || ADD_ID.test(id));
  // a picture only from our own copy of Caesar's pictures, or from our own storage bucket (the back office saves it there)
  const IMG = /^assets\/products\/site\/[\w-]+\.(?:jpe?g|png|webp)$/, THUMB = /^assets\/products\/site\/t\/[\w-]+\.webp$/;
  // a back-office photo: the path inside the public products bucket, exactly as spec's catalog_photo writes it (thumb with -t).
  // The file keeps the path; the page and the picture make it a full address on our own project (src), never another host (code 29.12).
  const BUCKET = /^catalog\/img\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:-t)?\.(?:jpg|png|webp)$/;
  const STORE = 'https://kizbawgcjjyhyvwvudgg.supabase.co/storage/v1/object/public/products/';
  const isImg = v => typeof v === 'string' && (IMG.test(v) || BUCKET.test(v));
  const isThumb = v => typeof v === 'string' && (THUMB.test(v) || BUCKET.test(v));
  // where the page loads a picture from: our own copy as is, a bucket path on our project, anything else nothing
  const src = v => typeof v !== 'string' ? '' : IMG.test(v) || THUMB.test(v) ? v : BUCKET.test(v) ? STORE + v : '';
  // the event kinds a piece may skip (rules.json kind_profile)
  const KINDS = ['holiday', 'wedding', 'mitzvah', 'company', 'birthday', 'enlist', 'bachelorette', 'toast', 'mimouna', 'family', 'brit', 'henna', 'other'];
  const PRICE = /price|cost|מחיר/i;
  const str = (v, n) => typeof v === 'string' ? v.replace(/[<>\u0000-\u001f\u200e\u200f\u202a-\u202e]/g, '').trim().slice(0, n) : '';
  const own = (o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);

  // Why an item is refused, or '' when it's fine. fresh: an item the staff added (a picture is required); a piece from the
  // base may lack one (5 of the 972 have none, and show as not pictured).
  function check(i, opt) {
    const fresh = !!(opt && opt.fresh);
    if (!i || typeof i !== 'object' || Array.isArray(i)) return 'item';
    if (!isId(i.id) || (fresh && !ADD_ID.test(i.id))) return 'id';
    if (Object.keys(i).some(k => PRICE.test(k))) return 'price';
    if (!str(i.name, 120)) return 'name';
    if (!GROUPS.includes(i.group)) return 'group';
    if (fresh ? !isImg(i.img) : (i.img != null && i.img !== '' && !isImg(i.img))) return 'picture';
    if (i.thumb != null && i.thumb !== '' && !isThumb(i.thumb)) return 'picture';
    if (i.size != null && i.size !== '' && typeof i.size !== 'string') return 'size';
    if (i.site_category != null && i.site_category !== '' && typeof i.site_category !== 'string') return 'group';
    if (i.model != null && typeof i.model !== 'boolean') return 'model';
    if (i.skip_kinds != null && !(Array.isArray(i.skip_kinds) && i.skip_kinds.length <= KINDS.length && i.skip_kinds.every(k => KINDS.includes(k)))) return 'kinds';
    // a table model needs its diners, or the count of tables can't be worked out (api/lines.ts modelOf)
    if (i.group === 'tables' && i.model && !(Number.isInteger(i.per_table) && i.per_table >= 1 && i.per_table <= 40)) return 'seats';
    if (i.app_ids != null && !(Array.isArray(i.app_ids) && i.app_ids.every(a => typeof a === 'string' && /^[a-z0-9][a-z0-9-]{1,39}$/.test(a)))) return 'link';
    return '';
  }

  // what the staff may change on a piece (spec's plan): never its id, its site link or a price
  const EDIT = ['name', 'group', 'site_category', 'size', 'img', 'thumb', 'per_table'];
  // what an added piece may carry
  const ADD = ['id', 'name', 'group', 'site_category', 'size', 'img', 'thumb', 'per_table', 'model', 'app_ids', 'skip_kinds'];
  // the text fields, cut to what lines.ts and the page read (code 29.12: size 80, site_category 60, name 120)
  const tidy = o => { for (const [k, n] of [['name', 120], ['size', 80], ['site_category', 60]]) if (typeof o[k] === 'string') o[k] = str(o[k], n); return o; };
  const pick = (o, keys) => { const out = {}; for (const k of keys) if (own(o, k) !== undefined) out[k] = o[k]; return out; };

  // The app's own pieces (engine/catalog.json, 78) by the staff (release 17, spec's proposal, coordinator's yes 29.12): overlay.app is
  // { id: { name?, img?, hide? } }. Only names and photos change, never a count: the engine still counts with its own rules.
  // A piece a rule needs (guard, 35) takes a new name and photo but is never hidden. A new photo is a bucket path only.
  // appItems: the engine's catalog items (id → {name, group, img, ...}); guardMap: guard(rules, catalog). Returns the cleaned section,
  // the items with the changes in (a copy; the input is never changed), the hidden ids and what was skipped and why.
  function mergeApp(appItems, app, guardMap, skipped) {
    const items = Object.assign({}, appItems || {}), out = { app: {}, items, hide: [], skipped: skipped || [] };
    if (!app || typeof app !== 'object' || Array.isArray(app)) return out;
    const g = guardMap || {}, skip = (id, why) => out.skipped.push({ id: String(id).slice(0, 40), why });
    for (const id of Object.keys(app).slice(0, 200)) {
      const e = app[id];
      if (!own(appItems, id) || !e || typeof e !== 'object' || Array.isArray(e)) { skip(id, 'unknown'); continue; }
      if (Object.keys(e).some(k => PRICE.test(k))) { skip(id, 'price'); continue; }
      const took = {};
      if (e.name !== undefined) { const n = str(e.name, 120); if (!n) { skip(id, 'name'); continue; } took.name = n; }
      if (e.img !== undefined) { if (!(typeof e.img === 'string' && BUCKET.test(e.img))) { skip(id, 'picture'); continue; } took.img = e.img; }
      if (e.hide === true) { if (own(g, id)) skip(id, 'protected'); else took.hide = true; }
      if (!Object.keys(took).length) continue;
      out.app[id] = took;
      items[id] = Object.assign({}, items[id], took.name ? { name: took.name } : {}, took.img ? { img: STORE + took.img } : {});
      if (took.hide) out.hide.push(id);
    }
    return out;
  }

  // base: the site pieces as an array (site-catalog.json items). overlay: the staff's changes, or null. protect: ids that can't be
  // hidden (a piece a rule or a default needs; engine's rule: pick its replacement first). Returns the pieces in base order, the
  // added ones after, the overlay's version (0 for none) and what was skipped and why.
  function merge(base, overlay, opt) {
    const items = (Array.isArray(base) ? base : []).slice();
    // overlay: only the entries that were taken, cleaned, which the api serves to the page so both apply the same changes
    const out = { items, v: 0, skipped: [], overlay: null };
    if (!overlay || typeof overlay !== 'object' || Array.isArray(overlay)) return out;
    // protect: site pieces that can't be hidden. guard() below lists the app's own pieces (rules.json ids), which hide never takes
    // (isId refuses them), so no caller needs to pass it today; the slot is for a site piece a rule may name later (code 29.12).
    const protect = new Set((opt && opt.protect) || []), skip = (id, why) => out.skipped.push({ id: String(id).slice(0, 40), why });
    const at = new Map(items.map((i, n) => [i && i.id, n]));
    const edit = overlay.edit && typeof overlay.edit === 'object' && !Array.isArray(overlay.edit) ? overlay.edit : {};
    const took = { edit: {}, add: [], hide: [] };
    for (const id of Object.keys(edit).slice(0, 2000)) {
      const n = at.get(id), e = edit[id];
      if (n === undefined || !e || typeof e !== 'object') { skip(id, 'unknown'); continue; }
      const next = tidy(Object.assign({}, items[n], pick(e, EDIT)));
      const why = check(next);
      if (why) { skip(id, why); continue; }
      items[n] = next; took.edit[id] = pick(next, EDIT.filter(k => own(e, k) !== undefined));
    }
    const added = new Set();
    // add: a list of items, or an object keyed by id ({ "c-1a2b3c4d": {...} }); the key is the id when the item names none
    const addIn = Array.isArray(overlay.add) ? overlay.add : overlay.add && typeof overlay.add === 'object' ? Object.keys(overlay.add).map(k => { const a = overlay.add[k]; return a && typeof a === 'object' && !Array.isArray(a) && a.id === undefined ? Object.assign({}, a, { id: k }) : a; }) : [];
    for (const a of addIn.slice(0, 500)) {
      const it = tidy(pick(a || {}, ADD));
      const why = check(Object.assign({}, a), { fresh: true }) || (at.has(it.id) || added.has(it.id) ? 'id' : '');
      if (why) { skip(a && a.id, why); continue; }
      added.add(it.id); items.push(it); took.add.push(it);
    }
    const hide = new Set();
    for (const id of (Array.isArray(overlay.hide) ? overlay.hide : []).slice(0, 2000)) {
      if (!isId(id)) { skip(id, 'id'); continue; }
      if (protect.has(id)) { skip(id, 'protected'); continue; }
      if (!hide.has(id)) { hide.add(id); took.hide.push(id); }
    }
    out.items = hide.size ? items.filter(i => !hide.has(i && i.id)) : items;
    out.v = Number.isInteger(overlay.v) && overlay.v > 0 ? overlay.v : 0;
    out.overlay = { v: out.v, hide: took.hide, edit: took.edit, add: took.add };
    // the app's own pieces: checked only where the caller gives their list (opt.app: the engine's catalog items, opt.appGuard: guard())
    if (opt && opt.app && overlay.app) {
      const a = mergeApp(opt.app, overlay.app, opt.appGuard, out.skipped);
      out.overlay.app = a.app; out.app = a.items; out.appHide = a.hide;
    }
    return out;
  }

  // the api's slim copy (supabase/functions/api/engine/site.json): id → name, group, size, seats, model, app ids.
  // tools/site-catalog.mjs writes the file with this, so the server reads the same pieces the app does.
  const slim = items => Object.fromEntries((items || []).map(i => [i.id, { n: i.name, g: i.group, ...(i.size ? { s: i.size } : {}), ...(i.per_table ? { p: i.per_table } : {}), ...(i.model ? { m: 1 } : {}), ...(i.app_ids ? { a: i.app_ids } : {}) }]));
  // and back, for the server to merge an overlay over its slim copy the same way the app does over the full file
  const unslim = s => Object.keys(s || {}).map(id => { const x = s[id] || {}; return { id, name: x.n, group: x.g, ...(x.s ? { size: x.s } : {}), ...(x.p ? { per_table: x.p } : {}), ...(x.m ? { model: true } : {}), ...(x.a ? { app_ids: x.a } : {}) }; });

  // base, and the overlay if one can be read within ms (default 3 s). readOverlay: () => Promise of the overlay object (the api's
  // or storage's read, plugged in later); none, a failure, a timeout or a broken file all give the base alone.
  async function load(base, readOverlay, opt) {
    const ms = (opt && opt.ms) || 3000;
    let overlay = null;
    if (typeof readOverlay === 'function') {
      try {
        overlay = await Promise.race([Promise.resolve().then(readOverlay), new Promise(ok => setTimeout(() => ok(null), ms))]);
      } catch (e) { overlay = null; }
    }
    return merge(base, overlay, opt);
  }

  // The app's own pieces a rule counts (rules.json): id → why it can't be taken down, in plain Hebrew, for the back office's guard
  // (engine's rule, 29.12: a default goes only after its replacement is picked). The overlay never hides these; the admin shows the
  // reason on the piece and refuses the takedown.
  const STYLE_HE = s => s === 'default' ? 'כשלא נבחר סגנון' : `בסגנון ${s}`;
  // catalog: engine/catalog.json, when given only its pieces are listed (a ratio's key such as "buffet" is a rule, not a piece)
  function guard(rules, catalog) {
    const R = rules || {}, out = {}, items = catalog && catalog.items, put = (id, why) => { if (typeof id === 'string' && id && !out[id] && (!items || own(items, id))) out[id] = why; };
    const d = R.defaults || {};
    put(d.table, 'שולחן ברירת המחדל'); put(d.chair, 'כיסא ברירת המחדל');
    for (const [st, id] of Object.entries(R.bar_by_style || {})) put(id, `ברירת המחדל לבר ${STYLE_HE(st)}`);
    for (const [st, id] of Object.entries(R.buffet_by_style || {})) put(id, `ברירת המחדל למזנון ${STYLE_HE(st)}`);
    const NAMES = { heater: 'פטריות חימום לפי מספר האורחים', fan: 'מאווררים לפי מספר האורחים', umb: 'שמשיות לפי מספר האורחים', bin: 'פחים לפי מספר האורחים', reception: 'עמדת קבלה בכל אירוע', bar: 'ברים לפי מספר האורחים', buffet: 'מזנונים לפי מספר האורחים' };
    for (const k of Object.keys(R.ratios || {})) put(k, NAMES[k] || 'נספר לפי מספר האורחים');
    const lc = R.lounge_corner || {};
    for (const id of Object.keys(lc.items || {})) put(id, 'חלק מפינת הישיבה');
    for (const a of Object.values(lc.swap || {})) for (const id of a || []) put(id, 'חלק מפינת הישיבה');
    for (const id of Object.keys((R.lounge_low || {}).items || {})) put(id, 'חלק מהישיבה הנמוכה');
    const bt = R.bar_table || {}; put(bt.table, 'שולחן בר למי שלא ליד שולחן'); put(bt.stool, 'כיסא בר ליד שולחן בר');
    for (const k of ['tableware', 'tableware_light', 'tableware_none']) for (const id of Object.keys(R[k] || {})) put(id, 'כלים לפי מספר הסועדים');
    for (const id of Object.values((R.kids_event || {}).tableware_swap || {})) put(id, 'כוסות לאירוע ילדים');
    for (const id of R.cloth_included || []) put(id, 'שולחן שהמפה כלולה בו');
    for (const id of R.cloth_needed || []) put(id, 'שולחן שצריך מפה');
    for (const id of R.round_tables || []) put(id, 'שולחן עגול שהכללים מכירים');
    for (const id of Object.keys(R.per_table || {})) put(id, 'שולחן שהכללים סופרים');
    // named in engine.js itself
    put('tablecloth', 'מפה לשולחנות שצריכים מפה'); if (R.cutlery === 'set' || R.cutlery_set_per_diner) put('cutlery-set', 'סט סכו"ם כשהכלים בסט');
    return out;
  }

  const api = { GROUPS, KINDS, isId, isImg, isThumb, src, check, merge, mergeApp, slim, unslim, load, guard, version: 1 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CaesarCatalog = api;
})(typeof window !== 'undefined' ? window : globalThis);
