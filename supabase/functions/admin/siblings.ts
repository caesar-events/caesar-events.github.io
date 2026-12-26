// (26.12, the rep's first real day) the same customer can send a spec, change it and send again: the desk then has two cards,
// both "מחכה לטיפול", and the rep can call about the old one. Each card is told about its neighbours from the same customer
// (the same account) in the loaded list: the newest later spec ("newer") and the one just before ("older"), with whether
// it is for the same event date. Numbers and dates only; nothing else about the other spec.
export type Sib = { no: string; same_date: boolean };
export type SibRow = { id: unknown; user_id: unknown; created_at: unknown; event_date: unknown };
export const orderNo = (id: unknown) => "K-" + String(id).slice(0, 6).toUpperCase();

export function siblingsOf(rows: SibRow[]): Map<string, { newer?: Sib; older?: Sib }> {
  const byUser = new Map<string, SibRow[]>();
  for (const r of rows) {
    const u = String(r.user_id || "");
    if (!u) continue;
    const list = byUser.get(u) || [];
    list.push(r);
    byUser.set(u, list);
  }
  const out = new Map<string, { newer?: Sib; older?: Sib }>();
  for (const list of byUser.values()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))); // newest first
    sorted.forEach((r, i) => {
      const sib = (o: SibRow): Sib => ({ no: orderNo(o.id), same_date: !!r.event_date && String(o.event_date) === String(r.event_date) });
      out.set(String(r.id), { ...(i > 0 ? { newer: sib(sorted[0]) } : {}), ...(i < sorted.length - 1 ? { older: sib(sorted[i + 1]) } : {}) });
    });
  }
  return out;
}
