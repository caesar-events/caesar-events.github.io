// The sign-up code mail (join, step 1), sent like the spec mails: one more try when the mail service is busy or briefly
// down, and an answer that says whose problem it is (spec's delivery drill, 14.12). Before this, one refused or slow try
// told the customer to check their address even when Resend was down or the mail plan's daily limit was used up, and
// nothing reached the monitor, so sign-ups could stop for a whole day without anyone knowing.
import { errName, QUOTA_NAMES, retryWait, shortReason } from "./deliver.ts";

// address: Resend refused this address (the customer can fix it). quota: the mail plan's day or month limit.
// key: the mail service refused our key or our sender (our setup). busy: Resend down, slow or rate-limiting after the retry.
export type CodeMailWhy = "address" | "quota" | "key" | "busy";
export const CODE_MAIL_WHY: readonly CodeMailWhy[] = ["address", "quota", "key", "busy"];
// Time for each try. The phone waits for this answer on the sign-up screen, so two tries stay under about 16 seconds.
export const CODE_TRY_MS = [8000, 6000];

type Deps = { fetch: typeof fetch; sleep?: (ms: number) => Promise<unknown> };

// idem: one key per sign-up request, so a first try that reached Resend before it timed out is not mailed again.
export async function sendCodeMail(d: Deps, key: string, mail: Record<string, unknown>, idem: string): Promise<{ ok: true } | { ok: false; why: CodeMailWhy; detail: string }> {
  if (!key) return { ok: false, why: "key", detail: "not configured: RESEND_API_KEY" };
  for (let attempt = 1; attempt <= 2; attempt++) {
    let res: Response | null = null, detail = "";
    try {
      const r = await d.fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "Idempotency-Key": idem },
        body: JSON.stringify(mail),
        signal: AbortSignal.timeout(CODE_TRY_MS[attempt - 1]),
      });
      res = r;
      if (r.ok) { await r.body?.cancel().catch(() => {}); return { ok: true }; }
      const why = shortReason(await r.text().catch(() => "")); // the name only: the full text can repeat the address
      detail = `refused ${r.status}` + (why ? " " + why : "");
      if (QUOTA_NAMES.includes(why)) return { ok: false, why: "quota", detail };
      if (r.status === 401 || r.status === 403) return { ok: false, why: "key", detail };
      // 409: this request's key is already being sent or was sent; the customer's next try makes a new key
      if (r.status === 409) return { ok: false, why: "busy", detail };
      if (r.status !== 429 && r.status < 500) return { ok: false, why: "address", detail }; // 400/422: the address or the mail
      if (attempt === 2) return { ok: false, why: "busy", detail };
    } catch (e) {
      detail = "failed: " + errName(e);
      if (attempt === 2) return { ok: false, why: "busy", detail };
    }
    await (d.sleep || ((ms) => new Promise((r) => setTimeout(r, ms))))(retryWait(res));
  }
  return { ok: false, why: "busy", detail: "failed" };
}
