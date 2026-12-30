// "Delete this customer" in the back office (privacy pass item 8): when a customer asks Caesar to delete their data.
// It removes, in this order:
//   1. their pictures in the private viz storage (their own folder, plus the old top-level picture of an old order),
//   2. their app events (the "order" event carries the chat's answers), and the events of the same phone sessions sent
//      before they signed up (no account on them yet, only the session),
//   3. their specs (orders); the delivery log and the rep follow-up go with them (on delete cascade),
//   4. any sign-up code still waiting for their email,
//   5. their sign-in account; their profile (email, phone) goes with it (on delete cascade).
// The rep's email and the CRM keep their own copy; this can't reach them, and the back office says so.
// Before any of that, one row goes into deletion_log (the account id, the time, and "forget" or "expire"; nothing else),
// so a restore from an older backup deletes the customer again (supabase/BACKUP.md). If that row can't be written,
// nothing is deleted: a deletion a restore could undo is not done.
// The staff member confirms by typing the customer's email, which must match the profile exactly.
// Pictures go first: if storage refuses, nothing else is touched and the action can simply be run again.
// If a run stops after the specs are gone, the customer can't be found from a spec any more, so a second run finds
// them by the typed email instead (exactly one account with that email) and finishes the rest. The same path serves
// the back office's "the spec is no longer in the list" form, which sends no spec id.
import { vizPaths } from "./viz.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const FORGET_PER_HOUR = 10;
export const REMOVE_BATCH = 1000;

export type ForgetDeps = {
  ownerOf(orderId: string): Promise<string | null>;                       // the customer (user id) of a spec
  ownersByEmail(email: string): Promise<string[]>;                         // user ids whose profile has this email (any case)
  profileOf(uid: string): Promise<{ email: string } | null>;
  ordersOf(uid: string): Promise<{ id: string; visualization_url: string | null; created_at: string }[]>;
  folder(uid: string): Promise<string[]>;                                  // every file name in viz/<uid>/ (all pages)
  removeFiles(paths: string[]): Promise<string | null>;                    // null = done, else the error
  deleteEvents(uid: string): Promise<string | null>;
  deleteLeadLog(orderIds: string[]): Promise<string | null>;                // the lead log of their specs (29.12): notes may hold personal details
  deleteOrders(uid: string): Promise<string | null>;
  deleteCodes(email: string): Promise<string | null>;
  deleteUser(uid: string): Promise<string | null>;
  logDeletion(uid: string, why: "forget" | "expire"): Promise<string | null>; // one row in deletion_log (id, time, why)
};

export type ForgetResult =
  | { ok: true; orders: number; files: number }
  | { ok: false; error: "input" | "not found" | "confirm" | "storage" | "server"; done?: string[] };

export const sameEmail = (a: unknown, b: unknown) =>
  typeof a === "string" && typeof b === "string" && a.trim().toLowerCase() === b.trim().toLowerCase() && b.trim().length > 3;

export async function forgetCustomer(d: ForgetDeps, orderId: unknown, typedEmail: unknown): Promise<ForgetResult> {
  const noSpec = orderId === undefined || orderId === null || orderId === "";
  if ((!noSpec && (typeof orderId !== "string" || !UUID.test(orderId))) || typeof typedEmail !== "string" || typedEmail.length > 200) return { ok: false, error: "input" };
  let uid = noSpec ? null : await d.ownerOf(orderId as string);
  if (!uid && typedEmail.trim().length > 3) {
    const found = await d.ownersByEmail(typedEmail.trim().toLowerCase());
    if (found.length === 1) uid = found[0];
  }
  if (!uid || !UUID.test(uid)) return { ok: false, error: "not found" };
  const prof = await d.profileOf(uid);
  if (!prof || !sameEmail(typedEmail, prof.email)) return { ok: false, error: "confirm" };
  return eraseCustomer(d, uid, prof.email);
}

// The deleting itself, for a customer already found: "delete this customer" above, and the keeping period (expire.ts).
// email is the profile's, for the sign-up codes; "" when the account has no profile.
export async function eraseCustomer(d: ForgetDeps, uid: string, email: string, why: "forget" | "expire" = "forget"): Promise<ForgetResult> {
  if (!UUID.test(uid)) return { ok: false, error: "input" };
  if (await d.logDeletion(uid, why)) return { ok: false, error: "server", done: [] };
  const orders = await d.ordersOf(uid);
  const paths = new Set<string>();
  for (const name of await d.folder(uid)) if (/^[\w.-]{1,120}$/.test(name)) paths.add(`${uid}/${name}`);
  for (const o of orders) for (const p of vizPaths(o.visualization_url, uid, o.created_at)) paths.add(p);
  const files = [...paths];
  // storage removes at most 1000 paths a call, so a customer with more files is cleared in batches
  for (let i = 0; i < files.length; i += REMOVE_BATCH) { const e = await d.removeFiles(files.slice(i, i + REMOVE_BATCH)); if (e) return { ok: false, error: "storage" }; }

  const done = ["pictures"];
  for (const [step, run] of [
    ["events", () => d.deleteEvents(uid)],
    ["lead log", async () => (orders.length ? d.deleteLeadLog(orders.map((o) => o.id)) : null)], // before the specs: their ids tie the lines to them
    ["specs", () => d.deleteOrders(uid)],
    ["codes", async () => (email.trim().length > 3 ? d.deleteCodes(email.trim().toLowerCase()) : null)],
    ["account", () => d.deleteUser(uid)],
  ] as const) {
    if (await run()) return { ok: false, error: "server", done };
    done.push(step);
  }
  return { ok: true, orders: orders.length, files: files.length };
}
