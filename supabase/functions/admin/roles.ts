// Who is calling the back office (Noam 29.12: "רק אני כרגע ואפתח הרשאה למנכ״ל, לשאר האנשים נעשה סיסמה אחרת ושם לא יראו את העלות").
// ADMIN_CODE is the manager's code: everything, the costs included (GitHub's MONITOR_ADMIN_CODE goes with it). STAFF_CODE, a second
// secret Noam types himself (24 characters or more), is Caesar's staff's: orders and the catalog. Until STAFF_CODE is set only the manager code opens the page.
export type Role = "manager" | "staff";
// what a staff code may do (code 29.12: an allow-list, so a new action stays the manager's until someone adds it here): the
// orders, the catalog and its photos, taking an item down and bringing it back, and undoing one item. Not the costs, not erasing
// a customer, not the sweep, not the bulk import, not a real delete, not undoing a whole save or going back to the repo.
export const STAFF_ACTIONS = new Set([
  "orders", "orders_new", "order_status", "order_track", "stats", // stats without any money (staffStats)
  "products", "products_template", "product_create", "product_update",
  "catalog_list", "catalog_save", "catalog_undo", "catalog_photo", // catalog_undo: one item only (index.ts)
  "leads", "leads_set", "lead_act", "lead_log", "leads_xlsx", "lead_xlsx", // the leads and their files (Noam 29.12: the CEO and the people who work there); LEADS_EXPORT_STAFF=off stops the staff's files
]);
export const allowed = (role: Role, action: string) => role === "manager" || STAFF_ACTIONS.has(action);
export const CODE_MIN = 24; // code 29.12: a staff code shorter than this never opens, and preflight and health call it weak
// stats for the staff code: no order totals (revenue, by_day[].t), whatever else admin_stats adds later that names money
export function staffStats(st: Record<string, unknown>): Record<string, unknown> {
  const money = /revenue|total|ils|usd|price|cost|^t$/i, cut = (v: unknown): unknown => Array.isArray(v) ? v.map(cut)
    : v && typeof v === "object" ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([k]) => !money.test(k)).map(([k, x]) => [k, cut(x)])) : v;
  return cut(st) as Record<string, unknown>;
}
export async function roleOf(sent: string, manager: string, staff: string, digest: (s: string) => Promise<string>): Promise<Role | null> {
  const d = await digest("code:" + sent);
  if (manager.length >= 8 && d === (await digest("code:" + manager))) return "manager";
  if (staff.length >= CODE_MIN && staff !== manager && d === (await digest("code:" + staff))) return "staff";
  return null;
}
