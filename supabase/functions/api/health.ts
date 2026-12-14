// Health check for the launch-day monitor (docs/monitoring.md). GET <function>?health=1 answers whether the database
// answers and which of the function's settings are set: yes or no, never a value. It calls no paid service, so
// tools/monitor.mjs can ask every few minutes. The same file sits in every function folder (tests/health.test.mts
// checks the copies match); change them together.
type Store = { from: (t: string) => { select: (c: string, o: { head: boolean }) => { limit: (n: number) => PromiseLike<{ error: unknown }> } } };

export const isHealth = (req: Request) => req.method === "GET" && new URL(req.url).searchParams.has("health");
// A daily cap read from a secret that can only LOWER the cap written in code (caesar incident playbook, "pause"): unset,
// empty or anything but a whole number keeps the code's cap, and 0 pauses. A typo in the secret can never raise spending.
export const capOf = (code: number, raw: string | undefined | null): number => {
  const t = (raw ?? "").trim();
  return /^\d{1,9}$/.test(t) ? Math.min(code, Number(t)) : code;
};

// keys: each setting's name and whether it is set; need: the ones the function can't work without
export async function health(req: Request, store: Store, keys: Record<string, boolean>, need: string[], headers: Record<string, string>) {
  const t = Date.now();
  let db = false;
  try { db = !(await store.from("events").select("id", { head: true }).limit(1)).error; } catch { db = false; }
  const missing = need.filter((k) => !keys[k]);
  const ok = db && !missing.length;
  const fn = new URL(req.url).pathname.replace(/\/+$/, "").split("/").pop() || "";
  return new Response(JSON.stringify({ ok, fn, db, ms: Date.now() - t, keys, missing, at: new Date().toISOString() }), {
    status: ok ? 200 : 503,
    headers: { ...headers, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

// Server-side errors, kept after the function's own logs expire (docs/monitoring.md, part 1b). A failure the
// customer's phone can't see (a picture not stored, a delivery log not written, a model answer that fell back) is
// written as an "fn_error" usage event, or "fn_error_next" from a -next copy, so the back office's health_report and
// tools/monitor.mjs can count it. Only the function, the place in the code and the error's first words, with emails,
// long numbers and web addresses blanked: never a request body or anything the customer typed. At most 20 a minute
// from one running copy, and it never throws or delays the answer (the write is not awaited by callers that must not wait).
type Sink = { from: (t: string) => { insert: (row: Record<string, unknown>) => PromiseLike<{ error: unknown }> } };
let errWindow = 0, errCount = 0;
export const cleanErr = (v: unknown) =>
  String(v instanceof Error ? v.message || v.name : v ?? "").replace(/[^\s@'"<>]+@[^\s@'"<>]+/g, "@").replace(/\d{5,}/g, "#").replace(/https?:\/\/[^\s/]+/g, "").replace(/\s+/g, " ").trim().slice(0, 160);
// A provider that is overloaded (429, 503, 504, "overloaded", "exhausted", "unavailable") or a call of ours that ran out of
// time is marked busy: on a busy day the picture and chat models can be slow for an hour without anything being broken.
// The back office shows busy failures apart, and the monitor doesn't count them toward its limit.
export const BUSY = /\b(429|503|504)\b|overload|exhausted|unavailable|time ?out|timed out|aborted/i;
export async function fnError(req: Request | string, store: Sink, where: string, e: unknown) {
  try {
    const now = Date.now();
    if (now - errWindow > 60000) { errWindow = now; errCount = 0; }
    if (++errCount > 20) return;
    const path = typeof req === "string" ? req : new URL(req.url).pathname;
    const fn = path.replace(/\/+$/, "").split("/").pop() || "";
    const m = cleanErr(e);
    const r = await store.from("events").insert({ session: "-", name: fn.endsWith("-next") ? "fn_error_next" : "fn_error", source: "fn", props: { fn, w: cleanErr(where).slice(0, 60), m, ...(BUSY.test(m) ? { busy: true } : {}) } });
    if (r && r.error) console.error("fn_error not written", cleanErr((r.error as { message?: string }).message));
  } catch { /* reporting never breaks the function */ }
}
