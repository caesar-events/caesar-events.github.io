// tools/launch/preflight.mjs (launch step 0): lists every secret, repo variable and database object the launch needs by
// NAME, says present or missing, prints no value, and only reads (GETs and two fixed catalog SELECTs).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { needs, judge, readFacts, check, listLines, codeEnvNames, DB_QUERY, CRON_QUERY, liveDeps, sampleDeps } from "../tools/launch/preflight.mjs";

const sha = (s) => createHash("sha256").update(s).digest("hex");
let n = 0; const ok = (m) => { n++; void m; };

// 1. the list comes from this checkout: what the functions read decides the conditional items
const code = codeEnvNames();
for (const v of ["SUPABASE_URL", "GEMINI_API_KEY", "ADMIN_CODE"]) assert.ok(code.has(v), v);
assert.ok(![...code].some((v) => v.endsWith("_NEXT")), "test-copy twins are not launch needs");
const N = needs();
assert.deepEqual(N.fn.filter((x) => x.need === "before").map((x) => x.name), ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "GEMINI_API_KEY", "RESEND_API_KEY", "ADMIN_CODE"]);
assert.ok(N.ghSecrets.some((x) => x.name === "MONITOR_ADMIN_CODE" && x.need === "step:monitoring"));
assert.ok(N.db.some((x) => x.key === "events_index") && N.db.some((x) => x.key === "retention_job"));
for (const v of ["TURNSTILE_SECRET", "PICTURES_PER_DAY"]) assert.equal(N.fn.some((x) => x.name === v), code.has(v), `${v} listed only when the code reads it`);
assert.equal(N.db.some((x) => x.key === "deletion_log"), existsSync("supabase/migrations/20261214_deletion_log.sql"));
ok("list from the checkout");

// a checkout whose code reads the pause switch and the human check, and has the deletion-log migration
const fake = mkdtempSync(join(tmpdir(), "preflight-root-"));
mkdirSync(join(fake, "supabase/functions/api"), { recursive: true }); mkdirSync(join(fake, "supabase/migrations"), { recursive: true });
writeFileSync(join(fake, "supabase/functions/api/index.ts"), 'const a = Deno.env.get(NEXT ? "PICTURES_PER_DAY_NEXT" : "PICTURES_PER_DAY");\nconst b = env("TURNSTILE_SECRET") || "";\nconst c = Deno.env.get("SOMETHING_NEW");\nconst d = "NOT_ENV_HERE";\n');
writeFileSync(join(fake, "supabase/migrations/20261214_deletion_log.sql"), "-- sample\n");
const F = needs(fake);
assert.ok(F.fn.some((x) => x.name === "PICTURES_PER_DAY") && F.fn.some((x) => x.name === "TURNSTILE_SECRET") && F.db.some((x) => x.key === "deletion_log"));
assert.deepEqual(F.unlisted, ["SOMETHING_NEW"], "a name the code reads but the list lacks is reported");
assert.ok(listLines(F).some((l) => /SOMETHING_NEW/.test(l)));
ok("conditional items");

// 2. reading: only GETs and the two fixed SELECTs; values never in the output
const VALUES = { SUPABASE_URL: "https://x", SUPABASE_SERVICE_ROLE_KEY: "svc-secret-1", GEMINI_API_KEY: "gem-secret-2", ADMIN_CODE: "adm-secret-3", PICTURES_PER_DAY: "0", VISUALIZE_PROVIDER: "gemini" };
const calls = [];
const deps = (over = {}) => ({
  async mgmt(method, path, body) {
    calls.push([method, path, body?.query]);
    if (method === "GET" && path === "/secrets") return Object.entries(over.secrets || VALUES).map(([name, v]) => ({ name, value: sha(v) }));
    if (method === "POST" && body.query === DB_QUERY) return [{ deletion_log: false, events_index: true, pano_index: false, followups: false, retention_fn: true, cron: true }];
    if (method === "POST" && body.query === CRON_QUERY) return [{ retention_job: false }];
    if (method === "GET" && path === "/config/auth") return { disable_signup: false, smtp_pass: "auth-secret-4" };
    throw new Error("unexpected " + method + " " + path);
  },
  async ghNames(path, jq) { calls.push(["gh", path, jq]); return path.includes("secrets") ? ["BACKUP_KEY"] : ["CUSTOMER_EXPIRE"]; },
});
const r = await check(deps(), fake);
const text = r.lines.map(([k, t]) => k + " " + t).join("\n");
for (const v of ["svc-secret-1", "gem-secret-2", "adm-secret-3", "auth-secret-4", "https://x", ...Object.values(VALUES).map(sha)]) assert.ok(!text.includes(v), "a value or digest was printed: " + v);
assert.ok(calls.every(([m, p, q]) => m === "GET" || m === "gh" || (m === "POST" && p === "/database/query" && (q === DB_QUERY || q === CRON_QUERY))), "only reads");
assert.ok(calls.filter(([m]) => m === "gh").every(([, , jq]) => /\[\]\.name$/.test(jq)), "gh keeps only names");
assert.match(DB_QUERY, /^select/); assert.doesNotMatch(DB_QUERY + CRON_QUERY, /\b(insert|update|delete|drop|alter|create|grant|truncate)\b/i);
ok("read-only, no values");

// 3. the verdicts
const has = (kind, re) => r.lines.some(([k, t]) => k === kind && re.test(t));
assert.ok(has("FAIL", /^RESEND_API_KEY \(function secret\): missing, needed before the launch/), text);
assert.ok(has("FAIL", /^PICTURES_PER_DAY .*must not have on live/), "a pause switch at 0 stops the launch");
assert.ok(has("note", /^VISUALIZE_PROVIDER .*set, value not shown/), "a non-mock provider is a note");
assert.ok(has("note", /^MAIL_FROM .*not there yet, made by step secrets/));
assert.ok(has("ok", /^BACKUP_KEY \(GitHub secret\): present/));
assert.ok(has("note", /^MONITOR_ADMIN_CODE .*made by step monitoring/));
assert.ok(has("note", /^deletion_log \(database\): not there yet, made by step deletion-log/), "launch step deletion-log makes the table (code review 14.12)");
assert.ok(has("ok", /^events_name_at_idx/) && has("note", /^retention-sweep schedule/));
assert.ok(has("note", /public sign-up is on/));
assert.ok(has("note", /SOMETHING_NEW/));
assert.ok(!r.lines.some(([, t]) => /^GEMINI_IMAGE_MODEL/.test(t)), "an unset optional item says nothing");
assert.equal(r.fails, 2);
const mock = await check(deps({ secrets: { ...VALUES, PICTURES_PER_DAY: "100", VISUALIZE_PROVIDER: "mock", RESEND_API_KEY: "k" } }), fake);
assert.ok(mock.lines.some(([k, t]) => k === "FAIL" && /^VISUALIZE_PROVIDER/.test(t)), "mock on live stops the launch");
assert.ok(mock.lines.some(([k, t]) => k === "note" && /^PICTURES_PER_DAY .*set/.test(t)), "a lower cap is only a note");
ok("verdicts");

// 4. a read that fails is a FAIL, not a silent pass
const broken = { async mgmt() { throw new Error("401"); }, async ghNames() { throw new Error("no admin"); } };
const b = judge(N, await readFacts(broken));
assert.equal(b.fails, 5, b.lines.join("\n"));
assert.ok(b.lines.every(([k]) => k === "FAIL"));
ok("failed reads");

// 5. the live deps refuse anything but reads, before any request
await assert.rejects(liveDeps("t").mgmt("POST", "/secrets", [{ name: "X", value: "y" }]), /only reads/);
await assert.rejects(liveDeps("t").mgmt("POST", "/database/query", { query: "delete from x" }), /only reads/);
await assert.rejects(liveDeps("t").mgmt("DELETE", "/secrets"), /only reads/);
ok("live deps read only");

// 6. the command line: --list sends nothing and runs no gh; without a token it stops before any read
const tmp = mkdtempSync(join(tmpdir(), "preflight-bin-")), rec = join(tmp, "calls.txt");
for (const c of ["gh", "supabase", "curl"]) { writeFileSync(join(tmp, c), `#!/bin/sh\necho "${c} $*" >> "${rec}"\n`); chmodSync(join(tmp, c), 0o755); }
const env = { ...process.env, PATH: tmp + delimiter + process.env.PATH };
const l = spawnSync("sh", ["tools/launch/preflight.sh", "--list"], { env, encoding: "utf8" });
assert.equal(l.status, 0, l.stderr); assert.match(l.stdout, /MONITOR_ADMIN_CODE: made by step monitoring/); assert.match(l.stdout, /events_name_at_idx/);
const t = spawnSync("node", ["tools/launch/preflight.mjs"], { env: { ...env, SUPABASE_ACCESS_TOKEN: "" }, encoding: "utf8" });
assert.equal(t.status, 1); assert.match(t.stdout, /SUPABASE_ACCESS_TOKEN is not set/);
assert.ok(!existsSync(rec), "ran: " + (existsSync(rec) ? readFileSync(rec, "utf8") : ""));
ok("command line");

// the dry run's made-up launch morning: every item a launch step makes is missing, and none of them stops step 0
const smp = await check(sampleDeps(fake), fake);
assert.equal(smp.fails, 0, smp.lines.filter(([k]) => k === "FAIL").map(([, t]) => t).join("\n"));
assert.ok(smp.lines.some(([k, t]) => k === "note" && /^deletion_log .*made by step deletion-log/.test(t)));
ok("sample answers");

console.log(`launch preflight: ${n} checks passed (names only, read-only, missing before-launch items stop it)`);
