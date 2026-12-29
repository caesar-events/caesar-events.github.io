// Who is calling the back office (Noam 29.12: "רק אני כרגע ואפתח הרשאה למנכ״ל, לשאר האנשים נעשה סיסמה אחרת ושם לא יראו את העלות").
// ADMIN_CODE is the manager's code: everything, the costs included (GitHub's MONITOR_ADMIN_CODE goes with it). STAFF_CODE, a second
// secret Noam types himself, is Caesar's staff's: orders and the catalog. Until STAFF_CODE is set only the manager code opens the page.
export type Role = "manager" | "staff";
// actions a staff code is refused, whatever the page shows (agreed with code, 29.12): the money, a customer's personal details
// being erased, the storage sweep, the bulk file import, the monitor's report
export const MANAGER_ONLY = new Set([
  "costs", "costs_days", // what the app spends
  "customer_forget", "customers_expire", // erasing a customer's details
  "pictures_sweep", // deleting old pictures from storage
  "products_import", // replacing names and pictures from a file, many at once
  "health_report", // the monitor's view, with failed sign-ins and caps
  "catalog_reset", // the whole catalog back to the repo's in one step
]);
export async function roleOf(sent: string, manager: string, staff: string, digest: (s: string) => Promise<string>): Promise<Role | null> {
  const d = await digest("code:" + sent);
  if (manager.length >= 8 && d === (await digest("code:" + manager))) return "manager";
  if (staff.length >= 8 && staff !== manager && d === (await digest("code:" + staff))) return "staff";
  return null;
}
