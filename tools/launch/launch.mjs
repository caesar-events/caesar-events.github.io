// Launch day as one guided script: the go-live runbook (docs in tools/launch/README.md), step by step, in its fixed order.
//   node tools/launch/launch.mjs --dry-run --commit <launch sha> [--hour <go-live hour>]   walk every step, touch nothing
//   node tools/launch/launch.mjs --commit <launch sha> --hour 2027-01-01T10:00:00+02:00     the real launch
//   node tools/launch/launch.mjs --commit <sha> --from advise                               go on after a stop
//   node tools/launch/launch.mjs rollback <what> [--dry-run]                                 one step back (list: rollback help)
// It runs the checks and the safe local steps by itself, and stops before every live change (⛔) with one plain Hebrew
// line of what will happen, the rollback command, and "type yes". Any other answer stops it; --from goes on later.
// After each deploy it reads the function back (supabase functions download) and compares it with the source, then
// runs tools/smoke.sh for that function. A failed check stops the script and prints that step's rollback.
// Needs: Node 22+, the Supabase CLI (logged in), gh (logged in), SUPABASE_ACCESS_TOKEN, a computer that reaches
// supabase.co, and a clean checkout of the launch commit. Live secrets are sent with the Supabase Management API (never
// on a command line) and only their sha256 digests are written to the log. With --dry-run nothing is written, no
// command outside git and node runs, and no request leaves this computer.
import { createHash, randomBytes } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, appendFileSync, copyFileSync, rmSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { listLines, check as checkNeeds, liveDeps, sampleDeps } from "./preflight.mjs";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REF = "kizbawgcjjyhyvwvudgg";
const MGMT = `https://api.supabase.com/v1/projects/${REF}`;
const SITE = "https://caesar-events.github.io/";
const FN_URL = `https://${REF}.supabase.co/functions/v1`;
const FUNCTIONS = ["api", "visualize", "pano", "advise", "admin"];
// Live before the launch (read with list_edge_functions on 13.12; the saved rollback copies are these versions)
const LIVE_BEFORE = { api: 7, advise: 8, admin: 5, visualize: 27, pano: 3 };
// --live api=8 (26.12): after a step already went up another way (the live api was deployed through the connector at 11:20Z),
// the versions check expects that version instead. Numbers only, and only for the names above.
for (const kv of (process.argv.slice(2).includes("--live") ? process.argv[process.argv.indexOf("--live") + 1] || "" : "").split(",").filter(Boolean)) {
  const [k, v] = kv.split("=");
  if (!(k in LIVE_BEFORE) || !/^\d+$/.test(v || "")) { console.log(`--live takes name=version for ${Object.keys(LIVE_BEFORE).join(", ")}; got ${kv}`); process.exit(2); }
  LIVE_BEFORE[k] = Number(v);
}
const ROLLBACK_COPY = {
  api: ["rollback/api-v7/index.ts", "b9d7601b"], advise: ["rollback/advise-v8/index.ts", "21e13b5f"],
  admin: ["rollback/admin-v5/index.ts", "c31e8fd7"], visualize: ["live-limit-15/visualize/index.ts", "e2cb2000"],
  pano: ["live-limit-15/pano/index.ts", "39753f84"],
};
const SECRETS = ["MAIL_FROM", "REP_EMAIL", "ADMIN_CODE"];

// ---- arguments
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(n);
const opt = (n, d = "") => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : d; };
const DRY = flag("--dry-run");
const SKIP = new Set(); // --skip, filled in main
const CAESAR = opt("--caesar-dir", "/mnt/project-files/caesar");
const LOG_DIR = opt("--log-dir", join(homedir(), "caesar-launch"));
const PRODUCTS_MD = opt("--products", join(CAESAR, "products-sql-for-approval.md"));

// ---- output and the log (the log holds no secret value, only digests)
let logFile = "";
const log = (s = "") => { console.log(s); if (logFile) appendFileSync(logFile, s + "\n"); };
const sha256 = (s) => createHash("sha256").update(s).digest("hex");
const fileSha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
let failed = 0;
const ok = (s) => log("ok   " + s);
const bad = (s) => { failed++; log("FAIL " + s); };
const note = (s) => log("     " + s);

// ---- running things. In a dry run only git (read-only commands) and node with our own read-only tools may run.
const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8" }).trim();
function run(cmd, args, { cwd = ROOT, input, quiet } = {}) {
  if (DRY) { note(`(dry run) would run: ${cmd} ${args.join(" ")}${cwd !== ROOT ? `   [in ${cwd}]` : ""}`); return { status: 0, out: "" }; }
  const r = spawnSync(cmd, args, { cwd, input, encoding: "utf8", stdio: [input == null ? "inherit" : "pipe", "pipe", "pipe"] });
  const out = (r.stdout || "") + (r.stderr || "");
  if (!quiet) for (const l of out.trimEnd().split("\n")) if (l) note(l);
  return { status: r.status ?? 1, out };
}
const onPath = (c) => (process.env.PATH || "").split(delimiter).some((d) => d && existsSync(join(d, c)));

// The Supabase Management API, with the token from the environment. Never called in a dry run.
async function mgmt(method, path, body) {
  if (DRY) throw new Error("internal: a live call in a dry run");
  const r = await fetch(MGMT + path, {
    method, headers: { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN}`, "Content-Type": "application/json" },
    body: body == null ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
const sql = (query) => mgmt("POST", "/database/query", { query });

// ---- asking. Every ⛔ step asks once; only "yes" goes on.
let stdinLines = null;
async function line(prompt, { hidden = false } = {}) {
  process.stdout.write(prompt);
  if (!process.stdin.isTTY) { // piped answers (tests, or a person pasting): read them in order
    if (!stdinLines) stdinLines = readFileSync(0, "utf8").split("\n");
    const a = (stdinLines.shift() ?? "").trim(); process.stdout.write(hidden ? "\n" : a + "\n"); return a;
  }
  return new Promise((res) => {
    let a = ""; process.stdin.setRawMode(true); process.stdin.resume();
    const on = (b) => {
      for (const c of b.toString("utf8")) {
        if (c === "\r" || c === "\n") { process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.off("data", on); process.stdout.write("\n"); return res(a.trim()); }
        if (c === "\u0003") process.exit(130);
        if (c === "\u007f") { a = a.slice(0, -1); if (!hidden) process.stdout.write("\b \b"); continue; }
        a += c; if (!hidden) process.stdout.write(c);
      }
    };
    process.stdin.on("data", on);
  });
}
async function askYes(step, { skip = false } = {}) {
  log("");
  log(`⛔ ${step.he}`);
  log(`   ביטול הצעד: ${step.rollback}`);
  if (DRY) { note(`(dry run) here it asks: כדי להמשיך כתבו yes${skip ? " (או skip כדי לדלג)" : ""}`); return "yes"; }
  const a = await line(`   כדי להמשיך כתבו yes${skip ? " (או skip כדי לדלג)" : ""}: `);
  log(`   answer: ${a || "(empty)"}`);
  if (a === "yes" || (skip && a === "skip")) return a;
  stop(step, "no yes, so nothing was done in this step.");
}
function stop(step, why) {
  log("");
  log(`עצרנו לפני הצעד "${step.id}": ${why}`);
  log(`Stopped before step "${step.id}": ${why}`);
  log(`To go on later: node tools/launch/launch.mjs --commit ${COMMIT || "<sha>"} --from ${step.id}`);
  process.exit(1);
}
function stepFailed(step, why) {
  log("");
  log(`FAIL in step "${step.id}": ${why}`);
  log(`הבדיקה אחרי הצעד נכשלה. כדי לבטל אותו: ${step.rollback}`);
  log(`Rollback: ${step.rollback}`);
  process.exit(1);
}

// ---- reading a function back after a deploy
function deployFiles(fn, cwd = ROOT) {
  const out = execFileSync("node", [join(cwd, "tools/deploy-files.mjs"), fn], { cwd, encoding: "utf8" }).trim();
  if (!/^index\.ts( |$)/.test(out)) throw new Error(out);
  return out.split(" ");
}
const unescape = (s) => s.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
async function readBack(step, fn, src, expect = {}) {
  if (DRY) { note(`(dry run) would read ${fn} back (supabase functions download) and compare: ${deployFiles(fn, src).join(" ")}`); return; }
  const live = (await mgmt("GET", "/functions")).find((f) => f.slug === fn);
  if (!live) stepFailed(step, `${fn} is not in the function list`);
  if (live.verify_jwt) stepFailed(step, `${fn} has verify_jwt on; it must be off`);
  ok(`${fn} is now version ${live.version} (was ${LIVE_BEFORE[fn]}), verify_jwt off`);
  const wd = mkdtempSync(join(tmpdir(), "readback-"));
  if (run("supabase", ["functions", "download", fn, "--project-ref", REF, "--workdir", wd], { quiet: true }).status) stepFailed(step, `could not download ${fn}`);
  const dir = join(wd, "supabase", "functions", fn);
  for (const f of deployFiles(fn, src)) {
    const want = readFileSync(join(src, "supabase", "functions", fn, f), "utf8");
    const got = existsSync(join(dir, f)) ? readFileSync(join(dir, f), "utf8") : null;
    if (got == null) stepFailed(step, `${fn}/${f} is missing from the deployed copy`);
    if (got === want) ok(`read back ${fn}/${f}: same`);
    else if (unescape(got) === unescape(want)) ok(`read back ${fn}/${f}: same (\\u escapes shown as characters)`);
    else stepFailed(step, `${fn}/${f} differs from the source`);
  }
  for (const [f, text] of Object.entries(expect)) {
    if (!readFileSync(join(dir, f), "utf8").includes(text)) stepFailed(step, `${fn}/${f} should say ${text}`);
    ok(`${fn}/${f} says ${text}`);
  }
  rmSync(wd, { recursive: true, force: true });
}
function smoke(step, only) {
  const args = ["tools/smoke.mjs", "live", ...(only ? ["--only", only] : [])];
  if (DRY) { note(`(dry run) would run: node ${args.join(" ")}`); return; }
  if (run("node", args).status) stepFailed(step, `tools/smoke.sh live ${only ? "--only " + only : ""} failed`);
  ok(`smoke check ${only || "everything"} passed`);
}
// A plain GET of one live function, for moments when the full smoke check can't pass yet (the old api v7 has no
// verify_email or rep fields, so right after the secrets step only "it still answers, with mail on" can be checked).
async function liveGet(step, fn, check, what) {
  if (DRY) { note(`(dry run) would GET ${FN_URL}/${fn} and check: ${what}`); return; }
  const d = await fetch(`${FN_URL}/${fn}`).then((r) => r.json()).catch(() => null);
  if (!d || !check(d)) stepFailed(step, `${fn} did not answer as expected (${what}): ${JSON.stringify(d).slice(0, 200)}`);
  ok(`${fn} answers: ${what}`);
}
// The runbook's checks by hand (on a phone, in the back office). The script waits for "done"; anything else stops it,
// with this step's rollback printed, because a check nobody did is a check that failed.
async function hand(step, lines) {
  log("   בדיקה ידנית עכשיו, לפני הצעד הבא / By hand now, before the next step:");
  for (const l of lines) log("   - " + l);
  if (DRY) { note("(dry run) here it waits for: done"); return; }
  const a = await line("   כשהכול עבד כתבו done (כל תשובה אחרת עוצרת): ");
  log(`   answer: ${a || "(empty)"}`);
  if (a !== "done") stepFailed(step, "the checks by hand were not confirmed");
}
async function deploy(step, fn, src, expect) {
  log(`deploying ${fn} from ${src === ROOT ? "the launch commit" : src}: ${deployFiles(fn, src).join(" ")}`);
  if (run("supabase", ["functions", "deploy", fn, "--project-ref", REF, "--no-verify-jwt", "--use-api"], { cwd: src }).status) stepFailed(step, `the deploy of ${fn} failed`);
  await readBack(step, fn, src, expect);
}
// A rollback copy is one index.ts: put it in a folder of its own and deploy that.
async function deployCopy(fn, copy) {
  const p = join(CAESAR, copy);
  if (!existsSync(p)) { bad(`missing rollback copy ${p}`); process.exit(1); }
  const wd = DRY ? "<temporary folder>" : mkdtempSync(join(tmpdir(), "rollback-"));
  if (!DRY) { mkdirSync(join(wd, "supabase", "functions", fn), { recursive: true }); copyFileSync(p, join(wd, "supabase", "functions", fn, "index.ts")); }
  if (run("supabase", ["functions", "deploy", fn, "--project-ref", REF, "--no-verify-jwt", "--use-api"], { cwd: wd }).status) { bad(`rollback deploy of ${fn} failed`); process.exit(1); }
  ok(`${fn} is back on ${copy}`);
}

// ---- products SQL, taken from products-sql-for-approval.md (kept outside the public repo)
function productsSql() {
  if (!existsSync(PRODUCTS_MD)) return null;
  const md = readFileSync(PRODUCTS_MD, "utf8");
  const block = (head) => { const m = md.split(head)[1]?.match(/```sql\n([\s\S]*?)```/); return m ? m[1] : ""; };
  const crew = block("## Added 13.12");
  const crewApply = crew.split("\n").filter((l) => /^update /.test(l)).join("\n");
  const crewBack = (crew.match(/^-- rollback: (update .*)$/m) || [])[1] || "";
  const apply = block("## Apply").replace(/^select [^\n]*\n/m, "");
  const back = block("## Rollback");
  const ids = [...new Set([...apply.matchAll(/where id='([^']+)'/g), ...crewApply.matchAll(/where id='([^']+)'/g)].map((m) => m[1]))];
  return { apply, back, crewApply, crewBack, ids };
}

// ---- the steps, in the runbook's fixed order (5c moved after the first backup: runbook dry-run gap 5)
let COMMIT = "";
const OLD = () => join(LOG_DIR, "old-tickets");
const saved = () => join(LOG_DIR, "secrets-before.json");
const RB = (what) => `node tools/launch/launch.mjs rollback ${what}`;
const PRICE_SQL = "supabase/migrations/20261224_products_no_public_price.sql";
// true when the price column is closed to both public roles and the site's own columns still read (the check lines in PRICE_SQL)
const priceHidden = async () => { const r = await sql("select has_column_privilege('anon', 'public.products', 'price_ils', 'select') as a, has_column_privilege('authenticated', 'public.products', 'price_ils', 'select') as u, has_column_privilege('anon', 'public.products', 'sort', 'select') as s"); return r?.[0]?.a === false && r?.[0]?.u === false && r?.[0]?.s === true; };
const priceBack = async () => {
  if (DRY) return note("(dry run) would run: grant select on public.products to anon, authenticated;  (the undo line in " + PRICE_SQL + ")");
  await sql("grant select on public.products to anon, authenticated;");
  const r = await sql("select has_column_privilege('anon', 'public.products', 'price_ils', 'select') as a");
  if (r?.[0]?.a !== true) { bad("the public key still can't read price_ils"); process.exit(1); }
  ok("products: the public key reads every column again (the old site's prices too)");
};
const modelSaved = () => join(LOG_DIR, "model-before.json");
// the 360 view is off since 22.12 (Noam 21.12; index.html PANO_ON = false): then pano is not deployed and nothing asks for a 360
const PANO_ON = () => /const PANO_ON\s*=\s*true\b/.test(readFileSync(join(ROOT, "index.html"), "utf8"));
const MODEL_HAND = [(PANO_ON() ? "one picture and one 360" : "one picture") + " on the phone come out right with the new model (a wrong id falls back to an older model quietly, so look at the picture)",
  "write the new model's price per picture in the launch log: the back office's costs page is hidden since 22.12 (admin.html SHOW_COSTS = false), so it is set there only once that page comes back"];
// photo-check (25.12, proposed by the code team): the server's own photo check goes on at launch, not after it
const PHOTO_HAND = ["on a phone, a photo of a wall or a face: no picture is made, the customer is asked to photograph the place again, and the pictures-left count does not go down",
  "on a phone, an ordinary photo of a venue: the furnished picture comes as before"];
// The pano-index step needs a pano that treats a refused insert (23505) as "a 360 is already being made" and clears a
// pending row older than its in-flight window, or a crashed run would block that picture's 360 for good.
// Only the handling code counts (error?.code === "23505"), with // comments taken out first, so a comment can't open the gate.
const panoHandles23505 = (src) => /error\??\.code\s*===?\s*["']23505["']/.test(src.replace(/\/\/.*$/gm, ""));
const PANO_READY = () => panoHandles23505(readFileSync(join(ROOT, "supabase/functions/pano/index.ts"), "utf8"));

const STEPS = [
  { id: "old-tickets", he: "", rollback: "nothing to undo (a local folder, never pushed)", auto: true,
    async do(step) {
      log("Local copy of the launch commit with ISSUE_V2 = false, for step api-old (runbook step 0). Nothing leaves this computer.");
      if (!DRY && existsSync(OLD())) { git("worktree", "remove", "--force", OLD()); }
      run("git", ["worktree", "add", "--detach", OLD(), COMMIT]);
      run("node", ["tools/launch-prep.mjs", "tickets", "old"], { cwd: DRY ? ROOT : OLD() });
      if (DRY) return;
      const diff = execFileSync("git", ["diff", "--stat"], { cwd: OLD(), encoding: "utf8" });
      if (!/supabase\/functions\/api\/ticket\.ts \| 2 /.test(diff) || /\n.*\|.*\n.*\|/.test(diff)) stepFailed(step, "expected one changed line in ticket.ts only:\n" + diff);
      ok("old-tickets copy ready: only ticket.ts changed (ISSUE_V2 = false)");
    } },
  { id: "signup", he: "מכבים בלוח הבקרה של Supabase את האפשרות שכל אחד יפתח חשבון. האתר הישן והאפליקציה לא משתמשים בה, ואפשר להחזיר אותה בלחיצה.",
    rollback: "Supabase → Authentication → Sign In / Providers → turn \"Allow new users to sign up\" back on",
    async do(step) {
      log("By hand: Supabase → Authentication → Sign In / Providers → turn off \"Allow new users to sign up\", save.");
      if (!DRY && (await line("   כשזה כבוי כתבו done: ")) !== "done") stop(step, "the switch was not confirmed.");
      const r = run("node", ["tools/rls-probe.mjs"]);
      if (!DRY && (r.status || !/public sign-up is off/.test(r.out))) stepFailed(step, "the database check did not say public sign-up is off");
    } },
  { id: "secrets", he: "קובעים את כתובת השולח של קיסר, את מייל הנציג ואת קוד ניהול חדש וארוך. מהרגע הזה גם האתר הישן שולח מיילים ללקוחות אמיתיים מהכתובת של קיסר.",
    rollback: RB("secrets"),
    async do(step) {
      if (DRY) {
        note("(dry run) would save the sha256 digests of MAIL_FROM, REP_EMAIL and ADMIN_CODE (never the values) to " + saved());
        note("(dry run) would ask for MAIL_FROM (…@send.caesarevents.co.il) and REP_EMAIL, make a 32-character ADMIN_CODE, show it once and ask for its last 4 characters");
        note("(dry run) would set the three with the Management API and check each digest");
        return liveGet(step, "api", (d) => d.ok === true && d.mail === true, "ok and mail on (the old api v7 has no rep or verify_email fields yet)");
      }
      const before = Object.fromEntries((await mgmt("GET", "/secrets")).filter((s) => SECRETS.includes(s.name)).map((s) => [s.name, s.value]));
      if (!before.ADMIN_CODE) stepFailed(step, "ADMIN_CODE has no digest; refusing to change a code we can't put back");
      // a second try (--from secrets after a stop) must keep the first try's digests: by then the live values may already be
      // the new ones, and saving those as "before" would make rollback secrets refuse the real old code (rehearsal 24.12)
      if (existsSync(saved())) note(`kept the digests saved by the first try at ${JSON.parse(readFileSync(saved(), "utf8")).at} (not saved again)`);
      else {
        writeFileSync(saved(), JSON.stringify({ at: new Date().toISOString(), digests: before }, null, 2) + "\n", { mode: 0o600 });
        ok(`digests saved to ${saved()} (no values): ${Object.keys(before).join(", ")}`);
      }
      const from = await line("   MAIL_FROM (for example: Caesar Events <office@send.caesarevents.co.il>): ");
      if (!/^[^<>]*<[^@\s<>]+@send\.caesarevents\.co\.il>$|^[^@\s]+@send\.caesarevents\.co\.il$/.test(from)) stop(step, "MAIL_FROM must be an address at send.caesarevents.co.il.");
      const rep = await line("   REP_EMAIL (one or more addresses, commas between): ");
      if (!rep.split(",").every((a) => /^[^@\s,]+@[^@\s,]+\.[a-z]{2,}$/i.test(a.trim()))) stop(step, "REP_EMAIL is not a list of addresses.");
      const code = randomBytes(24).toString("base64url");
      log("");
      log("   קוד הניהול החדש (מופיע פעם אחת בלבד, שמרו אותו עכשיו במנהל הסיסמאות):");
      process.stdout.write(`   ${code}\n`); // to the screen only, never to the log
      if ((await line("   כתבו את 4 התווים האחרונים שלו: ", { hidden: true })) !== code.slice(-4)) stop(step, "the last 4 characters did not match; nothing was set.");
      const want = { MAIL_FROM: from, REP_EMAIL: rep.split(",").map((a) => a.trim()).join(","), ADMIN_CODE: code };
      await mgmt("POST", "/secrets", Object.entries(want).map(([name, value]) => ({ name, value })));
      const after = Object.fromEntries((await mgmt("GET", "/secrets")).map((s) => [s.name, s.value]));
      let plain = true;
      for (const [n, v] of Object.entries(want)) {
        if (!after[n]) stepFailed(step, `${n} is not set`);
        if (after[n] === sha256(v)) ok(`${n} is set (its digest matches)`);
        else { plain = false; note(`${n} is set; its digest is not a plain sha256 here, so it can't be compared (the smoke check below checks it works)`); }
      }
      // the rollback checks the old code against the saved digest only when digests are known to be plain sha256
      writeFileSync(saved(), JSON.stringify({ ...JSON.parse(readFileSync(saved(), "utf8")), plainSha256: plain }, null, 2) + "\n", { mode: 0o600 });
      // not smoke(step, "api"): it checks the new api's fields and would fail here on the old v7, after the secrets are set
      await liveGet(step, "api", (d) => d.ok === true && d.mail === true, "ok and mail on (the old api v7 has no rep or verify_email fields yet)");
    } },
  { id: "api-old", he: "מעלים את השרת הראשי החדש לאתר החי, בגרסה שעדיין מתאימה לשרתי התמונות והצ'אט הישנים.",
    rollback: RB("api"), group: "servers",
    async do(step) {
      await deploy(step, "api", DRY ? ROOT : OLD(), { "ticket.ts": "ISSUE_V2 = false" }); smoke(step, "api");
      await hand(step, ["POST {\"action\":\"order\"} with no ticket gets 401", "on a phone, with Noam's own address: sign up, the code arrives, send a small spec",
        "the rep mail reaches REP_EMAIL and the customer copy reaches Noam (greeting by name, weekday, Reply goes to the rep)", "mark that order cancelled in the back office"]);
    } },
  { id: "viz-pano", he: "מעלים את שרת ההדמיה החדש (ואת שרת תמונת ה-360 רק אם היא דולקת; מאז 22.12 היא כבויה ונשארת כמו שהיא). כל לקוח עדיין יכול לייצר עד 15 תמונות ביום.",
    rollback: PANO_ON() ? `${RB("visualize")}   and   ${RB("pano")}` : RB("visualize"), group: "servers", // pano is not deployed while the 360 is off
    async do(step) {
      await deploy(step, "visualize", ROOT, { "index.ts": "PER_PERSON_PER_DAY = 15" });
      if (!PANO_ON()) {
        note("the 360 view is off in the launch commit (index.html PANO_ON = false): pano is not deployed, the live pano stays as it is, and pano-index is skip");
        smoke(step, "visualize");
        await hand(step, ["POST {} to visualize gets 401 (nothing is made, nothing is paid)", "on the phone: make one picture and see it in the spec; there is no 360 button"]);
        return;
      }
      await deploy(step, "pano", ROOT, { "index.ts": "PER_PERSON_PER_DAY = 15" });
      smoke(step, "visualize,pano");
      await hand(step, ["POST {} to visualize and to pano gets 401 (nothing is made, nothing is paid)", "on the phone: make one picture, open its 360, and see the picture in the spec"]);
    } },
  { id: "photo-check", he: "מפעילים בשרת ההדמיה את בדיקת התמונה: תמונה בלי רצפה פנויה (קיר, סלפי, תקריב) לא נשלחת להדמיה, הלקוח מתבקש לצלם שוב ולא מאבד תמונה. הבדיקה עולה בערך עשירית סנט לתמונה, וכל ספק בה ממשיך להדמיה כמו היום.",
    rollback: RB("photo-check"), group: "servers",
    async do(step) {
      if (DRY) {
        note("(dry run) would set FLOOR_CHECK=on with the Management API and check its digest (the new visualize reads it; the old v27 has no floor check)");
        smoke(step, "visualize");
        return hand(step, PHOTO_HAND);
      }
      await mgmt("POST", "/secrets", [{ name: "FLOOR_CHECK", value: "on" }]);
      const after = (await mgmt("GET", "/secrets")).find((x) => x.name === "FLOOR_CHECK");
      if (!after) stepFailed(step, "FLOOR_CHECK is not set");
      ok(after.value === sha256("on") ? "FLOOR_CHECK is on (its digest matches)" : "FLOOR_CHECK is set (digest not plain sha256; the photos below check it)");
      smoke(step, "visualize");
      await hand(step, PHOTO_HAND);
    } },
  { id: "pano-index", he: "מוסיפים לטבלת התמונות כלל אחד: תמונת 360 אחת בכל רגע לכל תמונה, כדי ששתי לחיצות באותה שנייה לא ישלמו פעמיים. בלי שינוי בנתונים.",
    rollback: RB("pano-index"), skip: true, group: "servers", offIf: () => !PANO_ON(), offWhy: "the 360 view is off in the launch commit (PANO_ON = false): nothing to do here, so this step is passed by",
    async do(step) {
      if (!PANO_ON()) { if (DRY) note("(dry run) the 360 view is off in the launch commit: on the day, type skip here"); else return stop(step, "the 360 view is off in the launch commit (PANO_ON = false), so this index is not needed: type skip here"); }
      if (!PANO_READY() && DRY) return note("(dry run) the launch commit's pano doesn't handle a refused insert yet (no 23505 in pano/index.ts): on the day, type skip here");
      if (!PANO_READY()) stop(step, "the launch commit's pano doesn't handle a refused insert yet (no 23505 in pano/index.ts); without that, a crashed 360 would block its picture for good. Run again with --from model to pass it by, or wait for that fix.");
      if (DRY) { note("(dry run) would run supabase/migrations/20261213_pano_pending_unique.sql alone and check the index is there and valid (pg_index.indisvalid)"); return; }
      await sql(readFileSync(join(ROOT, "supabase/migrations/20261213_pano_pending_unique.sql"), "utf8").replace(/^--.*$/gm, "").trim());
      const r = await sql("select indexname from pg_indexes where indexname = 'visualizations_pano_pending_uq'");
      if (!r?.length) stepFailed(step, "the index visualizations_pano_pending_uq is not there");
      // CREATE INDEX CONCURRENTLY that fails (a duplicate pending row, a cancel) leaves an INVALID index behind, which pg_indexes still lists
      const v = await sql("select i.indisvalid from pg_index i join pg_class c on c.oid = i.indexrelid where c.relname = 'visualizations_pano_pending_uq'");
      if (v?.[0]?.indisvalid !== true) stepFailed(step, "the index visualizations_pano_pending_uq is there but INVALID (its build failed); run the rollback, then this step again");
      ok("index visualizations_pano_pending_uq exists and is valid");
      smoke(step, "pano");
    } },
  { id: "model", he: "מחליפים את מודל התמונות (למשל ל-Nano Banana 3), רק אם בחרת להחליף (skip משאיר את המודל הנוכחי). ההגדרה משותפת: היא משנה מיד גם את האתר הישן ואת גרסאות הבדיקה.",
    rollback: RB("model"), skip: true, group: "servers", decide: true,
    async do(step) {
      if (DRY) {
        note("(dry run) would save whether GEMINI_IMAGE_MODEL is set and its sha256 digest (never the value) to " + modelSaved());
        note("(dry run) would ask for the model id (gemini-…, as model-compare chose), set GEMINI_IMAGE_MODEL with the Management API and check its digest");
        smoke(step, "visualize,pano");
        return hand(step, MODEL_HAND);
      }
      const before = (await mgmt("GET", "/secrets")).find((s) => s.name === "GEMINI_IMAGE_MODEL");
      writeFileSync(modelSaved(), JSON.stringify({ at: new Date().toISOString(), had: !!before, digest: before?.value ?? null }, null, 2) + "\n", { mode: 0o600 });
      ok(`saved to ${modelSaved()}: GEMINI_IMAGE_MODEL was ${before ? "set (digest kept)" : "not set (code default gemini-3-pro-image)"}`);
      const id = await line("   מזהה המודל (כמו שנבחר בהשוואה, למשל gemini-…): ");
      if (!/^gemini-[a-z0-9][a-z0-9.-]{2,60}$/.test(id)) stop(step, "the model id must look like gemini-<name>; nothing was set.");
      await mgmt("POST", "/secrets", [{ name: "GEMINI_IMAGE_MODEL", value: id }]);
      const after = (await mgmt("GET", "/secrets")).find((s) => s.name === "GEMINI_IMAGE_MODEL");
      if (!after) stepFailed(step, "GEMINI_IMAGE_MODEL is not set");
      ok(after.value === sha256(id) ? "GEMINI_IMAGE_MODEL is set (its digest matches)" : "GEMINI_IMAGE_MODEL is set (digest not plain sha256; the picture below checks it)");
      smoke(step, "visualize,pano");
      await hand(step, MODEL_HAND);
    } },
  { id: "advise", he: "מעלים את שרת הצ'אט החדש. הוא משרת רק לקוחות שאישרו את המייל שלהם בקוד.",
    rollback: `${RB("advise")}   (if the new site is already live, roll the site back first)`, group: "servers",
    async do(step) { await deploy(step, "advise", ROOT, { "limit.ts": "ALL_PER_DAY = 1500" }); smoke(step, "advise"); await hand(step, ["one chat on the phone with the verified account answers normally"]); } },
  { id: "api-v2", he: "מעלים שוב את השרת הראשי, הפעם עם כרטיסי כניסה שפגים אחרי זמן, כמו שתוכנן.",
    rollback: RB("api-old"), group: "servers",
    async do(step) { await deploy(step, "api", ROOT, { "ticket.ts": "ISSUE_V2 = true" }); smoke(step, "api"); await hand(step, ["sign in again on the phone with Noam's address, then one picture and one chat turn both work"]); } },
  // The admin function writes a deletion_log row before it deletes a customer and stops if it can't, so the table comes
  // first (20261214_deletion_log.sql says so; preflight lists it as made here). Code review 14.12: no step made it before,
  // so step 0 would have stopped the real run on a missing table with no step to make it.
  { id: "deletion-log", he: "פותחים בבסיס הנתונים טבלה קטנה שרושמת מתי נמחק לקוח (רק מספר החשבון והתאריך), כדי ששחזור מגיבוי לא יחזיר לקוח שנמחק, וטבלה קטנה שמונעת ששני שרתים ישלחו לנציג את אותו מפרט פעמיים. בלי שינוי בנתונים הקיימים.",
    rollback: `${RB("deletion-log")}   (roll admin back first: the new admin needs the table to delete a customer; once it has rows it is kept and only admin goes back); the send-again claims: ${RB("spec-resends")}`, group: "servers",
    async do(step) {
      const f = join(ROOT, "supabase/migrations/20261214_deletion_log.sql");
      if (!existsSync(f)) return note("this checkout has no deletion log migration: nothing to do here");
      if (DRY) { note("(dry run) would run supabase/migrations/20261214_deletion_log.sql and check the table exists with RLS on"); await specResends(step); return; }
      await sql(readFileSync(f, "utf8"));
      const r = await sql("select relrowsecurity from pg_class where oid = 'public.deletion_log'::regclass");
      if (!r?.[0]?.relrowsecurity) stepFailed(step, "deletion_log is missing or has RLS off");
      ok("deletion_log exists, RLS on");
      await specResends(step);
    } },
  { id: "admin", he: "מעלים את שרת דף הנציגים החדש. דף הנציגים הישן ממשיך לעבוד איתו עד שהאתר החדש עולה.",
    rollback: `${RB("admin")}   (with the new site live, roll the site back too or tell the staff: admin v5 knows 7 of its 15 actions)`, group: "servers",
    async do(step) {
      await deploy(step, "admin", ROOT); smoke(step, "admin");
      await hand(step, ["the back office opens with the new code and shows orders and stats, with no עלויות tab and no price column (no prices since 22.12)", "a wrong code is refused",
        "picture sweep: press only count (deleting is its own yes, later)", "no price import or price edit today (its own yes)"]);
    } },
  { id: "followups", he: "פותחים בבסיס הנתונים טבלה חדשה למעקב של הנציגים. רק אם אישרת את החלטה 6 (skip אם לא).",
    rollback: `${RB("followups")}   (deletes the reps' notes: its own yes)`, skip: true, group: "servers", decide: true,
    async do(step) {
      if (DRY) { note("(dry run) would run supabase/migrations/20261212_order_followups.sql and check the table exists with RLS on"); return; }
      await sql(readFileSync(join(ROOT, "supabase/migrations/20261212_order_followups.sql"), "utf8"));
      const r = await sql("select relrowsecurity from pg_class where oid = 'public.order_followups'::regclass");
      if (!r?.[0]?.relrowsecurity) stepFailed(step, "order_followups is missing or has RLS off");
      ok("order_followups exists, RLS on");
    } },
  { id: "site", he: "מעלים את האתר החדש לכתובת האמיתית, ומעדכנים 7 שורות ברשימת המוצרים החיה: מספרי סועדים, שני שמות ו״צוות הקמה״.",
    rollback: `${RB("site <merge sha>")}   then   ${RB("products")}`,
    async do(step) {
      const p = productsSql();
      const wd = DRY ? "<temporary folder>" : mkdtempSync(join(tmpdir(), "main-"));
      run("git", ["fetch", "origin", "main"]);
      run("git", ["worktree", "add", "--detach", wd, "origin/main"]);
      run("git", ["merge", "--no-ff", "-m", `Launch: merge ${COMMIT.slice(0, 7)} into main`, COMMIT], { cwd: wd });
      run("git", ["push", "origin", "HEAD:main"], { cwd: wd });
      if (!DRY) {
        const merge = execFileSync("git", ["rev-parse", "HEAD"], { cwd: wd, encoding: "utf8" }).trim();
        log(`merge commit on main: ${merge}   (rollback: ${RB("site " + merge)})`);
        writeFileSync(join(LOG_DIR, "site-merge.txt"), merge + "\n");
        const want = fileSha(join(ROOT, "index.html"));
        let live = false;
        for (let i = 0; i < 40 && !live; i++) {
          const r = await fetch(SITE + "index.html?launch=" + Date.now()).catch(() => null);
          live = !!r && r.ok && sha256(await r.text()) === sha256(readFileSync(join(ROOT, "index.html"), "utf8"));
          if (!live) await new Promise((res) => setTimeout(res, 15000));
        }
        if (!live) stepFailed(step, "GitHub Pages did not show the new index.html within 10 minutes");
        ok(`the live site serves the launch commit's index.html (sha256 ${want.slice(0, 8)})`);
      }
      if (DRY) note(`(dry run) would apply the products SQL (${p ? p.ids.length + " rows: " + p.ids.join(", ") : "file missing"}) and check exactly those rows changed`);
      else {
        const q = `select id,name,short_name,description,seats from public.products where id in (${p.ids.map((i) => `'${i}'`).join(",")}) order by id`;
        const before = await sql(q);
        await sql(p.apply); await sql(p.crewApply);
        const after = await sql(q);
        const changed = after.filter((r, i) => JSON.stringify(r) !== JSON.stringify(before[i])).length;
        // a second try (--from site after a stop later in this step) finds the rows already changed by the first one: the
        // marker the first try left says so, and then 0 changed is right (rehearsal 24.12)
        const mark = join(LOG_DIR, "products-applied.txt"), again = existsSync(mark);
        if (again && changed === 0) ok(`products: already changed by the first try (${readFileSync(mark, "utf8").trim()}), nothing more changed`);
        else if (changed !== p.ids.length) stepFailed(step, `expected ${p.ids.length} product rows changed, saw ${changed}`);
        else { writeFileSync(mark, new Date().toISOString() + "\n"); ok(`products: ${changed} rows changed, as expected`); }
      }
      smoke(step, "");
      await hand(step, ["on a phone at the live address with no query string: no ₪ and no price anywhere (the list, the whole-catalog sheet, the spec and its download)",
        "the event screen offers \"לכל הציוד של קיסר\" and \"שולחן אחר מהאתר של קיסר\"; pick one site piece (its name reaches the rep in the first-spec step)",
        ...(PANO_ON() ? [] : ["the 360 button is not there"])]);
    } },
  { id: "first-spec", he: "שולחים מפרט אמיתי אחד מהטלפון, בלי כתובת בדיקה, לנציג האמיתי. זה מייל לאדם אמיתי: נועם מודיע לנציג מראש. אחרת כתבו skip.",
    rollback: "nothing to undo (one email to the rep); mark that spec cancelled in the back office", skip: true,
    async do(step) {
      await hand(step, ["Noam has told the rep that one test spec is coming", "on a phone, at the live address with no query string: the whole flow, ending with one spec",
        "the rep mail arrives, its back-office link opens the spec, and the spec is marked cancelled afterwards"]);
    } },
  // #724: the public key reads every products column but the price (no prices, Noam 22.12). Only after the site step and the
  // first spec, because the old site reads price_ils with the public key; rollback site gives the column back by itself.
  { id: "price-column", he: "סוגרים לציבור את עמודת המחירים ברשימת המוצרים. המחירים נשארים שמורים, ואף מסך לא מציג אותם. האתר הישן קרא אותם, ולכן זה בא רק אחרי שהאתר החדש עלה. אחרת כתבו skip.",
    rollback: `${RB("price-column")}   (rollback site gives it back by itself)`, skip: true, group: "after", decide: true,
    async do(step) {
      const f = join(ROOT, PRICE_SQL);
      if (!existsSync(f)) return note("this checkout has no price-column migration: nothing to do here");
      if (DRY) return note(`(dry run) would run ${PRICE_SQL} and check: anon and authenticated can't read price_ils, anon still reads sort`);
      await sql(readFileSync(f, "utf8").replace(/^--.*$/gm, "").trim());
      if (!(await priceHidden())) stepFailed(step, "the public roles can still read products.price_ils, or can no longer read sort");
      ok("products.price_ils is closed to the public key; the other columns still read");
    } },
  { id: "monitoring", he: "מוסיפים אינדקס אחד לטבלת האירועים כדי שהבדיקה כל 15 דקות תהיה מהירה, ושומרים את קוד הניהול בכספת של GitHub כדי שהבדיקה תראה גם תקלות.",
    rollback: RB("monitoring"), group: "after",
    async do(step) {
      if (DRY) { note("(dry run) would run supabase/migrations/20261213_monitoring.sql alone, check the index, ask for the admin code (hidden) and run: gh secret set MONITOR_ADMIN_CODE"); return; }
      await sql(readFileSync(join(ROOT, "supabase/migrations/20261213_monitoring.sql"), "utf8").replace(/^--.*$/gm, "").trim());
      const r = await sql("select indexname from pg_indexes where indexname = 'events_name_at_idx'");
      if (!r?.length) stepFailed(step, "the index events_name_at_idx is not there");
      ok("index events_name_at_idx exists");
      const code = await line("   קוד הניהול החדש, בשביל הבדיקה האוטומטית (לא יוצג): ", { hidden: true });
      if (run("gh", ["secret", "set", "MONITOR_ADMIN_CODE"], { input: code }).status) stepFailed(step, "gh secret set failed");
      ok("MONITOR_ADMIN_CODE is set in GitHub");
    } },
  { id: "backup", he: "גיבוי יומי. כתבו yes לגיבוי החינמי שלנו ב-GitHub (שומר בכספת של GitHub את מפתח השרת ומפתח הצפנה), או skip אם בחרת ב-Supabase Pro (כ-25$ לחודש, מסדרים בלוח הבקרה).",
    rollback: RB("backup"), skip: true, group: "after", decide: true,
    async do(step) {
      if (DRY) { note("(dry run) would ask for the service-role key and a 32+ character BACKUP_KEY (both hidden), run gh secret set for each, start the backup workflow and wait for it to be green"); return; }
      const key = await line("   SUPABASE_SERVICE_ROLE_KEY (מ-Project Settings → API, לא יוצג): ", { hidden: true });
      const bk = await line("   BACKUP_KEY, 32 תווים אקראיים או יותר (שמרו עותק במנהל הסיסמאות, לא יוצג): ", { hidden: true });
      if (bk.length < 32) stop(step, "BACKUP_KEY must be 32 characters or more.");
      for (const [n, v] of [["SUPABASE_SERVICE_ROLE_KEY", key], ["BACKUP_KEY", bk]]) if (run("gh", ["secret", "set", n], { input: v }).status) stepFailed(step, `gh secret set ${n} failed`);
      if (run("gh", ["workflow", "run", "backup.yml", "--ref", "main"]).status) stepFailed(step, "could not start the backup workflow");
      log("waiting for the backup run (up to 15 minutes)…");
      for (let i = 0; i < 60; i++) {
        await new Promise((res) => setTimeout(res, 15000));
        const r = run("gh", ["run", "list", "--workflow", "backup.yml", "--limit", "1", "--json", "status,conclusion"], { quiet: true });
        const [last] = JSON.parse(r.out || "[{}]");
        if (last?.status === "completed") { if (last.conclusion !== "success") stepFailed(step, "the first backup run was not green"); ok("first backup run is green"); return; }
      }
      stepFailed(step, "the first backup run did not finish in 15 minutes");
    } },
  { id: "cleanup", he: "מפעילים ניקוי לילי שמוחק קודי הרשמה ישנים ונתוני שימוש ישנים (לא הזמנות, לקוחות או תמונות). מה שנמחק לא חוזר, ולכן הוא בא אחרי הגיבוי הראשון.",
    rollback: `${RB("cleanup")}   (stops it; deleted rows don't come back)`,
    async do(step) {
      const src = readFileSync(join(ROOT, "supabase/migrations/20261213_retention.sql"), "utf8");
      const [, part1, part2] = src.split(/^-- ---- part [12]:.*$/m);
      if (DRY) { note(`(dry run) would run part 1 (${part1.length} chars), then select public.retention_sweep() and show the counts, ask once more, then part 2 (${part2.length} chars) and check cron.job`); return; }
      await sql(part1);
      log("counts from the first sweep: " + JSON.stringify(await sql("select public.retention_sweep() as removed")));
      if ((await line("   המספרים נראים הגיוניים? כדי לתזמן כל לילה כתבו yes: ")) !== "yes") stop(step, "the nightly schedule was not turned on (part 1 ran once).");
      await sql(part2);
      const r = await sql("select jobname, schedule from cron.job where jobname = 'retention-sweep'");
      if (!r?.length) stepFailed(step, "cron.job has no retention-sweep");
      ok(`retention-sweep scheduled: ${r[0].schedule}`);
    } },
];
for (const s of STEPS) s.rollback = s.rollback.replace(/\s+/g, " ");

// The model rollback, then the back-office cost per picture, which the model step had set to the new price by hand.
async function modelBack() {
  if (DRY) return note("(dry run) would delete GEMINI_IMAGE_MODEL if it wasn't set before (back to gemini-3-pro-image), or set the old id you type after checking it against the saved digest");
  const s = existsSync(modelSaved()) ? JSON.parse(readFileSync(modelSaved(), "utf8")) : null;
  if (s && !s.had) { await mgmt("DELETE", "/secrets", ["GEMINI_IMAGE_MODEL"]); return ok("GEMINI_IMAGE_MODEL deleted: back to the code's default, gemini-3-pro-image"); }
  const old = await line("   מזהה המודל הקודם, או ריק כדי למחוק (ואז gemini-3-pro-image): ");
  if (!old) { await mgmt("DELETE", "/secrets", ["GEMINI_IMAGE_MODEL"]); return ok("GEMINI_IMAGE_MODEL deleted: back to gemini-3-pro-image"); }
  if (s?.digest && s.digest !== sha256(old)) note("that id's sha256 doesn't match the saved digest (or digests aren't plain sha256); setting it as typed");
  await mgmt("POST", "/secrets", [{ name: "GEMINI_IMAGE_MODEL", value: old }]); ok("GEMINI_IMAGE_MODEL set back");
}
function costBack() {
  log("   בדיקה ידנית / By hand now: nothing to set back while the back office's costs page is hidden (since 22.12); if it is shown again, set the cost per picture back to the old model's price (0.41 ₪ for gemini-3-pro-image)");
}
// ---- rollbacks, one command each (each asks yes first, except in a dry run)
// #602: "send again" claims a row here before it mails the rep, so two back-office servers can't both send. The api works
// without it (it falls back to its in-memory guard), so a checkout without the file, or the step's yes, is enough.
async function specResends(step) {
  const f = join(ROOT, "supabase/migrations/20261214_spec_resends.sql");
  if (!existsSync(f)) return note("this checkout has no send-again claim table migration: nothing more here");
  if (DRY) return note("(dry run) would also run supabase/migrations/20261214_spec_resends.sql and check spec_resends exists with RLS on");
  await sql(readFileSync(f, "utf8"));
  const r = await sql("select relrowsecurity from pg_class where oid = 'public.spec_resends'::regclass");
  if (!r?.[0]?.relrowsecurity) stepFailed(step, "spec_resends is missing or has RLS off");
  ok("spec_resends exists, RLS on");
}
// Drops deletion_log only while it is empty; with any row it raises and the table stays (see "deletion-log" below).
const DROP_EMPTY_DELETION_LOG = `do $$ begin
  if to_regclass('public.deletion_log') is null then return; end if;
  lock table public.deletion_log in access exclusive mode;
  if exists (select 1 from public.deletion_log) then raise exception 'deletion_log has rows: keep it, roll back admin only'; end if;
  drop table public.deletion_log;
end $$;`;
const ROLLBACKS = {
  secrets: ["מחזירים את הגדרות המייל ואת קוד הניהול הישן.", async () => {
    if (DRY) { note("(dry run) would delete MAIL_FROM, set REP_EMAIL to an address you type, and set ADMIN_CODE to the old code you type, after checking it against the saved digest; then, if the GitHub secret MONITOR_ADMIN_CODE exists, set it to the same old code"); return; }
    const s = existsSync(saved()) ? JSON.parse(readFileSync(saved(), "utf8")) : null;
    await mgmt("DELETE", "/secrets", ["MAIL_FROM"]); ok("MAIL_FROM deleted (mail falls back to Resend's test sender)");
    const rep = await line("   REP_EMAIL to go back to (Noam's address): ");
    await mgmt("POST", "/secrets", [{ name: "REP_EMAIL", value: rep }]); ok("REP_EMAIL set back");
    const old = await line("   קוד הניהול הישן (לא יוצג), או ריק כדי להשאיר את החדש: ", { hidden: true });
    if (!old) return note("ADMIN_CODE left as the new code");
    if (s?.plainSha256 && s.digests?.ADMIN_CODE !== sha256(old)) { bad("that is not the old code (its sha256 doesn't match the digest saved before the change); ADMIN_CODE not changed"); process.exit(1); }
    if (s?.plainSha256) ok("the old code matches the digest saved before the change");
    else note("no usable saved digest (secrets-before.json missing, or digests aren't plain sha256), so the old code can't be checked; setting it as typed");
    await mgmt("POST", "/secrets", [{ name: "ADMIN_CODE", value: old }]); ok("ADMIN_CODE is the old code again");
    // the monitor and the deletion job send MONITOR_ADMIN_CODE (key rotation R2 / step monitoring set it to the new code):
    // left on the new code they would get 401s every 15 minutes. Only put back when it exists; never created here.
    const has = run("gh", ["secret", "list", "--json", "name", "--jq", ".[].name"], { quiet: true });
    if (has.status) return note("couldn't read the GitHub secrets list; if MONITOR_ADMIN_CODE was set to the new code, set it back by hand: gh secret set MONITOR_ADMIN_CODE");
    if (!has.out.split("\n").map((x) => x.trim()).includes("MONITOR_ADMIN_CODE")) return note("MONITOR_ADMIN_CODE isn't set in GitHub, nothing to put back");
    if (run("gh", ["secret", "set", "MONITOR_ADMIN_CODE"], { input: old, quiet: true }).status) { bad("gh secret set MONITOR_ADMIN_CODE failed: set it back by hand"); process.exit(1); }
    ok("MONITOR_ADMIN_CODE is the old code again");
  }],
  api: ["מחזירים את השרת הראשי לגרסה 7.", () => deployCopy("api", ROLLBACK_COPY.api[0])],
  "api-old": ["מחזירים את השרת הראשי לגרסה עם הכרטיסים הישנים.", async () => {
    if (!DRY && !existsSync(OLD())) { bad(`${OLD()} is gone: run the old-tickets step again first (--from old-tickets stops at signup)`); process.exit(1); }
    if (run("supabase", ["functions", "deploy", "api", "--project-ref", REF, "--no-verify-jwt", "--use-api"], { cwd: DRY ? ROOT : OLD() }).status) { bad("deploy failed"); process.exit(1); }
    ok("api is back on old-format tickets");
  }],
  visualize: ["מחזירים את שרת ההדמיה לגרסה 27.", () => deployCopy("visualize", ROLLBACK_COPY.visualize[0])],
  pano: ["מחזירים את שרת ה-360 לגרסה 3.", () => deployCopy("pano", ROLLBACK_COPY.pano[0])],
  advise: ["מחזירים את שרת הצ'אט לגרסה 8.", () => deployCopy("advise", ROLLBACK_COPY.advise[0])],
  admin: ["מחזירים את שרת דף הנציגים לגרסה 5.", () => deployCopy("admin", ROLLBACK_COPY.admin[0])],
  "photo-check": ["מכבים את בדיקת התמונה בשרת ההדמיה: כל תמונה נשלחת להדמיה, כמו לפני ההשקה.", async () => {
    if (DRY) return note("(dry run) would set FLOOR_CHECK=off with the Management API (the code then skips the check)");
    await mgmt("POST", "/secrets", [{ name: "FLOOR_CHECK", value: "off" }]); ok("FLOOR_CHECK is off");
  }],
  "pano-index": ["מורידים את הכלל של תמונת 360 אחת בכל רגע.", async () => {
    if (DRY) return note("(dry run) would run: drop index concurrently if exists public.visualizations_pano_pending_uq;");
    await sql("drop index concurrently if exists public.visualizations_pano_pending_uq"); ok("index dropped");
  }],
  model: ["מחזירים את מודל התמונות למה שהיה.", async () => { await modelBack(); costBack(); }],
  "deletion-log": ["מוחקים את טבלת רישום המחיקות, רק אם היא ריקה. אם כבר נמחקו בה לקוחות היא נשארת, ומחזירים רק את דף הנציגים. עשו את זה רק אחרי שהחזרתם את דף הנציגים לגרסה הקודמת.", async () => {
    // Engine review 14.12: the rows are who was deleted, and tools/restore.mjs needs them to delete those customers again
    // after a restore. So a table with rows is never dropped: roll back admin only. The check and the drop run in one
    // statement under a lock, so a row written between them can't be lost.
    if (DRY) return note(`(dry run) would count public.deletion_log's rows and keep the table if it has any ("roll back admin only"); only an empty table is dropped, in one locked statement: ${DROP_EMPTY_DELETION_LOG.replace(/\s+/g, " ")}`);
    const c = await sql("select case when to_regclass('public.deletion_log') is null then -1 else (select count(*) from public.deletion_log) end::int as n");
    const n = Number(c?.[0]?.n);
    if (n === -1) return ok("deletion_log isn't there; nothing to drop");
    if (!Number.isInteger(n)) { bad("couldn't count deletion_log's rows; the table is kept"); process.exit(1); }
    if (n > 0) { bad(`deletion_log has ${n} row(s): customers who were deleted, which a restore needs to delete them again. Keep it, and roll back admin only.`); process.exit(1); }
    await sql(DROP_EMPTY_DELETION_LOG); ok("deletion_log was empty and is dropped");
  }],
  "spec-resends": ["מוחקים את הטבלה הקטנה שמונעת שליחה כפולה לנציג. היא מחזיקה רק סימונים של שתי דקות, אז לא הולך לאיבוד כלום, והשליחה ממשיכה לעבוד כמו לפני.", async () => {
    if (DRY) return note("(dry run) would run: drop table if exists public.spec_resends; (it only holds claims under 2 minutes; the api falls back to its in-memory guard)");
    await sql("drop table if exists public.spec_resends;"); ok("spec_resends dropped; send again falls back to one server's guard");
  }],
  followups: ["מוחקים את טבלת המעקב של הנציגים, כולל ההערות שבה.", async () => {
    if (DRY) return note("(dry run) would run: drop table if exists public.order_followups;");
    await sql("drop table if exists public.order_followups;"); ok("order_followups dropped");
  }],
  "price-column": ["פותחים שוב לציבור את עמודת המחירים, כמו לפני ההשקה (האתר הישן צריך אותה).", () => priceBack()],
  site: ["מחזירים את האתר לגרסה הקודמת.", async (merge) => {
    if (!merge || !/^[0-9a-f]{7,40}$/.test(merge)) { bad("usage: rollback site <merge sha> (it is in site-merge.txt in the log folder)"); process.exit(2); }
    // the old site reads price_ils with the public key: give the column back first if the price-column step ran (#724)
    if (DRY) note("(dry run) would check whether the public key reads products.price_ils and, if it can't, give it back first");
    else if (!(await sql("select has_column_privilege('anon', 'public.products', 'price_ils', 'select') as a"))?.[0]?.a) await priceBack();
    const wd = DRY ? "<temporary folder>" : mkdtempSync(join(tmpdir(), "revert-"));
    run("git", ["fetch", "origin", "main"]);
    run("git", ["worktree", "add", "--detach", wd, "origin/main"]);
    run("git", ["revert", "--no-edit", "-m", "1", merge], { cwd: wd });
    run("git", ["push", "origin", "HEAD:main"], { cwd: wd });
  }],
  products: ["מחזירים את 7 השורות ברשימת המוצרים למה שהיה.", async () => {
    const p = productsSql();
    if (DRY) return note(`(dry run) would run the Rollback block and the crew rollback line from ${PRODUCTS_MD}`);
    await sql(p.back); await sql(p.crewBack); ok("products rolled back");
    rmSync(join(LOG_DIR, "products-applied.txt"), { force: true }); // a later site step changes the rows again from scratch
  }],
  monitoring: ["מבטלים את הבדיקה האוטומטית ואת האינדקס.", async () => {
    run("gh", ["workflow", "disable", "monitor.yml"]);
    run("gh", ["secret", "delete", "MONITOR_ADMIN_CODE"]);
    if (DRY) return note("(dry run) would run: drop index concurrently if exists public.events_name_at_idx;");
    await sql("drop index concurrently if exists public.events_name_at_idx"); ok("index dropped");
  }],
  backup: ["מבטלים את הגיבוי היומי ומוחקים את שני המפתחות מ-GitHub. הגיבויים המוצפנים שכבר נעשו נשארים, ובלי BACKUP_KEY אי אפשר לפתוח אותם: לשמור אותו קודם.", async () => {
    run("gh", ["workflow", "disable", "backup.yml"]);
    run("gh", ["secret", "delete", "SUPABASE_SERVICE_ROLE_KEY"]); run("gh", ["secret", "delete", "BACKUP_KEY"]);
  }],
  cleanup: ["עוצרים את הניקוי הלילי.", async () => {
    if (DRY) return note("(dry run) would run: select cron.unschedule('retention-sweep');");
    await sql("select cron.unschedule('retention-sweep')"); ok("retention-sweep unscheduled");
  }],
};

// ---- checks before anything happens (read-only)
async function preflight() {
  log("== Checks before anything happens (read-only)");
  if (!COMMIT) bad("--commit <launch sha> is required");
  else {
    const head = git("rev-parse", "HEAD");
    if (head !== COMMIT) bad(`this checkout is at ${head.slice(0, 7)}, not the launch commit ${COMMIT.slice(0, 7)}`); else ok(`checkout is at the launch commit ${COMMIT.slice(0, 7)}`);
  }
  if (git("status", "--porcelain", "--untracked-files=no")) bad("the checkout has uncommitted changes"); else ok("no uncommitted changes");
  const hour = opt("--hour");
  for (const f of ["supabase/functions/api/index.ts", "supabase/functions/admin/viz.ts"]) {
    const v = (readFileSync(join(ROOT, f), "utf8").match(/LEGACY_BEFORE = "([^"]*)"/) || [])[1];
    if (!hour) bad(`--hour not given; ${f} says LEGACY_BEFORE = ${v} (set it with tools/launch-prep.mjs hour, in the launch commit)`);
    else if (v !== hour) bad(`${f} says LEGACY_BEFORE = ${v}, not ${hour}`); else ok(`${f}: LEGACY_BEFORE = ${hour}`);
  }
  if (!/^export const ISSUE_V2 = true;/m.test(readFileSync(join(ROOT, "supabase/functions/api/ticket.ts"), "utf8"))) bad("ticket.ts must say ISSUE_V2 = true on the launch commit"); else ok("ticket.ts: ISSUE_V2 = true");
  for (const f of ["engine.js", "rules.json", "catalog.json"]) {
    if (fileSha(join(ROOT, "engine", f)) !== fileSha(join(ROOT, "supabase/functions/api/engine", f))) bad(`engine/${f} differs from the api copy (sh tools/sync-engine.sh)`); else ok(`engine/${f} matches the api copy`);
  }
  // the site's 972 pieces (23.12): the api's copy (engine/site.json) must be the site list's own names and groups
  try { execFileSync("node", [join(ROOT, "tools/site-catalog.mjs"), "--check"], { cwd: ROOT, stdio: "pipe" }); ok("engine/site-catalog.json and the api's copy engine/site.json are up to date"); }
  catch { bad("the site list or the api's copy of it is out of date (node tools/site-catalog.mjs, then sh tools/sync-engine.sh)"); }
  for (const fn of FUNCTIONS) { try { ok(`${fn} deploy list: ${deployFiles(fn).length} files`); } catch (e) { bad(`${fn} deploy list: ${e.message}`); } }
  for (const [fn, [copy, sha]] of Object.entries(ROLLBACK_COPY)) {
    const p = join(CAESAR, copy);
    if (!existsSync(p)) bad(`rollback copy for ${fn} not found: ${p}`);
    else if (!fileSha(p).startsWith(sha)) bad(`rollback copy ${copy} has the wrong sha256 (want ${sha}…)`); else ok(`rollback copy ${copy} (sha256 ${sha}…)`);
  }
  const p = productsSql();
  if (!p) bad(`products SQL not found: ${PRODUCTS_MD}`);
  else if (p.ids.length !== 7 || !p.back || !p.crewBack) bad(`products SQL: expected 7 rows with rollbacks, found ${p.ids.length}`); else ok(`products SQL: 7 rows (${p.ids.join(", ")}), each with its rollback`);
  if (PANO_READY()) ok("pano handles a refused pending insert (23505): step pano-index can run"); else note("pano doesn't handle a refused pending insert yet: step pano-index must be skipped (or wait for that fix)");
  for (const c of ["supabase", "gh"]) if (!onPath(c)) bad(`${c} is not installed`); else ok(`${c} found`);
  if (!process.env.SUPABASE_ACCESS_TOKEN) bad("SUPABASE_ACCESS_TOKEN is not set"); else ok("SUPABASE_ACCESS_TOKEN is set");
  if (DRY) {
    note("(dry run) would run sh tools/test.sh, and read the live function versions (want " + JSON.stringify(LIVE_BEFORE) + ")");
    log("== Before step 1, read-only (step 0, tools/launch/preflight.sh): what the launch needs, by name");
    note("(dry run) would check each of these is present or missing, printing names only:");
    for (const l of listLines()) note(l);
    // the same judging on made-up answers (launch morning as it should be), so a name filed under the wrong need fails here
    const smp = await checkNeeds(sampleDeps(ROOT), ROOT);
    for (const [k, t] of smp.lines) if (k === "FAIL") bad(`step 0 on made-up answers would stop the launch: ${t}`);
    if (!smp.fails) ok(`step 0 on made-up answers (launch morning as planned, nothing live read): ${smp.lines.filter(([k]) => k === "ok").length} present, ${smp.lines.filter(([k]) => k === "note").length} notes, 0 would stop the launch`);
    return;
  }
  if (failed) return;
  // step 0: every secret, repo variable and database object the launch needs, by name, present or missing (no values)
  log("== Before step 1, read-only (step 0, tools/launch/preflight.sh): what the launch needs, by name");
  const need = await checkNeeds(liveDeps());
  for (const [k, t] of need.lines) k === "FAIL" ? bad(t) : k === "ok" ? ok(t) : note(t);
  if (failed) return;
  if (run("sh", ["tools/test.sh"], { quiet: true }).status) bad("sh tools/test.sh failed on the launch commit"); else ok("sh tools/test.sh: all tests passed");
  try {
    const live = await mgmt("GET", "/functions");
    for (const [fn, v] of Object.entries(LIVE_BEFORE)) {
      const f = live.find((x) => x.slug === fn);
      if (!f) bad(`${fn} is not live`); else if (f.version !== v) bad(`${fn} is live at version ${f.version}, not ${v}: save a new rollback copy first`); else ok(`${fn} is live at version ${v}, matching its rollback copy`);
    }
  } catch (e) { bad("could not read the live functions: " + e.message); }
}

// ---- fewer questions on the day (25.12): the optional steps are decided once at the start, and the medium- and low-risk
// steps that run back to back share one yes. Each step is still shown with its own line and its own rollback before that
// yes, and runs its own checks after. The steps that reach customers or can't be undone (signup, secrets, site, first-spec,
// cleanup) keep a question of their own.
const GROUPS = {
  servers: "מעלים את השרתים החדשים לאתר החי, אחד אחרי השני. אחרי כל שרת הסקריפט בודק שהוא עונה, מחכה ל-done שלכם אחרי הבדיקה ביד, ועוצר אם משהו לא תקין. כל שורה למטה היא צעד אחד, ולכל אחד יש ביטול משלו.",
  after: "אחרי שהאתר החדש עלה והמפרט הראשון הגיע: סוגרים את עמודת המחירים הישנה, מפעילים בדיקה כל רבע שעה ומפעילים גיבוי. כל שורה היא צעד אחד, ולכל אחד יש ביטול משלו.",
};
const DECIDED = {};
const offNow = (s) => !!(s.offIf && s.offIf());
async function askDecisions(from) {
  const ds = STEPS.slice(from).filter((s) => s.decide && !offNow(s) && !SKIP.has(s.id));
  if (!ds.length) return;
  log("");
  log(`== לפני שמתחילים: ${ds.length} החלטות, פעם אחת, כדי שאחר כך לא תצטרכו לעצור בשבילן (yes לעשות, skip לדלג)`);
  for (const s of ds) DECIDED[s.id] = await askYes(s, { skip: true });
  log("   decisions: " + ds.map((s) => `${s.id}=${DECIDED[s.id]}`).join(", "));
}
async function askGroup(g, steps) {
  log("");
  log(`⛔ ${GROUPS[g]}`);
  steps.forEach((s, n) => { log(`   ${n + 1}. ${s.he}`); log(`      ביטול הצעד: ${s.rollback}`); });
  if (DRY) { note(`(dry run) here it asks once for these ${steps.length} steps: כדי להמשיך כתבו yes`); return; }
  const a = await line(`   כדי להמשיך בכל ${steps.length} הצעדים כתבו yes: `);
  log(`   answer: ${a || "(empty)"}`);
  if (a !== "yes") stop(steps[0], "no yes, so nothing was done in this group.");
}

// ---- main
// A real run needs a person at a terminal: answers piped in (`yes | launch.sh`, a pasted block) would pass every ⛔ step unread.
// Only the script's own test may pipe answers, through this variable; a dry run asks nothing, so it may run anywhere.
const PIPED_OK = process.env.CAESAR_LAUNCH_TEST_PIPED_ANSWERS === "1";
function needTerminal() {
  if (DRY || process.stdin.isTTY || PIPED_OK) return;
  console.log("FAIL a real run reads every answer from a person at the keyboard, and the answers here are piped in. Nothing was changed.");
  console.log("     הסקריפט לא ממשיך כשהתשובות מגיעות מקובץ או מצינור: כל צעד מחכה למישהו שקורא אותו וכותב yes. שום דבר לא השתנה.");
  process.exit(1);
}
async function main() {
  if (argv[0] === "rollback") {
    const what = argv[1], fn = ROLLBACKS[what];
    if (!fn) { console.log("usage: node tools/launch/launch.mjs rollback " + Object.keys(ROLLBACKS).join("|") + " [--dry-run]"); process.exit(what === "help" ? 0 : 2); }
    needTerminal();
    if (!DRY) { mkdirSync(LOG_DIR, { recursive: true }); logFile = join(LOG_DIR, "log.txt"); }
    await askYes({ id: "rollback " + what, he: fn[0], rollback: "—" });
    await fn[1](argv[2]);
    return;
  }
  needTerminal();

  COMMIT = opt("--commit") ? (() => { try { return git("rev-parse", "--verify", opt("--commit") + "^{commit}"); } catch { return ""; } })() : "";
  if (!DRY) { mkdirSync(LOG_DIR, { recursive: true }); logFile = join(LOG_DIR, "log.txt"); log(`\n==== launch ${new Date().toISOString()} commit ${COMMIT}`); }
  else log("DRY RUN: nothing is written, no command outside git and node runs, no request leaves this computer.");
  await preflight();
  if (failed && !DRY) { log(`\n${failed} check(s) failed: nothing was changed. Fix them and run again.`); process.exit(1); }
  const from = opt("--from");
  let i = from ? STEPS.findIndex((s) => s.id === from) : 0;
  if (i < 0) { log(`unknown --from ${from}; steps: ${STEPS.map((s) => s.id).join(", ")}`); process.exit(2); }
  if (from && i > STEPS.findIndex((s) => s.id === "api-old") && !DRY && !existsSync(OLD())) log("note: the old-tickets copy is gone; rollback api-old will need it (run --from old-tickets to make it again)");
  // --skip photo-check,model (26.12): steps left out of this run, shown with their line and passed by, never asked
  for (const id of opt("--skip").split(",").filter(Boolean)) SKIP.add(id);
  for (const id of SKIP) if (!STEPS.some((s) => s.id === id) || STEPS.find((s) => s.id === id).auto) { log(`--skip ${id}: not a launch step that asks (steps: ${STEPS.filter((s) => !s.auto).map((s) => s.id).join(", ")})`); process.exit(2); }
  await askDecisions(i);
  const asked = new Set();
  for (; i < STEPS.length; i++) {
    const step = STEPS[i];
    log(`\n== Step ${i + 1}/${STEPS.length}: ${step.id}${step.auto ? " (safe, runs by itself)" : ""}`);
    if (step.auto) { await step.do(step); continue; }
    if (SKIP.has(step.id)) { log(`⛔ ${step.he}`); log("   skipped (--skip)"); continue; }
    if (step.decide && DECIDED[step.id] === "skip") { log(`⛔ ${step.he}`); log(`   ביטול הצעד: ${step.rollback}`); log("   skipped (decided at the start)"); continue; }
    if (offNow(step)) { log(`⛔ ${step.he}`); log(`   ביטול הצעד: ${step.rollback}`); log("   " + step.offWhy); if (!DRY) continue; note("(dry run) its checks are walked anyway:"); }
    else if (step.group) {
      if (!asked.has(step.group)) { asked.add(step.group); await askGroup(step.group, STEPS.slice(i).filter((s) => s.group === step.group && !SKIP.has(s.id) && !(s.decide && DECIDED[s.id] === "skip") && !offNow(s))); }
      log(`⛔ ${step.he}`); log(`   ביטול הצעד: ${step.rollback}`); log("   (covered by the group's yes above)");
    } else if ((await askYes(step, { skip: step.skip })) === "skip") { log("   skipped"); continue; }
    await step.do(step);
  }
  log("");
  if (DRY) {
    log(failed ? `DRY RUN done: ${failed} check(s) would stop the real run before any change.` : "DRY RUN done: every step walked, nothing touched.");
    process.exit(failed ? 1 : 0);
  }
  log("The launch steps are done. For the first hour, run the runbook's 15-minute queries and watch the monitor workflow.");
}
main().catch((e) => { console.error("FAIL " + (e?.message || e)); process.exit(1); });
