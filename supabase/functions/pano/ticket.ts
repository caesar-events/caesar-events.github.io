// The sign-up ticket, checked the same way in every function (api, visualize, pano, advise). Spec: caesar/ticket.md.
// New:  v2.<uid>.<exp>.<sig>   exp = seconds since 1970, 90 days after issue; sig = first 40 hex of HMAC-SHA256(key, "user2:<uid>:<exp>").
// Old:  <uid>.<sig>            sig = first 40 hex of HMAC-SHA256(key, "user:<uid>"); accepted only until 1.3.2027.
// The key (the service-role key) is passed in, so this file has no Deno-only code and the tests can run it in Node.
// This file is the same in supabase/functions/visualize and supabase/functions/pano (a test checks they stay identical).
export const OLD_TICKETS_UNTIL = Date.parse("2027-03-01T00:00:00Z");
export const TICKET_DAYS = 90;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
async function mac(key: string, text: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(text)))).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}
// compares two strings in the same time whatever they hold, so the signature can't be guessed one letter at a time
export function same(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
export async function makeTicket(key: string, uid: string, now = Date.now()) {
  const exp = Math.floor(now / 1000) + TICKET_DAYS * 86400;
  return `v2.${uid}.${exp}.${await mac(key, "user2:" + uid + ":" + exp)}`;
}
// the customer's id when the ticket is good, otherwise null
export async function whoIs(key: string, t: unknown, now = Date.now()): Promise<string | null> {
  if (!key || typeof t !== "string" || t.length > 120) return null;
  const p = t.split(".");
  if (p.length === 4 && p[0] === "v2") {
    const [, uid, exp, sig] = p;
    if (!UUID_RE.test(uid) || !/^\d{9,11}$/.test(exp) || !/^[0-9a-f]{40}$/.test(sig)) return null;
    const e = Number(exp) * 1000;
    if (e <= now || e > now + (TICKET_DAYS + 1) * 86400_000) return null; // expired, or further ahead than we ever issue
    return same(await mac(key, "user2:" + uid + ":" + exp), sig) ? uid : null;
  }
  if (p.length === 2 && now < OLD_TICKETS_UNTIL) { // old format, so customers who signed up before launch stay signed in until 1.3.2027
    const [uid, sig] = p;
    if (!UUID_RE.test(uid) || !/^[0-9a-f]{40}$/.test(sig)) return null;
    return same(await mac(key, "user:" + uid), sig) ? uid : null;
  }
  return null;
}
