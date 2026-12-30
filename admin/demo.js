// Made-up customers for pictures of the back office, never real data. admin.html loads this only on a preview address
// (raw.githack.com, rawcdn.githack.com or localhost) with ?demo in it, never on the live site; it answers the admin calls here, so no code is
// needed and nothing reaches the server. Everyone below is invented.
'use strict';
(function () {
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
const dAgo = (n) => new Date(Date.now() - n * 864e5).toISOString();
const P = ["דנה כהן", "יואב לוי", "מיכל אברהם", "רון שמעוני", "נועה פרץ", "איתי ברק", "שירה גולן", "עמית רוזן"], K = ["חתונה", "בר מצווה", "אירוע חברה", "יום הולדת", "ברית"];
const leads = P.map((name, i) => ({ id: `0000000${i}-aaaa-4bbb-8ccc-00000000000${i}`, user: `1111111${i}-aaaa-4bbb-8ccc-00000000000${i}`, at: dAgo([0.1, 0.4, 1.2, 2.5, 3.1, 4, 6, 9][i]), name, phone: "050000000" + (i + 1), email: `test${i}@example.com`, kind: K[i % 5],
  event_date: `2027-0${(i % 8) + 2}-1${i}`, guests: [100, 80, 60, 40, 30, 90, 70, 50][i], area: ["מרכז", "צפון", "שרון", "דרום"][i % 4],
  state: ["new", "new", "today", "late", "open", "open", "done", "done"][i], crm: ["new", "new", "in_talk", "no_answer", "in_talk", "in_talk", "won", "lost"][i],
  status: i === 6 ? "confirmed" : i === 7 ? "cancelled" : "new", handler: ["", "", "יוסי", "מירב", "יוסי", "מירב", "יוסי", ""][i], follow_up: "", callback_on: i === 2 ? today : i === 3 ? "2026-12-27" : "", note: i === 4 ? "מחכה לתשובה על תאריך" : "", v: i > 1 ? dAgo(i) : "",
  // the stored fields agree with the shown status (UX's walk 29.12: the log read "חדש ← לא ענו" for a lead in handling)
  ...(() => { const c = ["new", "new", "in_talk", "no_answer", "in_talk", "in_talk", "won", "lost"][i]; return { follow_up: c === "in_talk" || c === "no_answer" ? c : "" }; })(),
  idle: [0, 0, 1, 2, 3, 4, 6, 9][i], stuck: [false, false, false, false, true, true, false, false][i], rep_fail: i === 1 }));
// what the made-up customers' leads count as, worked out again after each change made in the page
const stateOf = (l) => (l.crm === "won" || l.crm === "lost" ? "done" : l.callback_on && l.callback_on < today ? "late" : l.callback_on === today ? "today" : l.crm === "new" && !l.handler ? "new" : "open");
const countsOf = () => { const c = { new: 0, today: 0, late: 0, open: 0, done: 0, idle: 0 }; for (const l of leads) { c[l.state]++; if (l.stuck) c.idle++; } return c; };
const STATUS = { won: "confirmed", lost: "cancelled", new: "new", in_talk: "new", no_answer: "new" }, FOLLOW = { in_talk: "in_talk", no_answer: "no_answer" };
// coordinator 29.12: a change in the preview stays in the page until it is reloaded (nothing reaches a server, nothing is kept)
let limits = { new_days: 1, open_days: 3 };
const now = () => new Date().toISOString(), who = (b) => String(b.by || "נועם").slice(0, 40);
const logs = Object.fromEntries(leads.map((l, i) => [l.id, i === 2 ? [{ at: dAgo(0.2), act: "call", by: "יוסי", role: "staff" }, { at: dAgo(1), before: { status: "new", follow_up: null }, after: { status: "new", follow_up: "in_talk", handler: "יוסי" }, by: "יוסי", role: "staff" }, { at: dAgo(1.1), act: "wa", by: "מירב", role: "staff" }] : []]));
function setLead(id, crm, fields, by) {
  const l = leads.find((x) => x.id === id); if (!l) return { code: 404, error: "not found" };
  const before = { status: l.status, follow_up: l.follow_up || null, handler: l.handler || null, callback_on: l.callback_on || null, rep_note: l.note || null };
  if (crm) { l.crm = crm; l.status = STATUS[crm]; l.follow_up = FOLLOW[crm] || ""; }
  const f = fields || {};
  if ("handler" in f) l.handler = String(f.handler || "").slice(0, 40);
  if ("callback_on" in f) l.callback_on = /^\d{4}-\d{2}-\d{2}$/.test(String(f.callback_on || "")) ? f.callback_on : "";
  if ("rep_note" in f) l.note = String(f.rep_note || "").slice(0, 300);
  if ("follow_up" in f) l.follow_up = f.follow_up || "";
  l.v = now(); l.idle = 0; l.stuck = false; l.state = stateOf(l);
  logs[id].unshift({ at: l.v, before, after: { status: l.status, follow_up: l.follow_up || null, handler: l.handler || null, callback_on: l.callback_on || null, ...("rep_note" in f ? { rep_note: l.note || null } : {}) }, by, role: "manager" });
  return { code: 200, ok: true, track: { handler: l.handler, follow_up: l.follow_up, callback_on: l.callback_on, rep_note: l.note, updated_at: l.v }, status: l.status };
}
// the items: the same shape as the server's file (supabase/functions/admin/catalog.ts), kept in the page
const ov = { v: 0, at: "", hide: [], edit: {}, add: [], app: {} }, clog = [], photos = {};
const APP = /^(?!site-\d|c-)[a-z0-9][a-z0-9-]{1,39}$/; // an app piece's id (engine/catalog.json); the page already sends a linked row's change under it
const stOf = (id) => ({ hidden: ov.hide.includes(id), edit: ov.edit[id] ? { ...ov.edit[id] } : null, add: (ov.add.find((x) => x.id === id) && { ...ov.add.find((x) => x.id === id) }) || null, app: ov.app[id] ? { ...ov.app[id] } : null });
const putSt = (id, s) => { ov.hide = ov.hide.filter((x) => x !== id); if (s.hidden) ov.hide.push(id); if (s.edit) ov.edit[id] = s.edit; else delete ov.edit[id];
  const n = ov.add.findIndex((x) => x.id === id); if (s.add) { if (n >= 0) ov.add[n] = s.add; else ov.add.push(s.add); } else if (n >= 0) ov.add.splice(n, 1); if (s.app && Object.keys(s.app).length) ov.app[id] = s.app; else delete ov.app[id]; };
function catSave(b) {
  const v = ov.v + 1, added = [];
  for (const c of Array.isArray(b.changes) ? b.changes : []) {
    let id = String(c.id || ""); const f = c.fields || {};
    if (c.op === "add") { id = "c-" + Math.random().toString(16).slice(2, 10).padEnd(8, "0"); added.push(id); }
    // the server's own check (catalog.ts, through the loader): a new piece needs a name, a group and a photo
    if (c.op === "add" && window.CaesarCatalog) { const w = CaesarCatalog.check({ id, ...f }, { fresh: true }); if (w) return { error: w === "picture" ? "image" : w }; }
    const before = stOf(id);
    if (c.op === "add") ov.add.push({ id, ...f });
    else if (APP.test(id)) { const e = { ...(ov.app[id] || {}) }; if (c.op === "edit") { if (f.name) e.name = String(f.name).slice(0, 80); if (f.img) e.img = f.img; } else if (c.op === "hide") e.hide = true; else if (c.op === "show") delete e.hide; putSt(id, { ...before, app: e }); }
    else if (c.op === "edit") { const a = ov.add.find((x) => x.id === id); if (a) Object.assign(a, f); else ov.edit[id] = { ...(ov.edit[id] || {}), ...f }; }
    else if (c.op === "hide") { if (!ov.hide.includes(id)) ov.hide.push(id); }
    else if (c.op === "show") ov.hide = ov.hide.filter((x) => x !== id);
    clog.unshift({ id, before, after: stOf(id), by: who(b), role: "manager", v, kind: "save", at: now() });
  }
  ov.v = v; ov.at = now();
  return { ok: true, v, added };
}
function catUndo(b) {
  const v = ov.v + 1, rows = b.kind === "item" ? clog.filter((r) => r.id === b.id).slice(0, 1) : clog.filter((r) => r.v === ov.v);
  if (!rows.length) return { error: "nothing" };
  const first = new Map(); for (const r of [...rows].reverse()) if (!first.has(r.id)) first.set(r.id, r.before);
  for (const [id, s] of first) { const before = stOf(id); putSt(id, s); clog.unshift({ id, before, after: stOf(id), by: who(b), role: "manager", v, kind: b.kind === "item" ? "undo_item" : "undo_save", at: now() }); }
  ov.v = v; ov.at = now(); return { ok: true, v };
}
// ?demo&staff walks the page as the staff code: the server's refusals as the real one gives them (admin/roles.ts)
const STAFF = typeof location !== "undefined" && /[?&]staff\b/.test(location.search);
const MANAGER_ONLY = new Set(["catalog_reset", "costs", "costs_days", "customer_forget", "customers_expire", "health_report", "lead_limits_set", "pictures_sweep", "product_delete", "products_import"]);
// one lead's made-up spec, by Noam's rule of 29.12: a seat at a table for every guest, no fewer; bars and sofas only ever add to it.
// Tables for 10, a cloth each, and heaters by the CEO's ratio (12 for 60 guests)
const specOf = (l) => { const t = Math.ceil(l.guests / 10);
  return { id: l.id, created_at: l.at, kind: l.kind, guests: l.guests, no: leads.indexOf(l) === 5 ? "K-1A2B3C" : "K-00000" + leads.indexOf(l), picture: "assets/venue.jpg", thumb: "assets/venue-thumb.webp", note: "חשוב לנו שיהיה מקום לרחבת ריקודים גדולה ליד הים",
    lines: [{ id: "site-10113", name: "כיסא שבלי לבן", q: l.guests }, { id: "site-1509", name: "שולחן עגול ל-10", q: t }, { id: "site-3030", name: "מפה לבנה", q: t }, { id: "site-6562", name: "פטריית חימום", q: Math.round(l.guests / 5) }] }; };
const answer = (b) => {
  switch (b.action) {
    // the overview's made-up numbers agree with each other (coordinator 29.12): 8 specs sent, the funnel ends at 8, the days add up to 8
    case "stats": return { ok: true, role: STAFF ? "staff" : "manager", stats: { days: +b.days || 30, sessions: 40, joins: 12, orders: 8, realistic: 6,
      funnel: { screen_join: 34, screen_photo: 28, screen_guests: 24, screen_result: 14, screen_checkout: 11, screen_done: 8 },
      from: { ad: 3, site: 3, rep: 1, none: 1 },
      // the drop-off steps in the order customers walk since release 11 (sign-up first, then the photo); "sent" is the same 8 as from
      by_from: { open: { ad: 12, site: 14, rep: 4, none: 4 }, join: { ad: 7, site: 7, rep: 2, none: 2 }, photo: { ad: 6, site: 6, rep: 2, none: 2 },
        list: { ad: 4, site: 5, rep: 1, none: 2 }, sent: { ad: 3, site: 3, rep: 1, none: 1 }, qs: { ad: 4, site: 4, rep: 1, none: 1 }, qs_done: { ad: 3, site: 2, rep: 1, none: 1 } },
      top: [{ id: "ch-napgold", n: 5 }, { id: "tb-round", n: 4 }, { id: "heater", n: 3 }, { id: "bar-white", n: 2 }],
      by_day: [6, 5, 3, 2, 1].map((k, x) => ({ d: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(Date.now() - k * 864e5)), n: [1, 2, 1, 3, 1][x] })) } };
    case "products": return { ok: true, products: [{ id: "ch-napgold", name: "כיסא נפוליאון זהב" }, { id: "tb-round", name: "שולחן עגול 1.6 מ׳ עם מפה" }, { id: "heater", name: "פטריית חימום" }, { id: "bar-white", name: "בר משקאות לבן" }] };
    case "leads": return { ok: true, today, limits, leads, counts: countsOf(), tracking: true, export: true };
    case "orders": return { ok: true, tracking: true, today, orders: b.id ? [specOf(leads.find((l) => l.id === b.id) || leads[0])] : b.user ? [{ id: "x", created_at: dAgo(40), kind: "יום הולדת", guests: 50 }] : leads.map((l, i) => ({ id: l.id, no: i === 5 ? "K-1A2B3C" : "K-00000" + i, created_at: l.at, name: l.name, phone: l.phone, email: l.email, kind: l.kind, event_date: l.event_date, guests: l.guests, status: l.status, lang: "he", lines: specOf(l).lines, picture: i === 5 ? "assets/venue.jpg" : "", track: { handler: l.handler, callback_on: l.callback_on, follow_up: l.crm } })) };
    case "lead_log": return { ok: true, log: logs[b.id] || [] };
    case "leads_set": return { ok: true, results: (b.items || []).map((x) => { const r = setLead(x.id, x.crm, x.fields, who(b)); return { id: x.id, ...r }; }) };
    case "order_track": { const r = setLead(b.id, null, b.fields, who(b)); return r; }
    case "order_status": { const l = leads.find((x) => x.id === b.id); if (l) { l.status = b.status; l.crm = b.status === "confirmed" || b.status === "paid" ? "won" : b.status === "cancelled" ? "lost" : l.crm; l.state = stateOf(l); } return { ok: true }; }
    case "lead_act": { const l = leads.find((x) => x.id === b.id); if (!l) return { error: "not found" }; l.v = now(); l.idle = 0; l.stuck = false; logs[b.id].unshift({ at: l.v, act: b.act, text: b.act === "undo" ? null : b.text || null, ...(b.ref ? { ref: b.ref } : {}), by: who(b), role: "manager" }); return { ok: true, v: l.v }; }
    case "lead_limits_set": limits = { new_days: +b.limits.new_days || 1, open_days: +b.limits.open_days || 3 }; return { ok: true, limits };
    case "admin_deliveries": return { ok: true, setup: { mail: true, rep: true }, deliveries: Object.fromEntries((b.ids || []).map((id) => [id, { rep_mail: { ok: !id.endsWith("1") } /* the same lead as rep_fail above: the row and the card agree */, customer_mail: { ok: true } }])) };
    case "admin_redeliver": return { ok: true, results: [{ channel: "rep_mail", ok: true }] };
    case "catalog_list": return { ok: true, overlay: JSON.parse(JSON.stringify(ov)), broken: false, missing: !ov.v, log: clog.slice(0, 200) };
    case "catalog_save": return catSave(b);
    case "catalog_undo": return catUndo(b);
    case "catalog_reset": { const v = ov.v + 1; Object.assign(ov, { v, at: now(), hide: [], edit: {}, add: [], app: {} }); return { ok: true, v }; }
    case "catalog_photo": { const id = crypto.randomUUID(); photos["catalog/img/" + id + ".jpg"] = "data:image/jpeg;base64," + b.photo; photos["catalog/img/" + id + "-t.jpg"] = "data:image/jpeg;base64," + (b.thumb || b.photo); return { ok: true, img: "catalog/img/" + id + ".jpg", thumb: "catalog/img/" + id + "-t.jpg" }; }
    default: return { ok: true };
  }
};
  window.CAESAR_DEMO = true; // the call, WhatsApp and mail buttons show, and say here that a preview calls and sends nothing
  // the days, as the costs tab shows them (made up: a few pictures a day, more at the weekend, a day with an estimate)
  const days = Array.from({ length: 14 }, (_, k) => { const d = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(Date.now() - k * 864e5)), p = [3, 5, 2, 7, 4, 0, 6, 9, 3, 1, 4, 5, 8, 2][k], usd = +(p * 0.13).toFixed(2), chats = p * 3;
    return { d, pictures: p, calls: p + (k % 3), usd, chats, chat_usd: +(chats * 0.008).toFixed(3), exact: k === 4 ? p - 1 : p + (k % 3), ils: +(usd * 3.6).toFixed(2), chat_ils: +(chats * 0.008 * 3.6).toFixed(2), total_ils: +((usd + chats * 0.008) * 3.6).toFixed(2), estimate: k === 4 }; });
  // today, yesterday and the month from those same days, so every figure on the tab agrees
  const sumOf = (ds) => { const pictures = ds.reduce((a, x) => a + x.pictures, 0), usd = ds.reduce((a, x) => a + x.usd, 0), chat = ds.reduce((a, x) => a + x.chat_usd, 0);
    return { pictures, usd: +usd.toFixed(3), ils: +(usd * 3.6).toFixed(2), chat_ils: +(chat * 3.6).toFixed(2), total_ils: +((usd + chat) * 3.6).toFixed(2) }; };
  const month0 = days[0].d.slice(0, 7), allP = sumOf(days);
  const more = { costs_days: { ok: true, costs: { usd_ils: 3.6, today: sumOf(days.slice(0, 1)), yesterday: sumOf(days.slice(1, 2)), month: sumOf(days.filter((x) => x.d.startsWith(month0))), avg_ils: +(allP.ils / allP.pictures).toFixed(2), avg_usd: +(allP.usd / allP.pictures).toFixed(3), days } } };
  // what a preview can't do: make a real Excel file, delete a customer's data, or clean the storage. Each says so in one calm line.
  const refused = new Set(['leads_xlsx', 'lead_xlsx', 'customer_forget', 'pictures_sweep', 'products_import', 'product_create', 'product_update', 'product_delete']);
  const real = window.fetch.bind(window);
  window.fetch = async (url, opt) => {
    if (!/supabase\.co\/functions\/v1\//.test(String(url))) return real(url, opt);
    const b = opt && opt.body ? JSON.parse(opt.body) : {};
    if (STAFF && MANAGER_ONLY.has(b.action)) return new Response(JSON.stringify({ error: 'manager' }), { status: 403, headers: { 'content-type': 'application/json' } });
    if (opt && opt.method !== 'GET' && refused.has(b.action)) return new Response(JSON.stringify({ error: 'demo' }), { status: 400, headers: { 'content-type': 'application/json' } });
    const body = (!opt || opt.method === 'GET') ? { enabled: true } : (more[b.action] || answer(b));
    const bad = body && body.error && !body.ok;
    return new Response(JSON.stringify(body), { status: bad ? 400 : 200, headers: { 'content-type': 'application/json' } });
  };
  // a photo taken in the preview is kept in the page and shown from there
  const wrapSrc = (C = window.CaesarCatalog) => { if (!C || C.demoSrc) return; const src = C.src; C.src = (p) => photos[p] || src(p); C.demoSrc = true; };
  // the loader comes in when the items tab first opens (admin.html NEED), and a second load replaces the object; so wrap
  // whichever object is set, the moment it is set, and the photo just taken always shows (it raced at 1440 in the e2e job)
  let cat = window.CaesarCatalog; wrapSrc(cat);
  try { Object.defineProperty(window, 'CaesarCatalog', { configurable: true, enumerable: true, get: () => cat, set: (v) => { cat = v; wrapSrc(v); } }); } catch (e) {}
  window.CAESAR_AFTER_ITEMS = () => wrapSrc();
  // the call, WhatsApp and mail links are real-looking (so the buttons show) but a tap in the preview opens nothing
  const tell = () => { try { say('זו תצוגה עם לקוחות לדוגמה: לא מתקשרים ולא שולחים מכאן.'); } catch (e) { /* the page's say() (admin.html) */ } };
  const isOut = (h) => /^(tel:|mailto:|https:\/\/wa\.me\/)/.test(String(h || ''));
  // coordinator 29.12: the press still writes its log line (the link's own onclick runs), and a WhatsApp press shows the ready
  // message in a small box under the buttons, a call the number, so Noam sees what the live button does without leaving the page
  const box = (a, html) => { if (!a.closest || !a.parentNode) return false; const at = a.closest('.lacts') || a.parentNode; let el = at.parentNode.querySelector('.ldemo'); if (!el) { el = document.createElement('div'); el.className = 'ldemo'; el.setAttribute('role', 'status'); at.after(el); }
    el.innerHTML = html + '<button type="button" class="link" onclick="this.parentNode.remove()">לסגור</button>'; return true; };
  const E = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  document.addEventListener('click', (e) => { const a = e.target && e.target.closest && e.target.closest('a[href]'); const h = a && a.getAttribute('href'); if (!a || !isOut(h)) return; e.preventDefault(); let shown = false; // one notice a press (UX 29.12): the box under the buttons when there is one, else the short line
    if (/^https:\/\/wa\.me\//.test(h)) { const m = /^https:\/\/wa\.me\/972(\d+)(?:\?text=(.*))?$/.exec(h) || [], t = m[2] ? decodeURIComponent(m[2]) : '', n = '0' + (m[1] || ''); shown = box(a, `<b>ההודעה שתיפתח בוואטסאפ אל <bdi dir="ltr">${E(n)}</bdi></b><p>${E(t)}</p><small>באתר החי הכפתור פותח את וואטסאפ עם ההודעה הזאת, ושולחים משם.</small>`); }
    else if (/^tel:/.test(h)) shown = box(a, `<b>באתר החי הכפתור מחייג אל <bdi dir="ltr">${E(h.slice(4))}</bdi></b><small>כאן זו תצוגה, אז לא מתקשרים. השיחה נרשמת ביומן כמו באמת.</small>`);
    if (!shown) tell(); }, true);
  const open0 = window.open; window.open = (u, ...r) => { if (isOut(u)) { tell(); return null; } return open0.call(window, u, ...r); };
  try { if (!localStorage.getItem('caesar_who')) localStorage.setItem('caesar_who', 'נועם'); } catch (e) { /* none */ }
  // leads.js read the name before this file ran: give it the made-up one too, so a clean browser opens straight on the list
  if (typeof setWho === 'function' && typeof whoOk === 'function' && !whoOk()) setWho('נועם');
  // in straight away, as the manager, with any code (nothing is checked: there is no server here)
  const go = () => { const c = document.getElementById('code'); if (c && c.form) { c.value = 'demo-preview'; c.form.requestSubmit(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else setTimeout(go, 0);
})();
