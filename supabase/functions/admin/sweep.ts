// Old pictures in the private viz storage (privacy pass item 2, the part SQL can't do: files must go through the storage API).
// A picture that belongs to a spec is kept for 12 months after the spec was sent; the rep had it by mail, and the
// mail's link to it stops working after 30 days anyway. A picture that belongs to no spec (a customer who tried and
// never sent) is kept for 30 days, the same as the link the customer got.
// Which spec a file belongs to comes from its name:
//   <uid>/<viz>.jpg, <uid>/<viz>.p.jpg, <uid>/<viz>-pano.jpg   the picture, its small copy, its 360 (viz = orders.visualization_url)
//   <viz>.jpg, <viz>-pano.jpg                                  the same, from before pictures moved into the customer's folder
//   <uid>/plan-<order id>.png                                  the seating plan of that spec
//   <uid>/<place>.jpg                                          the place photo the app emptied (the order event's props.place_photo,
//                                                              shown on the rep desk): kept with its spec, like the picture
// Anything else, or a name that can't be read, is left alone.
const U = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const VIZ_FILE = new RegExp(`^(?:(${U})/)?(${U})(?:\\.p)?(?:-pano)?\\.jpg$`);
const PLAN_FILE = new RegExp(`^(${U})/plan-(${U})\\.png$`);
const DAY = 86400 * 1000;
export const ORPHAN_DAYS = 30, SENT_DAYS = 365;

export type StoredFile = { path: string; created_at: string };
export type SpecRef = { id: string; visualization_url: string | null; created_at: string };

// The files to delete now, split into those that belong to no spec and those of specs older than 12 months.
export function oldPictures(files: StoredFile[], specs: SpecRef[], now: number): { orphans: string[]; sent: string[] } {
  const byViz = new Map<string, number>(), byOrder = new Map<string, number>();
  for (const s of specs) {
    const t = Date.parse(s.created_at);
    if (!Number.isFinite(t)) continue;
    if (s.visualization_url) byViz.set(s.visualization_url, Math.max(byViz.get(s.visualization_url) ?? 0, t));
    byOrder.set(s.id, t);
  }
  const orphans: string[] = [], sent: string[] = [];
  for (const f of files) {
    const made = Date.parse(f.created_at);
    if (!Number.isFinite(made)) continue;
    const v = VIZ_FILE.exec(f.path), p = v ? null : PLAN_FILE.exec(f.path);
    if (!v && !p) continue;
    const specAt = v ? byViz.get(v[2]) : byOrder.get(p![2]);
    if (specAt === undefined) { if (now - made > ORPHAN_DAYS * DAY) orphans.push(f.path); }
    else if (now - specAt > SENT_DAYS * DAY) sent.push(f.path);
  }
  return { orphans, sent };
}

// Only the specs the files name are looked up, a batch at a time (the database API returns at most 1000 rows a call),
// so a spec is never missed because the list of all specs was cut short.
export function idsInNames(files: StoredFile[]): { viz: string[]; orders: string[] } {
  const viz = new Set<string>(), orders = new Set<string>();
  for (const f of files) {
    const v = VIZ_FILE.exec(f.path);
    if (v) { viz.add(v[2]); continue; }
    const p = PLAN_FILE.exec(f.path);
    if (p) orders.add(p[2]);
  }
  return { viz: [...viz], orders: [...orders] };
}
export async function specsFor(
  files: StoredFile[],
  // place_photo: the specs whose order event names one of these ids as its emptied place photo, each returned with
  // visualization_url set to that id, so oldPictures keeps the photo as long as the spec's own picture
  fetch: (by: "visualization_url" | "place_photo" | "id", ids: string[]) => Promise<SpecRef[] | null>,
  batch = 100, // ids per in(): 100 uuids keep the URL near 4 KB, well under gateway limits
): Promise<SpecRef[] | null> {
  const { viz, orders } = idsInNames(files), out: SpecRef[] = [];
  for (const [by, ids] of [["visualization_url", viz], ["place_photo", viz], ["id", orders]] as const) {
    for (let i = 0; i < ids.length; i += batch) {
      const got = await fetch(by, ids.slice(i, i + batch));
      if (!got) return null;
      out.push(...got);
    }
  }
  return out;
}
