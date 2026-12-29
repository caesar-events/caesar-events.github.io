// The test copy of the back office (deployed as "admin-next", opened from admin.html?admin=admin-next) works on the
// same database as the real one. So it shows only test specs, the ones api-next files ("[בדיקה]" leads the note, and
// they are filed as cancelled), and it changes nothing that Caesar's staff or the old site would see: no deleting a
// customer, no deleting pictures, no product changes, no price file written, and a test spec never goes back to "new".
export const TEST_NOTE = "[בדיקה]"; // the same mark api/lines.ts puts on a test order
export const TEST_COPY = "admin-next";

export const isTestCopy = (url: string) => {
  try { return new URL(url).pathname.replace(/\/+$/, "").split("/").pop() === TEST_COPY; } catch { return false; }
};
export const isTestNote = (note: unknown) => typeof note === "string" && note.startsWith(TEST_NOTE);

// Why the test copy turns an action down, or "" when it may run. Anything not named here is turned down. order_status and order_track also need a test spec
// (checked against the order itself in index.ts).
export function testCopyRefusal(b: Record<string, unknown>): string {
  switch (b.action) {
    case "stats": case "costs": case "health_report": case "orders": case "orders_new": case "products": case "products_template": case "order_track": return "";
    // 29.12: the daily cost, the leads and their files read test specs only (index.ts); a follow-up on a lead only on a test spec
    case "costs_days": case "leads": case "lead_log": case "leads_xlsx": case "lead_xlsx": case "leads_set": case "lead_act": case "catalog_list": return "";
    // the catalog file is shared by both copies (one storage), so the test copy never writes it
    case "catalog_save": case "catalog_undo": case "catalog_reset": case "catalog_photo": return "the test copy changes no catalog";
    case "lead_limits_set": return "the test copy changes no limits";
    case "order_status": return b.status === "new" ? "a test spec stays out of the new list" : "";
    case "products_import": return b.dry_run === false ? "the test copy writes no prices" : "";
    case "pictures_sweep": return b.run === true ? "the test copy deletes no pictures" : "";
    case "customers_expire": return b.run === true ? "the test copy deletes no customer" : "";
    case "customer_forget": return "the test copy deletes no customer";
    case "product_create": case "product_update": case "product_delete": return "the test copy changes no products";
    default: return "the test copy does not know this action"; // a new action is refused here until someone adds it on purpose
  }
}
