// Made-up customers for pictures of the back office, never real data. admin.html loads this only on a preview address
// (raw.githack.com, rawcdn.githack.com or localhost) with ?demo in it, never on the live site; it answers the admin calls here, so no code is
// needed and nothing reaches the server. Everyone below is invented.
'use strict';
(function () {
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
const dAgo = (n) => new Date(Date.now() - n * 864e5).toISOString();
const P = ["דנה כהן", "יואב לוי", "מיכל אברהם", "רון שמעוני", "נועה פרץ", "איתי ברק", "שירה גולן", "עמית רוזן"], K = ["חתונה", "בר מצווה", "אירוע חברה", "יום הולדת", "ברית"];
const leads = P.map((name, i) => ({ id: `0000000${i}-aaaa-4bbb-8ccc-00000000000${i}`, user: `1111111${i}-aaaa-4bbb-8ccc-00000000000${i}`, at: dAgo([0.1, 0.4, 1.2, 2.5, 3.1, 4, 6, 9][i]), name, phone: "05" + (i + 1) + "1234567", email: `test${i}@example.com`, kind: K[i % 5],
  event_date: `2027-0${(i % 8) + 2}-1${i}`, guests: [120, 80, 250, 40, 60, 300, 150, 90][i], area: ["מרכז", "צפון", "שרון", "דרום"][i % 4],
  state: ["new", "new", "today", "late", "open", "open", "done", "done"][i], crm: ["new", "new", "in_talk", "no_answer", "in_talk", "in_talk", "won", "lost"][i],
  status: i === 6 ? "confirmed" : i === 7 ? "cancelled" : "new", handler: ["", "", "יוסי", "מירב", "יוסי", "מירב", "יוסי", ""][i], follow_up: "", callback_on: i === 2 ? today : i === 3 ? "2026-12-27" : "", note: i === 4 ? "מחכה לתשובה על תאריך" : "", v: i > 1 ? dAgo(i) : "",
  idle: [0, 0, 1, 2, 3, 4, 6, 9][i], stuck: [false, false, false, false, true, true, false, false][i], rep_fail: i === 1 }));
const counts = { new: 2, today: 1, late: 1, open: 2, done: 2, idle: 2 };
const answer = (b) => {
  switch (b.action) {
    case "stats": return { ok: true, role: "manager", stats: { days: 30, sessions: 40, joins: 12, orders: 8, realistic: 6, by_day: [], top: [], funnel: {}, from: {}, by_from: {} } };
    case "products": return { ok: true, products: [] };
    case "leads": return { ok: true, today, limits: { new_days: 1, open_days: 3 }, leads, counts, tracking: true, export: true };
    case "orders": return { ok: true, tracking: true, today, orders: b.id ? [{ id: b.id, created_at: dAgo(1), kind: "חתונה", guests: 120, no: "K-1A2B3C", lines: [{ id: "site-10113", name: "כיסא שבלי לבן", q: 132 }, { id: "site-1509", name: "שולחן עגול", q: 12 }, { id: "site-3030", name: "מפה לבנה", q: 12 }, { id: "site-6562", name: "פטריית חימום", q: 24 }], picture: "assets/venue.jpg", thumb: "assets/venue-thumb.webp", note: "חשוב לנו שיהיה מקום לרחבת ריקודים גדולה ליד הים" }] : b.user ? [{ id: "x", created_at: dAgo(40), kind: "יום הולדת", guests: 50 }] : leads.map((l, i) => ({ id: l.id, no: i === 5 ? "K-1A2B3C" : "K-00000" + i, created_at: l.at, name: l.name, phone: l.phone, email: l.email, kind: l.kind, event_date: l.event_date, guests: l.guests, status: l.status, lang: "he", lines: [{ id: "site-10113", name: "כיסא שבלי לבן", q: Math.round(l.guests * 1.1) }, { id: "site-1509", name: "שולחן עגול", q: Math.ceil(l.guests / 10) }], picture: i === 5 ? "assets/venue.jpg" : "", track: { handler: l.handler, callback_on: l.callback_on, follow_up: l.crm } })) };
    case "admin_deliveries": return { ok: true, setup: { mail: true, rep: true }, deliveries: Object.fromEntries((b.ids || []).map((id) => [id, { rep_mail: { ok: !id.endsWith("5") }, customer_mail: { ok: true } }])) };
    case "lead_log": return { ok: true, log: [{ at: dAgo(0.2), act: "call", by: "יוסי", role: "staff" }, { at: dAgo(1), before: { status: "new", follow_up: null }, after: { status: "new", follow_up: "in_talk", handler: "יוסי" }, by: "יוסי", role: "staff" }, { at: dAgo(1.1), act: "wa", by: "מירב", role: "staff" }] };
    default: return { ok: true };
  }
};
  window.CAESAR_DEMO = true; // leads.js makes the call, WhatsApp and mail buttons do nothing here
  const more = { costs_days: { ok: true, costs: { usd_ils: 3.6, today: { pictures: 3, usd: 0.39, ils: 1.4, chat_ils: 0.1 }, yesterday: { pictures: 5, usd: 0.65, ils: 2.34, chat_ils: 0.2 }, month: { pictures: 61, usd: 7.9, ils: 28.44, chat_ils: 2.1 }, avg_ils: 0.47, avg_usd: 0.13, days: [] } },
    catalog_list: { ok: true, overlay: { v: 0, at: '', hide: [], edit: {}, add: [] }, broken: false, missing: true, log: [] } };
  const refused = new Set(['leads_xlsx', 'lead_xlsx', 'catalog_save', 'catalog_undo', 'catalog_reset', 'catalog_photo', 'leads_set', 'lead_act', 'lead_limits_set', 'order_status', 'order_track', 'customer_forget', 'pictures_sweep', 'products_import', 'product_create', 'product_update', 'product_delete']);
  const real = window.fetch.bind(window);
  window.fetch = async (url, opt) => {
    if (!/supabase\.co\/functions\/v1\//.test(String(url))) return real(url, opt);
    const b = opt && opt.body ? JSON.parse(opt.body) : {};
    // nothing is saved or sent in a preview: every write is refused here, before any server, and says so
    if (opt && opt.method !== 'GET' && refused.has(b.action)) return new Response(JSON.stringify({ error: 'demo' }), { status: 400, headers: { 'content-type': 'application/json' } });
    const body = (!opt || opt.method === 'GET') ? { enabled: true } : (more[b.action] || answer(b));
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try { if (!localStorage.getItem('caesar_who')) localStorage.setItem('caesar_who', 'נועם'); } catch (e) { /* none */ }
  // leads.js read the name before this file ran: give it the made-up one too, so a clean browser opens straight on the list
  if (typeof setWho === 'function' && typeof whoOk === 'function' && !whoOk()) setWho('נועם');
  // in straight away, as the manager, with any code (nothing is checked: there is no server here)
  const go = () => { const c = document.getElementById('code'); if (c && c.form) { c.value = 'demo-preview'; c.form.requestSubmit(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else setTimeout(go, 0);
})();
