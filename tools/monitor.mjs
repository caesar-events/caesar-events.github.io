// Launch-day monitor (docs/monitoring.md). It asks each function's health check and, with the admin code, the back
// office's health_report for the last hour. It sends nothing to customers. One opt-in exception (MONITOR_SWEEP=on, off by
// default): before the report it asks the api to re-send specs that never reached Caesar's rep (rep mail only, at most 3
// a run, tries at least 10 minutes old, paused for an hour after the mail plan's limit), so a quiet day doesn't leave a
// spec waiting for the next order. The test copy (api-next) never re-sends.
//   node tools/monitor.mjs next          the test copies (api-next, advise-next, visualize-next, pano-next, admin-next, place-check-next)
//   node tools/monitor.mjs live          the live functions
// Env: ADMIN_CODE (optional; without it only the health checks run), MONITOR_HOURS (default 1),
//      MONITOR_MAX_ERRORS (screen errors per window before it fails, default 10), MONITOR_MAX_FN_ERRORS (server errors, default 5), MONITOR_SOFT=1 (report, never fail).
//      MONITOR_SWEEP=on (with ADMIN_CODE): the stuck-spec sweep above.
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
async function ask(url, init = {}, secs = 20) {
  const t = Date.now();
  if (process.env.HTTPS_PROXY) {
    const args = ["-s", "-m", String(secs), "-w", "\n%{http_code}", "-X", init.method || "GET", url];
    for (const [k, v] of Object.entries(init.headers || {})) args.push("-H", `${k}: ${v}`);
    if (init.body) args.push("--data-raw", init.body);
    try {
      const out = execFileSync("curl", args, { encoding: "utf8" }), i = out.lastIndexOf("\n");
      return { status: Number(out.slice(i + 1)), text: out.slice(0, i), ms: Date.now() - t };
    } catch (e) { return { status: 0, text: String(e.message || e), ms: Date.now() - t }; }
  }
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(secs * 1000) });
    return { status: r.status, text: await r.text(), ms: Date.now() - t };
  } catch (e) { return { status: 0, text: String(e.message || e), ms: Date.now() - t }; }
}
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };

let bad = 0;
const fail = (line) => { bad++; console.log("FAIL " + line); };
console.log(`monitor ${target} ${new Date().toISOString()}`);

// place-check (the picture's place check, viz-scale/#897) is listed before its first deploy: until it is deployed it answers 404,
// which reads "not deployed yet" and fails nothing. Take it out of NOT_YET in the same PR as its first live deploy, so a
// later 404 is an alert like any other function's. Deploy it with verify_jwt off like the others (its own service-key check
// guards the POST): with verify_jwt on, the gateway answers this keyless health GET with 401 and the monitor goes red.
const NOT_YET = new Set(["place-check"]);
for (const f of ["api", "advise", "visualize", "pano", "admin", "place-check"]) {
  const r = await ask(`${BASE}/${name(f)}?health=1`), d = parse(r.text);
  if (NOT_YET.has(f) && r.status === 404) { console.log(`skip ${name(f)}: not deployed yet`); continue; }
  if (r.status === 200 && d && d.ok === true && d.fn) { console.log(`ok   ${name(f)}: database ${d.ms} ms, answer ${r.ms} ms`); continue; }
  if (r.status === 200 && d && !("fn" in d)) { fail(`${name(f)}: answers, but has no health check yet (deploy this commit to it)`); continue; }
  if (d && d.fn) { fail(`${name(f)}: ${d.db ? "" : "database not answering; "}${d.missing?.length ? "missing settings: " + d.missing.join(", ") : ""}`.replace(/; $/, "")); continue; }
  fail(`${name(f)}: ${r.status ? "HTTP " + r.status : "no answer"} after ${r.ms} ms`);
}

const code = process.env.ADMIN_CODE || "";
if (!code) console.log(`skip problems report: no ADMIN_CODE (only the health checks ran)`);
else {
  if (process.env.MONITOR_SWEEP === "on") {
    const w = await ask(`${BASE}/${name("api")}`, { method: "POST", headers: { "content-type": "application/json", "x-admin-code": code }, body: JSON.stringify({ action: "admin_sweep" }) }, 75); // up to 3 sends of ~18s each (review 14.12)
    const s = parse(w.text);
    if (w.status !== 200 || !s || !s.ok) fail(`stuck-spec sweep: HTTP ${w.status}${s?.error ? " (" + s.error + ")" : ""}`);
    else if (s.skipped) console.log(`     stuck-spec sweep skipped: ${s.skipped}`);
    else if (s.stuck) console.log(`     stuck-spec sweep: ${s.sent} of ${s.stuck} stuck spec(s) re-sent to the rep${s.stuck > 3 ? " (3 a run)" : ""}${s.left ? `; ${s.left} tried 6 times, left to "send again" in the back office` : ""}`);
  }
  const r = await ask(`${BASE}/${name("admin")}`, { method: "POST", headers: { "content-type": "application/json", "x-admin-code": code }, body: JSON.stringify({ action: "health_report", hours: HOURS }) });
  const d = parse(r.text);
  if (r.status !== 200 || !d || !d.ok) fail(`problems report: HTTP ${r.status}${d?.error ? " (" + d.error + ")" : ""}`);
  else {
    const e = d.client_errors, fd = d.failed_deliveries, se = d.server_errors;
    console.log(`last ${d.hours} h: ${d.specs ?? "?"} specs (last ${d.last_spec_at || "none"}), ${e ? e.count : "?"} screen errors, ${se ? se.count : "?"} server errors${se?.busy ? ` (+${se.busy} busy model)` : ""}, ${fd ? fd.count : "?"} failed deliveries`);
    for (const x of se?.top || []) console.log(`     ${String(x.n).padStart(3)}x server ${x.fn} ${x.w}${x.busy ? " (busy)" : ""}: ${x.m}`);
    for (const x of e?.top || []) console.log(`     ${String(x.n).padStart(3)}x ${x.k} ${x.m}${x.w ? " @ " + x.w : ""}${x.s ? " [" + x.s + "]" : ""}`);
    // undelivered: failed tries that no later try (the stuck sweep, send again) made good. An older admin without it: every failed try.
    const ud = d.undelivered, rb = d.rep_mail_bounces, list = (by) => Object.entries(by).map(([c, n]) => `${c} ${n}`).join(", ");
    if (ud) {
      if (ud.count) fail(`specs that never arrived: ${list(ud.by_channel)} (back office: deliveries, send again; the order is safe on the rep desk)`);
      else if (fd && fd.count) console.log(`     ${fd.count} failed tries, all sent later`);
      if (ud.quota) fail(`the mail plan's sending limit was reached ${ud.quota}x (Resend free plan: 100 a day, 3,000 a month): mails wait until it resets, or upgrade the plan`);
    } else if (fd && fd.count) fail(`specs that didn't arrive: ${list(fd.by_channel)} (back office: deliveries, send again)`);
    // (24.12) saved but never tried (the run stopped before mailing): nothing sends these by itself, so someone has to know
    if (d.never_tried && d.never_tried.count) fail(`${d.never_tried.count} spec(s) saved but never sent to the rep (the run stopped before mailing: check the rep desk, and use send again if the rep has nothing)`);
    // sign-up code mails (api codemail.ts): anything on our side means customers can't sign up right now
    const cm = d.code_mail;
    if (cm && cm.count) {
      const w = cm.by_why || {}, ours = (w.quota || 0) + (w.key || 0) + (w.busy || 0);
      if (w.quota) fail(`sign-up code mails hit the mail plan's limit ${w.quota}x (Resend free plan: 100 a day, 3,000 a month): new customers can't sign up until it resets, or upgrade the plan`);
      if (w.key) fail(`sign-up code mails refused our mail key or sender ${w.key}x: check RESEND_API_KEY and MAIL_FROM`);
      if (w.busy) fail(`sign-up code mails failed ${w.busy}x after a retry (mail service down or slow): customers were told to try again`);
      if (!ours) console.log(`     ${w.address || cm.count} sign-up code mail(s) refused for the address (customer typos)`);
    }
    if (rb && rb.bounced) fail(`${rb.bounced} of the last ${rb.checked} rep mails bounced or were marked as spam: check the rep address (REP_EMAIL) and the rep's spam folder`);
    if (rb && rb.delayed) console.log(`     ${rb.delayed} rep mail(s) delayed by the rep's mail server`);
    // a sending-only Resend key can't read mails back (401/403): say so, so a check that never ran doesn't read as clean
    if (rb && rb.unknown) console.log(`     ${rb.unknown} rep mail(s) not checked for bounces (Resend lookup failed, or the key can only send)`);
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
