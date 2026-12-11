// An order sent twice (the phone's request timed out and it tried again) must not make two orders or two emails.
// The phone makes one key (a UUID) per spec and sends it as order_key. The key becomes the order's own id,
// so the database's primary key keeps it unique with no new column. No Deno or Supabase imports: tests/once.test.mts.

export const KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type Found = { id: string; user_id: string; created_at: string };
export interface OrderStore {
  find: (id: string) => Promise<Found | null>;
  // insert the order with this id; "taken" when the id already exists (Postgres 23505)
  insert: (id: string) => Promise<{ row: Found } | "taken">;
}

// The key, cleaned: a valid UUID in lower case, or "" for none or a bad one (then the server picks the id).
export const cleanKey = (v: unknown) => (typeof v === "string" && KEY.test(v.trim().toLowerCase()) ? v.trim().toLowerCase() : "");

// "new": inserted now, deliver it. "repeat": this customer already sent this key, answer with it and send nothing.
// "foreign": the key is someone else's order, refuse without saying whose.
export async function placeOnce(st: OrderStore, key: string, uid: string):
  Promise<{ v: "new" | "repeat"; row: Found } | { v: "foreign" }> {
  const seen = async () => { const f = await st.find(key); return !f ? null : f.user_id === uid ? { v: "repeat" as const, row: f } : { v: "foreign" as const }; };
  const before = await seen();
  if (before) return before;
  const r = await st.insert(key);
  if (r !== "taken") return { v: "new", row: r.row };
  return (await seen()) || { v: "foreign" }; // a second copy sent at the same moment won the insert
}
