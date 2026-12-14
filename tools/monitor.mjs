// Launch-day monitor (docs/monitoring.md). Read-only: it asks each function's health check and, with the admin code,
// the back office's health_report for the last hour. It sends nothing to customers and writes nothing.
//   node tools/monitor.mjs next          the test copies (api-next, advise-next, visualize-next, pano-next, admin-next)
//   node tools/monitor.mjs live          the live functions
// Env: ADMIN_CODE (optional; without it only the health checks run), MONITOR_HOURS (default 1),
//      MONITOR_MAX_ERRORS (screen errors per window before it fails, default 10), MONITOR_MAX_FN_ERRORS (server errors, default 5), MONITOR_SOFT=1 (report, never fail).
//      Cost watch (tools/cost-watch.mjs): MONITOR_COST_EVERY_HOURS (1 in launch week, then 24), MONITOR_COST_NOW=1, MONITOR_MAX_* alert lines.
// Exit code 1 when a function is unhealthy, a spec failed to reach the rep, the customer or the CRM, or the screens
// reported more errors than allowed. The scheduled workflow (.github/workflows/monitor.yml) turns that into an alert.
import { execFileSync } from "node:child_process";
import { costDue, costLine, costProblems } from "./cost-watch.mjs";

const target = process.argv[2] === "live" ? "live" : process.argv[2] === "next" ? "next" : "";
if (!target) { console.log("usage: node tools/monitor.mjs next|live"); process.exit(2); }
const BASE = process.env.MONITOR_FUNCTIONS || "https://kizbawgcjjyhyvwvudgg.supabase.co/functions/v1";
const name = (f) => (target === "next" ? f + "-next" : f);
const HOURS = Number(process.env.MONITOR_HOURS) || 1;
const MAX_ERRORS = Number(process.env.MONITOR_MAX_ERRORS) || 10;
const MAX_FN_ERRORS = Number(process.env.MONITOR_MAX_FN_ERRORS) || 5; // the functions' own failures (health.ts fnError) per window
const SOFT = process.env.MONITOR_SOFT === "1";

// behind a proxy (as on Claude's cloud machines) Node's fetch can't connect; curl can
async function ask(url, init = {}) {
  const t = Date.now();
  if (process.env.HTTPS_PROXY) {
    const args = ["-s", "-m", "20", "-w", "\n%{http_code}", "-X", init.method || "GET", url];
    for (const [k, v] of Object.entries(init.headers || {})) args.push("-H", `${k}: ${v}`);
    if (init.body) args.push("--data-raw", init.body);
    try {
      const out = execFileSync("curl", args, { encoding: "utf8" }), i = out.lastIndexOf("\n");
      return { status: Number(out.slice(i + 1)), text: out.slice(0, i), ms: Date.now() - t };
    } catch (e) { return { status: 0, text: String(e.message || e), ms: Date.now() - t }; }
  }
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(20000) });
    return { status: r.status, text: await r.text(), ms: Date.now() - t };
  } catch (e) { return { status: 0, text: String(e.message || e), ms: Date.now() - t }; }
}
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };

let bad = 0;
const fail = (line) => { bad++; console.log("FAIL " + line); };
console.log(`monitor ${target} ${new Date().toISOString()}`);

for (const f of ["api", "advise", "visualize", "pano", "admin"]) {
  const r = await ask(`${BASE}/${name(f)}?health=1`), d = parse(r.text);
  if (r.status === 200 && d && d.ok === true && d.fn) { console.log(`ok   ${name(f)}: database ${d.ms} ms, answer ${r.ms} ms`); continue; }
  if (r.status === 200 && d && !("fn" in d)) { fail(`${name(f)}: answers, but has no health check yet (deploy this commit to it)`); continue; }
  if (d && d.fn) { fail(`${name(f)}: ${d.db ? "" : "database not answering; "}${d.missing?.length ? "missing settings: " + d.missing.join(", ") : ""}`.replace(/; $/, "")); continue; }
  fail(`${name(f)}: ${r.status ? "HTTP " + r.status : "no answer"} after ${r.ms} ms`);
}

const code = process.env.ADMIN_CODE || "";
if (!code) console.log(`skip problems report: no ADMIN_CODE (only the health checks ran)`);
else {
  const r = await ask(`${BASE}/${name("admin")}`, { method: "POST", headers: { "content-type": "application/json", "x-admin-code": code }, body: JSON.stringify({ action: "health_report", hours: HOURS }) });
  const d = parse(r.text);
  if (r.status !== 200 || !d || !d.ok) fail(`problems report: HTTP ${r.status}${d?.error ? " (" + d.error + ")" : ""}`);
  else {
    const e = d.client_errors, fd = d.failed_deliveries, se = d.server_errors;
    console.log(`last ${d.hours} h: ${d.specs ?? "?"} specs (last ${d.last_spec_at || "none"}), ${e ? e.count : "?"} screen errors, ${se ? se.count : "?"} server errors${se?.busy ? ` (+${se.busy} busy model)` : ""}, ${fd ? fd.count : "?"} failed deliveries`);
    for (const x of se?.top || []) console.log(`     ${String(x.n).padStart(3)}x server ${x.fn} ${x.w}${x.busy ? " (busy)" : ""}: ${x.m}`);
    for (const x of e?.top || []) console.log(`     ${String(x.n).padStart(3)}x ${x.k} ${x.m}${x.w ? " @ " + x.w : ""}${x.s ? " [" + x.s + "]" : ""}`);
    if (fd && fd.count) fail(`specs that didn't arrive: ${Object.entries(fd.by_channel).map(([c, n]) => `${c} ${n}`).join(", ")} (back office: deliveries, send again)`);
    if (e && e.count > MAX_ERRORS) fail(`${e.count} screen errors in ${d.hours} h (more than ${MAX_ERRORS})`);
    if (se && se.count > MAX_FN_ERRORS) fail(`${se.count} server errors in ${d.hours} h (more than ${MAX_FN_ERRORS})`);
    if (!e || !fd) fail("problems report: a table couldn't be read");
    // the cost watch (tools/cost-watch.mjs): counts always shown, judged hourly in launch week (MONITOR_COST_EVERY_HOURS)
    console.log(costLine(d.usage));
    if (costDue(process.env)) for (const p of costProblems(d.usage, process.env)) fail(p);
    else console.log("cost lines not judged in this run (next due hour)");
  }
}
console.log(bad ? `${bad} problem(s)` : "all healthy");
process.exit(bad && !SOFT ? 1 : 0);
