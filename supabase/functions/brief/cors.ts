// Which websites may call this function from a browser (CORS; go-live security checklist item 2).
// The CORS_ORIGINS secret is a comma list of origins, e.g. "https://caesar-events.github.io,https://caesarevents.co.il".
//   - Not set (today): any site, exactly as before (the "*" each function already sends).
//   - Set: a browser page on any other site gets no Access-Control-Allow-Origin, so it can't send the JSON call (the browser's
//     check before the call fails) or read the answer. Our own pages are in the list.
//   - The test copies (a path with "-next") keep "*": the phone-test link runs from raw.githack.com.
//   - Calls with no Origin header (the monitor, curl, the launch tools) work either way; only browsers send Origin.
// One file, copied into each function folder (tests/shared-copies.test.mjs keeps the copies the same).
export function corsOrigin(req: Request, list: string | undefined): string | null {
  const allowed = String(list || "").split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean);
  if (!allowed.length || new URL(req.url).pathname.includes("-next")) return "*";
  const origin = req.headers.get("origin") || "";
  return origin && allowed.includes(origin) ? origin : null;
}

// Wraps a function's handler: when CORS_ORIGINS is set, the answer carries the caller's origin if it is on the list and
// no Access-Control-Allow-Origin otherwise, plus Vary: Origin so a cache never hands one site's answer to another.
export function withCors(handler: (req: Request) => Response | Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    const res = await handler(req);
    const allow = corsOrigin(req, Deno.env.get("CORS_ORIGINS"));
    if (allow === "*") return res;
    const headers = new Headers(res.headers);
    if (allow) headers.set("Access-Control-Allow-Origin", allow); else headers.delete("Access-Control-Allow-Origin");
    headers.append("Vary", "Origin");
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  };
}
