// Step 0 of launch day: what the launch needs, by NAME only, and whether each is there yet. Read-only.
//   sh tools/launch/preflight.sh --list     the list of names it checks, with the launch step that needs each; no request
//   sh tools/launch/preflight.sh            reads the live project and the repo, and says present or missing for each
// It prints names and present/missing, never a value: the function secrets are read with the Supabase Management API
// (which gives only digests; the digests are compared here for two "must not be" checks and never printed), the GitHub
// secrets and variables with `gh api ... --jq '.[].name'` so their values never reach this script, and the database with
// one fixed SELECT on the catalog (to_regclass and friends). It sends no other request and changes nothing.
// Needs for the full check: SUPABASE_ACCESS_TOKEN, gh (logged in, with admin on the repo to list secrets), a computer
// that reaches supabase.com. tools/launch/launch.mjs runs it as step 0 (in a dry run, only --list).
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const REF = "kizbawgcjjyhyvwvudgg";
export const REPO = "caesar-events/caesar-events.github.io";
const sha256 = (s) => createHash("sha256").update(s).digest("hex");

// need: "before" = must be there before step 1 (missing stops the launch); "step:<id>" = a launch step makes it, so
// missing now is expected; "later" = needed after launch day (missing is a note); "optional" = only if chosen.
// A "bad" value is one the item must not have; its digest is compared, the value is never printed.
const FN_SECRETS = [
  { name: "SUPABASE_URL", need: "before", why: "every function" },
  { name: "SUPABASE_SERVICE_ROLE_KEY", need: "before", why: "every function" },
  { name: "GEMINI_API_KEY", need: "before", why: "pictures and chat" },
  { name: "RESEND_API_KEY", need: "before", why: "sign-up codes and spec mails" },
  { name: "ADMIN_CODE", need: "before", why: "the back office; step secrets replaces it" },
  { name: "LEADS_EXPORT_STAFF", need: "later", why: "off stops the staff code's lead files (both codes may download by default, Noam 29.12)" },
  { name: "STAFF_CODE", need: "later", why: "Caesar's staff code for the back office: orders and catalog, no costs (Noam 29.12); without it only ADMIN_CODE opens it; 24 characters or more, never the same as ADMIN_CODE, or it never opens and health says staff_code false (weak)" },
  { name: "MAIL_FROM", need: "step:secrets", why: "Caesar's sender address" },
  { name: "REP_EMAIL", need: "step:secrets", why: "the rep's address" },
  { name: "RESEND_API_KEY_NEXT", need: "optional", why: "the test copy's own mail key; missing means api-next mails with the live key, so make the new live key (key rotation R4) without the domain limit, or set this first" },
  { name: "GEMINI_IMAGE_MODEL", need: "optional", why: "only if the image model changes, in step model" },
  { name: "CRM_WEBHOOK_URL", need: "optional", why: "only with a CRM" },
  { name: "CRM_WEBHOOK_KEY", need: "optional", why: "only with a CRM" },
  { name: "CUSTOMER_KEEP_MONTHS", need: "later", why: "the deletion job, before CUSTOMER_EXPIRE=on; Caesar names the period (Q34)" },
  { name: "TURNSTILE_SECRET", need: "later", why: "the human check; the site key goes in the page first", ifCode: true },
  { name: "CORS_ORIGINS", need: "later", why: "only our own sites may call the functions from a browser (go-live security checklist item 2); unset means any site", ifFile: "supabase/functions/api/cors.ts" },
  { name: "TICKET_SECRET", need: "later", why: "its own key for sign-up tickets, so they can be cancelled without the service key (checklist item 11); unset means the service key signs them", ifFile: "supabase/functions/api/ticketkeys.ts" },
  { name: "VISUALIZE_PROVIDER", need: "optional", why: "must never be mock on live: mock returns the customer's own photo", bad: ["mock"] },
  { name: "PICTURES_PER_DAY", need: "optional", why: "pause switch; unset is normal", bad: ["0"], ifCode: true },
  { name: "CHAT_PER_DAY", need: "optional", why: "pause switch; unset is normal", bad: ["0"], ifCode: true },
  { name: "SEAT_CHECK", need: "optional", why: "seat check in the picture" },
  { name: "SITE_CHAIR", need: "optional", why: "\"off\" draws the app's own chair in place of a chair model chosen from Caesar's site (SITE_CHAIR_NEXT on the test copy); unset, the site chair is drawn (coordinator 31.12)" },
  { name: "CHAIRS_FIX", need: "optional", why: "\"on\" turns on the one automatic chairs correction of a new picture (CHAIRS_FIX_NEXT on the test copy); unset, it is off (live walk 31.12)" },
  { name: "FLOOR_CHECK", need: "optional", why: "the photo check; the launch's photo-check step turns it on" },
  { name: "CLEAR_SKIP", need: "optional", why: "\"on\" skips emptying a photo whose floor the photo check reads as already clear (CLEAR_SKIP_NEXT on the test copy); unset, every photo is emptied as before" },
  { name: "GUIDE_NEXT", need: "optional", why: "test copy only: \"off\" switches the guide method off there (it is on by default on the test copy; live is off in code)" },
  { name: "GEMINI_IMAGE_SIZE", need: "optional", why: "picture size" },
  { name: "GEMINI_TEXT_MODEL", need: "optional", why: "chat model" },
];
const GH_SECRETS = [
  { name: "MONITOR_ADMIN_CODE", need: "step:monitoring", why: "the 15-minute monitor and the deletion job" },
  { name: "BACKUP_KEY", need: "step:backup", why: "our free backup; not needed with Supabase Pro" },
  { name: "SUPABASE_SERVICE_ROLE_KEY", need: "step:backup", why: "our free backup; not needed with Supabase Pro" },
];
const GH_VARS = [
  { name: "MONITOR_TARGET", need: "optional", why: "monitor target; unset means live" },
  { name: "BACKUP_SUPABASE_URL", need: "optional", why: "backup project; unset means the live one" },
  { name: "MONITOR_COST_EVERY_HOURS", need: "optional", why: "cost watch every N hours; unset means every hour", ifFile: "tools/cost-watch.mjs" },
  { name: "CUSTOMER_EXPIRE", need: "later", why: "the deletion job: count first, then on, after CUSTOMER_KEEP_MONTHS" },
  { name: "MONITOR_SWEEP", need: "later", why: "the monitor re-sends stuck rep mails (on), after the api has admin_sweep; runbook switches table" },
];
// database objects, each with the migration or step that makes it
const DB = [
  { name: "deletion_log", key: "deletion_log", need: "step:deletion-log", why: "20261214_deletion_log.sql, before the admin deploy", ifFile: "supabase/migrations/20261214_deletion_log.sql" },
  { name: "spec_resends (#602)", key: "spec_resends", need: "step:deletion-log", why: "20261214_spec_resends.sql, the send-again claim; the api works without it", ifFile: "supabase/migrations/20261214_spec_resends.sql" },
  { name: "events_name_at_idx (#317)", key: "events_index", need: "step:monitoring", why: "20261213_monitoring.sql" },
  { name: "visualizations_pano_pending_uq", key: "pano_index", need: "step:pano-index", why: "20261213_pano_pending_unique.sql" },
  { name: "order_followups", key: "followups", need: "optional", why: "20261212_order_followups.sql, only with decision 6" },
  { name: "retention_sweep()", key: "retention_fn", need: "step:cleanup", why: "20261213_retention.sql part 1" },
  { name: "retention-sweep schedule", key: "retention_job", need: "step:cleanup", why: "20261213_retention.sql part 2" },
];
// the one query: catalog lookups only. An index made "concurrently" can be left invalid, so validity counts.
export const DB_QUERY = `select
  to_regclass('public.deletion_log') is not null as deletion_log,
  to_regclass('public.spec_resends') is not null as spec_resends,
  coalesce((select indisvalid from pg_catalog.pg_index where indexrelid = to_regclass('public.events_name_at_idx')), false) as events_index,
  coalesce((select indisvalid from pg_catalog.pg_index where indexrelid = to_regclass('public.visualizations_pano_pending_uq')), false) as pano_index,
  to_regclass('public.order_followups') is not null as followups,
  to_regprocedure('public.retention_sweep()') is not null as retention_fn,
  to_regclass('cron.job') is not null as cron`;
export const CRON_QUERY = "select exists (select 1 from cron.job where jobname = 'retention-sweep') as retention_job";

// The env names the functions in this checkout read (Deno.env.get / env(...)), without the _NEXT test-copy twins.
export function codeEnvNames(root = ROOT) {
  const out = new Set();
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith(".ts")) {
        for (const line of readFileSync(p, "utf8").split("\n")) {
          if (!/Deno\.env\.get\(|\benv\(/.test(line)) continue;
          for (const m of line.matchAll(/"([A-Z][A-Z0-9_]{3,})"/g)) if (!m[1].endsWith("_NEXT")) out.add(m[1]);
        }
      }
    }
  };
  const fns = join(root, "supabase", "functions");
  if (existsSync(fns)) walk(fns);
  return out;
}

// The list this checkout needs: an item marked ifCode only if the code reads it, ifFile only if that file is here.
export function needs(root = ROOT) {
  const code = codeEnvNames(root);
  const keep = (x) => (!x.ifCode || code.has(x.name)) && (!x.ifFile || existsSync(join(root, x.ifFile)));
  const fn = FN_SECRETS.filter(keep);
  const known = new Set(FN_SECRETS.map((x) => x.name));
  const unlisted = [...code].filter((n) => !known.has(n)).sort();
  return { fn, ghSecrets: GH_SECRETS.filter(keep), ghVars: GH_VARS.filter(keep), db: DB.filter(keep), unlisted };
}

const NEED_TEXT = (need) => need === "before" ? "needed before the launch"
  : need.startsWith("step:") ? `made by step ${need.slice(5)}` : need === "later" ? "needed after launch day" : "only if chosen";

export function listLines(n = needs()) {
  const L = [];
  const sec = (title, items) => { L.push(title); for (const x of items) L.push(`     ${x.name}: ${NEED_TEXT(x.need)}. ${x.why}`); };
  sec("Function secrets on the live project (names only):", n.fn);
  sec("GitHub repo secrets (names only):", n.ghSecrets);
  sec("GitHub repo variables (names only):", n.ghVars);
  sec("Database objects:", n.db);
  L.push("Public sign-up setting: step signup turns it off");
  if (n.unlisted.length) L.push(`The functions also read: ${n.unlisted.join(", ")} (not in this list; check by hand whether launch needs them)`);
  return L;
}

// Reads the facts. deps.mgmt(method, path, body) is the Management API; deps.ghNames(path) runs gh api with a --jq that
// keeps only names. Only GETs and the two fixed SELECTs above are ever sent.
export async function readFacts(deps) {
  const f = { errors: [] };
  try {
    const list = await deps.mgmt("GET", "/secrets");
    f.fn = new Map((Array.isArray(list) ? list : []).map((s) => [String(s.name), typeof s.value === "string" ? s.value : ""]));
  } catch (e) { f.errors.push("could not read the function secrets: " + e.message); }
  try { f.ghSecrets = new Set(await deps.ghNames(`repos/${REPO}/actions/secrets?per_page=100`, ".secrets[].name")); }
  catch (e) { f.errors.push("could not read the GitHub secrets (gh needs admin on the repo): " + e.message); }
  try { f.ghVars = new Set(await deps.ghNames(`repos/${REPO}/actions/variables?per_page=30`, ".variables[].name")); }
  catch (e) { f.errors.push("could not read the GitHub variables: " + e.message); }
  try {
    const row = (await deps.mgmt("POST", "/database/query", { query: DB_QUERY }))?.[0] || {};
    f.db = { ...row, retention_job: false };
    if (row.cron) f.db.retention_job = !!(await deps.mgmt("POST", "/database/query", { query: CRON_QUERY }))?.[0]?.retention_job;
  } catch (e) { f.errors.push("could not read the database catalog: " + e.message); }
  try { const a = await deps.mgmt("GET", "/config/auth"); f.signupOff = !!a?.disable_signup; }
  catch (e) { f.errors.push("could not read the sign-up setting: " + e.message); }
  return f;
}

// Turns the facts into lines. Returns { lines: [[kind, text]], fails }. kind: ok | FAIL | note.
export function judge(n, f) {
  const lines = [];
  const say = (kind, text) => lines.push([kind, text]);
  for (const e of f.errors) say("FAIL", e);
  const one = (label, x, present) => {
    if (present) return say("ok", `${x.name} (${label}): present${x.need.startsWith("step:") ? `, step ${x.need.slice(5)} will set it` : ""}`);
    if (x.need === "before") return say("FAIL", `${x.name} (${label}): missing, ${NEED_TEXT(x.need)}. ${x.why}`);
    say("note", `${x.name} (${label}): not there yet, ${NEED_TEXT(x.need)}. ${x.why}`);
  };
  if (f.fn) for (const x of n.fn) {
    const have = f.fn.has(x.name);
    if (have && x.bad) {
      const d = f.fn.get(x.name);
      if (x.bad.some((v) => d === sha256(v))) { say("FAIL", `${x.name} (function secret): set to a value it must not have on live. ${x.why}`); continue; }
      say("note", `${x.name} (function secret): set, value not shown. ${x.why}`);
      continue;
    }
    if (!have && x.need === "optional") continue; // unset optional: nothing to say
    one("function secret", x, have);
  }
  if (f.ghSecrets) for (const x of n.ghSecrets) one("GitHub secret", x, f.ghSecrets.has(x.name));
  if (f.ghVars) for (const x of n.ghVars) { if (!f.ghVars.has(x.name) && x.need === "optional") continue; one("GitHub variable", x, f.ghVars.has(x.name)); }
  if (f.db) for (const x of n.db) one("database", x, !!f.db[x.key]);
  if (f.signupOff !== undefined) say(f.signupOff ? "ok" : "note", f.signupOff ? "public sign-up is off" : "public sign-up is on (step signup turns it off)");
  for (const u of n.unlisted) say("note", `the functions read ${u}, which this list doesn't know: check by hand whether launch needs it`);
  return { lines, fails: lines.filter(([k]) => k === "FAIL").length };
}

// the real reads, for the command line and launch.mjs
export function liveDeps(token = process.env.SUPABASE_ACCESS_TOKEN) {
  return {
    async mgmt(method, path, body) {
      if (!(method === "GET" || (method === "POST" && path === "/database/query" && (body?.query === DB_QUERY || body?.query === CRON_QUERY)))) throw new Error("internal: preflight only reads");
      const r = await fetch(`https://api.supabase.com/v1/projects/${REF}${path}`, {
        method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body == null ? undefined : JSON.stringify(body),
      });
      const text = await r.text();
      if (!r.ok) throw new Error(`${method} ${path}: ${r.status}`); // the body is not printed: it could echo something
      return text ? JSON.parse(text) : null;
    },
    async ghNames(path, jq) {
      const out = execFileSync("gh", ["api", path, "--jq", jq], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      return out.split("\n").map((s) => s.trim()).filter(Boolean);
    },
  };
}

// Made-up answers for a dry run (launch.mjs --dry-run): the morning of launch day as it should be. Every function secret
// needed before the launch is there, nothing a launch step makes exists yet, no GitHub names, public sign-up on. Nothing is
// read or sent; it only walks the same judging as the real run, so an item filed under the wrong need shows up as a FAIL
// in the dry run, not on the day (code review 14.12: deletion_log was "before" with no step to make it).
export function sampleDeps(root = ROOT) {
  const n = needs(root);
  return {
    async mgmt(method, path, body) {
      if (method === "GET" && path === "/secrets") return n.fn.filter((x) => x.need === "before").map((x) => ({ name: x.name, value: "sample-digest" }));
      if (method === "GET" && path === "/config/auth") return { disable_signup: false };
      if (method === "POST" && body?.query === DB_QUERY) return [Object.fromEntries(n.db.map((x) => [x.key, false]).concat([["cron", true]]))];
      if (method === "POST" && body?.query === CRON_QUERY) return [{ retention_job: false }];
      throw new Error("internal: sample preflight got " + method + " " + path);
    },
    async ghNames() { return []; },
  };
}

export async function check(deps = liveDeps(), root = ROOT) {
  const n = needs(root);
  return judge(n, await readFacts(deps));
}

const main = async () => {
  const argv = process.argv.slice(2);
  if (argv.includes("--list")) { for (const l of listLines()) console.log(l); return; }
  if (!process.env.SUPABASE_ACCESS_TOKEN) { console.log("FAIL SUPABASE_ACCESS_TOKEN is not set (or use --list to see the names without reading anything)"); process.exit(1); }
  const { lines, fails } = await check();
  for (const [k, t] of lines) console.log(`${(k === "note" ? "" : k).padEnd(5)}${t}`);
  console.log(fails ? `\n${fails} item(s) stop the launch. Nothing was changed.` : "\nEverything needed before the launch is there. Nothing was changed.");
  process.exit(fails ? 1 : 0);
};
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.log("FAIL " + (e?.message || e)); process.exit(1); });
