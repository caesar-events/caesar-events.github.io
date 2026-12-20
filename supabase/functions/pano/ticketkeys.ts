// Which key signs and checks the sign-up tickets (go-live security checklist item 11). Spec: caesar/ticket.md.
//   - TICKET_SECRET not set (today): the service-role key, as before.
//   - TICKET_SECRET set (32 characters or more): it signs every new ticket and checks them. Changing it signs every
//     customer out (they confirm their email with a code again, nothing chosen is lost) without touching the service key.
//   - TICKET_SECRET_PREV: a key whose tickets are still accepted (never used to sign), for a soft switch. The word
//     "service" means the service-role key, so the first switch to TICKET_SECRET can keep everyone signed in; delete
//     TICKET_SECRET_PREV later (tickets live 90 days) to finish it, or leave it out to sign everyone out at once.
// One file, copied into api, advise, pano and visualize (tests/shared-copies.test.mjs keeps them the same).
export const MIN_TICKET_SECRET = 32;
export function ticketKeys(service: string, get: (k: string) => string | undefined): { sign: string; check: string[] } {
  const own = (get("TICKET_SECRET") || "").trim();
  if (own.length < MIN_TICKET_SECRET) return { sign: service, check: [service] }; // unset, or too short to trust: as before
  const prevRaw = (get("TICKET_SECRET_PREV") || "").trim();
  const prev = prevRaw === "service" ? service : prevRaw;
  return { sign: own, check: prev && prev !== own ? [own, prev] : [own] };
}
// The customer's id from the first key that accepts the ticket, or null.
export async function firstWho(keys: string[], check: (key: string) => Promise<string | null>): Promise<string | null> {
  for (const k of keys) { if (!k) continue; const uid = await check(k); if (uid) return uid; }
  return null;
}
