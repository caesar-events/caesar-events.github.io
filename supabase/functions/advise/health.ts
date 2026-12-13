// Health check for the launch-day monitor (docs/monitoring.md). GET <function>?health=1 answers whether the database
// answers and which of the function's settings are set: yes or no, never a value. It calls no paid service, so
// tools/monitor.mjs can ask every few minutes. The same file sits in every function folder (tests/health.test.mts
// checks the copies match); change them together.
type Store = { from: (t: string) => { select: (c: string, o: { head: boolean }) => { limit: (n: number) => PromiseLike<{ error: unknown }> } } };

export const isHealth = (req: Request) => req.method === "GET" && new URL(req.url).searchParams.has("health");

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
