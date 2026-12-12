// "Delete this customer" in the back office (privacy pass item 8): when a customer asks Caesar to delete their data.
// It removes, in this order:
//   1. their pictures in the private viz storage (their own folder, plus the old top-level picture of an old order),
//   2. their app events (the "order" event carries the chat's answers),
//   3. their specs (orders); the delivery log and the rep follow-up go with them (on delete cascade),
//   4. any sign-up code still waiting for their email,
//   5. their sign-in account; their profile (email, phone) goes with it (on delete cascade).
// The rep's email and the CRM keep their own copy; this can't reach them, and the back office says so.
// The staff member confirms by typing the customer's email, which must match the profile exactly.
// Pictures go first: if storage refuses, nothing else is touched and the action can simply be run again.
import { vizPaths } from "./viz.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const FORGET_PER_HOUR = 10;

export type ForgetDeps = {
  ownerOf(orderId: string): Promise<string | null>;                       // the customer (user id) of a spec
  profileOf(uid: string): Promise<{ email: string } | null>;
  ordersOf(uid: string): Promise<{ id: string; visualization_url: string | null; created_at: string }[]>;
  folder(uid: string): Promise<string[]>;                                  // file names in viz/<uid>/
  removeFiles(paths: string[]): Promise<string | null>;                    // null = done, else the error
  deleteEvents(uid: string): Promise<string | null>;
  deleteOrders(uid: string): Promise<string | null>;
  deleteCodes(email: string): Promise<string | null>;
  deleteUser(uid: string): Promise<string | null>;
};

export type ForgetResult =
  | { ok: true; orders: number; files: number }
  | { ok: false; error: "input" | "not found" | "confirm" | "storage" | "server"; done?: string[] };

export const sameEmail = (a: unknown, b: unknown) =>
  typeof a === "string" && typeof b === "string" && a.trim().toLowerCase() === b.trim().toLowerCase() && b.trim().length > 3;

export async function forgetCustomer(d: ForgetDeps, orderId: unknown, typedEmail: unknown): Promise<ForgetResult> {
  if (typeof orderId !== "string" || !UUID.test(orderId) || typeof typedEmail !== "string" || typedEmail.length > 200) return { ok: false, error: "input" };
  const uid = await d.ownerOf(orderId);
  if (!uid || !UUID.test(uid)) return { ok: false, error: "not found" };
  const prof = await d.profileOf(uid);
  if (!prof || !sameEmail(typedEmail, prof.email)) return { ok: false, error: "confirm" };

  const orders = await d.ordersOf(uid);
  const paths = new Set<string>();
  for (const name of await d.folder(uid)) if (/^[\w.-]{1,120}$/.test(name)) paths.add(`${uid}/${name}`);
  for (const o of orders) for (const p of vizPaths(o.visualization_url, uid, o.created_at)) paths.add(p);
  const files = [...paths];
  if (files.length) { const e = await d.removeFiles(files); if (e) return { ok: false, error: "storage" }; }

  const done = ["pictures"];
  for (const [step, run] of [
    ["events", () => d.deleteEvents(uid)],
    ["specs", () => d.deleteOrders(uid)],
    ["codes", () => d.deleteCodes(prof.email.trim().toLowerCase())],
    ["account", () => d.deleteUser(uid)],
  ] as const) {
    if (await run()) return { ok: false, error: "server", done };
    done.push(step);
  }
  return { ok: true, orders: orders.length, files: files.length };
}
