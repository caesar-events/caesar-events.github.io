// Human check on sign-up (Cloudflare Turnstile), code team 13.12. It stays OFF until the secret is set: with no
// TURNSTILE_SECRET the join request works exactly as before. How to switch it on (and off) is in security/README.md.
// The widget on the sign-up screen (security/human-check.js) gives a one-time token. join() sends it here before any
// code is written or mailed, and Cloudflare says whether a person solved it. A token works once and for 5 minutes.
export const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

// "ok": let the sign-up go on. "no": refuse it (403 human).
// A Cloudflare outage, or a wrong secret on our side, lets sign-ups through (logged), so a fault on our side or theirs
// never locks every customer out. The other caps (per address, per caller, per day) still hold then.
export async function humanCheck(secret: string, token: unknown, ip: string, fetcher: typeof fetch = fetch): Promise<"ok" | "no"> {
  if (!secret) return "ok"; // switched off
  if (typeof token !== "string" || !token || token.length > 2048) return "no";
  let d: { success?: boolean; action?: string; "error-codes"?: string[] } | null = null;
  try {
    // an IPv6 caller arrives as its /64 (callerNet), which is not an address, so remoteip is left out for it
    const r = await fetcher(SITEVERIFY, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, response: token, ...(ip && ip !== "unknown" && !ip.includes("/") ? { remoteip: ip } : {}) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) { console.error("human check: Cloudflare answered", r.status); return "ok"; }
    d = await r.json();
  } catch (e) { console.error("human check: Cloudflare not reachable", e instanceof Error ? e.name : "error"); return "ok"; }
  if (d?.success === true) return d.action && d.action !== "join" ? "no" : "ok"; // a token made for another page's action
  const codes = Array.isArray(d?.["error-codes"]) ? d!["error-codes"]! : [];
  if (codes.some((c) => c === "invalid-input-secret" || c === "missing-input-secret")) { console.error("human check: the secret is wrong; letting sign-ups through"); return "ok"; }
  return "no";
}
