// Customers past the keeping period (privacy data map 13.12, the gap "no automatic end for accounts and specs").
// The privacy notice promises that a customer's specs, details and pictures are deleted a set time after their event.
// That time is one setting, the CUSTOMER_KEEP_MONTHS secret of the admin function. Caesar names it (CEO question 34);
// 24 months is only the placeholder.
//   - Without the secret, the job only counts (the back office or the nightly workflow asks with run=false). Nothing is deleted.
//   - With the secret set and run=true, it deletes up to EXPIRE_PER_RUN customers a call, each exactly as the back
//     office's "delete this customer" does (forget.ts eraseCustomer): pictures, events, specs, sign-up codes, account.
// A customer's last activity is the latest of: the date of any of their events, when they sent any spec, when they
// signed in last, and when the account was made. Someone who keeps using the app is never deleted, and a spec for an
// event that is still ahead keeps its customer until that event is the period past.
export const PLACEHOLDER_MONTHS = 24;
export const EXPIRE_PER_RUN = 50;
const MIN_MONTHS = 6, MAX_MONTHS = 120;

// The setting as a number of months, or null when it is not set (or not a sane number): then deleting is off.
export function keepMonths(v: string | undefined | null): number | null {
  if (v == null || !/^\s*\d{1,3}\s*$/.test(v)) return null;
  const n = Number(v);
  return n >= MIN_MONTHS && n <= MAX_MONTHS ? n : null;
}

export type Account = { id: string; created_at: string | null; last_sign_in_at?: string | null };
export type SpecDates = { user_id: string; event_date: string | null; created_at: string | null };

// The moment `months` months before `now` (calendar months, in UTC).
export function cutoff(now: number, months: number): number {
  const d = new Date(now);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.getTime();
}

// The accounts whose last activity is before the cutoff, oldest first. An account with no readable date at all is kept.
export function expiredCustomers(accounts: Account[], specs: SpecDates[], now: number, months: number): string[] {
  const last = new Map<string, number>();
  const see = (id: string, v: string | null | undefined) => {
    const t = v ? Date.parse(v) : NaN;
    if (Number.isFinite(t)) last.set(id, Math.max(last.get(id) ?? -Infinity, t));
  };
  for (const a of accounts) { see(a.id, a.created_at); see(a.id, a.last_sign_in_at); }
  for (const s of specs) { see(s.user_id, s.event_date); see(s.user_id, s.created_at); }
  const before = cutoff(now, months);
  return accounts
    .filter((a) => { const t = last.get(a.id); return t !== undefined && t < before; })
    .sort((a, b) => (last.get(a.id)! - last.get(b.id)!))
    .map((a) => a.id);
}
