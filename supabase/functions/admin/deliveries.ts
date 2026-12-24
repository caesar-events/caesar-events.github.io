// Launch-day checks on spec delivery for the problems report (healthReport in index.ts, read by tools/monitor.mjs).
// Pure helpers: the report reads the rows, these decide what is still a problem.

// Resend's names for "the plan's sending limit is used up" (the free plan: 100 a day, 3,000 a month). Retrying won't help.
export const QUOTA_NAMES = ["daily_quota_exceeded", "monthly_quota_exceeded"];
// Failures that no retry can fix and that aren't a fault: the customer left no email, or the test copy kept a mail
// to an address not on its test list. They stay in failed_deliveries but are never "undelivered".
const NOT_A_FAULT = /^(no customer email|test server:)/;

type Row = { order_id: unknown; channel: unknown; detail?: unknown };

// Failed rows minus the ones a later try (the stuck sweep, send-again in the back office) delivered: what the rep or
// customer really never got. Counted per order and channel, so three failed tries of one spec are one spec.
export function undelivered(failed: Row[], delivered: Row[]) {
  const ok = new Set(delivered.map((r) => String(r.order_id) + "|" + String(r.channel)));
  const pairs = new Map<string, string>();
  let quota = 0;
  for (const r of failed) {
    const detail = String(r.detail ?? "");
    if (QUOTA_NAMES.some((q) => detail.includes(q))) quota++;
    if (NOT_A_FAULT.test(detail)) continue;
    const k = String(r.order_id) + "|" + String(r.channel);
    if (!ok.has(k)) pairs.set(k, String(r.channel));
  }
  const by_channel: Record<string, number> = {};
  for (const c of pairs.values()) by_channel[c] = (by_channel[c] || 0) + 1;
  return { count: pairs.size, by_channel, quota };
}

// The Resend message id that deliver.ts logs on a good send ("sent <id>"); "" when there is none.
export const sentId = (detail: unknown) => {
  const m = /^sent ([0-9a-zA-Z-]{8,64})$/.exec(String(detail ?? "").trim());
  return m ? m[1] : "";
};

export const BOUNCE_CHECKS = 5; // newest rep mails looked up per report (Resend allows about 2 calls a second)
export const BOUNCE_WAIT_MS = 550;

// Did the rep's mailbox take the newest rep mails? Resend accepts a mail and only later learns that the address
// bounced it (wrong address, full mailbox) or marked it as spam, so a "sent" row alone can't show that. Looks each id up
// (GET /emails/{id}, read-only) and counts the last event. Never throws: a lookup that fails is counted as unknown.
export async function bounceCheck(ids: string[], key: string, get: typeof fetch, wait = (ms: number) => new Promise((r) => setTimeout(r, ms))) {
  if (!key) return null;
  const out = { checked: 0, bounced: 0, delayed: 0, unknown: 0 };
  for (const [i, id] of ids.slice(0, BOUNCE_CHECKS).entries()) {
    if (i) await wait(BOUNCE_WAIT_MS);
    try {
      const r = await get(`https://api.resend.com/emails/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5000) });
      if (!r.ok) { out.unknown++; continue; }
      const ev = String(((await r.json()) as Record<string, unknown>)?.last_event || "");
      out.checked++;
      if (ev === "bounced" || ev === "complained") out.bounced++;
      else if (ev === "delivery_delayed") out.delayed++;
    } catch { out.unknown++; }
  }
  return out;
}

// (24.12) Specs saved but never tried: no delivery row of any kind, older than minAge (younger ones may still be on
// their way). The run stopped between saving and mailing (a timeout, a crash). The stuck sweep only looks at failed
// tries, and it doesn't guess here: the mail may have gone out with only its log row lost, so a second mail could be
// a duplicate. The monitor alerts, and someone looks at the rep desk and uses "send again" if the rep has nothing.
export function neverTried(specs: { id: unknown; created_at: unknown }[], logged: { order_id: unknown }[], now: number, minAge = 10 * 60e3) {
  const seen = new Set(logged.map((r) => String(r.order_id)));
  const ids = specs.filter((o) => { const at = Date.parse(String(o.created_at ?? "")); return at > 0 && now - at >= minAge && !seen.has(String(o.id)); }).map((o) => String(o.id));
  return { count: ids.length };
}
