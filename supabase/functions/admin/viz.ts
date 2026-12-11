// Where the back office looks for an order's picture (security review item 7).
// A new order's picture is in its customer's own folder in the private viz storage; only orders saved before the
// app moved to the new server may use the old place at the top of the storage. The picture id must be a UUID, so
// it can't climb out of the folder. Keep LEGACY_BEFORE the same as in api/index.ts (the go-live hour).
export const LEGACY_BEFORE = "2027-01-01T00:00:00+02:00";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function vizPaths(viz: unknown, owner: unknown, createdAt: unknown): string[] {
  if (typeof viz !== "string" || !UUID.test(viz)) return [];
  const own = typeof owner === "string" && UUID.test(owner) ? [`${owner}/${viz}.jpg`] : [];
  const old = typeof createdAt === "string" && Date.parse(createdAt) < Date.parse(LEGACY_BEFORE) ? [`${viz}.jpg`] : [];
  return own.concat(old);
}
