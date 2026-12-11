// The sign-up ticket the app sends with every call (see caesar/ticket.md, owner: code+security team).
//  New: v2.<uid>.<exp>.<sig>, exp = issue time + 90 days in whole seconds, sig = HMAC("user2:" + uid + ":" + exp).
//  Old: <uid>.<sig>, sig = HMAC("user:" + uid); accepted only until 1.3.2027 so customers who signed up before launch
//  are not logged out on day one. This file only checks tickets; api issues them.
// Kept apart from index.ts so it can be tested without a server: the key is passed in.
import { same } from "./limit.ts";

export const OLD_TICKETS_UNTIL = Date.parse("2027-03-01T00:00:00Z");
export const TICKET_DAYS = 90;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function tickets(secret: string) {
  const mac = async (text: string) => {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)))).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
  };
  return {
    // Only for tests here; api makes the real ones.
    async make(uid: string, now = Date.now(), days = TICKET_DAYS) {
      const exp = Math.floor(now / 1000) + days * 86400;
      return `v2.${uid}.${exp}.${await mac("user2:" + uid + ":" + exp)}`;
    },
    async makeOld(uid: string) { return `${uid}.${await mac("user:" + uid)}`; },
    // The customer's id, or null when the ticket is not ours, is expired, or is an old one after 1.3.2027.
    async whoIs(t: unknown, now = Date.now()): Promise<string | null> {
      if (typeof t !== "string" || t.length > 120) return null;
      const p = t.split(".");
      if (p.length === 4 && p[0] === "v2") {
        const [, uid, exp, sig] = p;
        if (!UUID_RE.test(uid) || !/^\d{9,11}$/.test(exp) || !/^[0-9a-f]{40}$/.test(sig)) return null;
        const e = Number(exp) * 1000;
        if (e <= now || e > now + (TICKET_DAYS + 1) * 86400_000) return null; // expired, or further ahead than we ever issue
        return same(await mac("user2:" + uid + ":" + exp), sig) ? uid : null;
      }
      if (p.length === 2 && now < OLD_TICKETS_UNTIL) {
        const [uid, sig] = p;
        if (!UUID_RE.test(uid) || !/^[0-9a-f]{40}$/.test(sig)) return null;
        return same(await mac("user:" + uid), sig) ? uid : null;
      }
      return null;
    },
  };
}
