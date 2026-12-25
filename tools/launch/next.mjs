// The test copies (api-next, admin-next, advise-next, visualize-next, pano-next) brought up to this checkout, one by
// one, each read back and checked before the next. The live functions (api, admin, advise, visualize, pano) are never
// touched, and nothing writes the database. Plan and checks: caesar/next-redeploy-plan.md; what changes:
// caesar/prep-24-12-api-next-and-pictures.md.
//   node tools/launch/next.mjs --dry-run            walk every step, touch nothing
//   node tools/launch/next.mjs                       redeploy the five copies, in the plan's order
//   node tools/launch/next.mjs --only api            one copy
//   node tools/launch/next.mjs rollback api          that copy back to what ran before (the backup this script took)
// It asks once ("yes") before it starts, and once for the test address that api-next mails (kept out of git: it goes
// into the staged copy only, as TEST_FALLBACK). Before each deploy it downloads the copy as it runs now into
// ~/caesar-next-backup/<slug>/ (on this computer only), and a failed check stops it and prints the rollback, which
// deploys that backup back. Without a backup, rollback uses caesar/rollback-next/ (--caesar-dir).
// Needs: Node 22+, the Supabase CLI logged in (supabase login), a computer that reaches supabase.co, and a clean
// checkout of the commit to deploy. TICKET_SECRET must stay unset unless all five copies are redeployed (the plan's caution).
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REF = "kizbawgcjjyhyvwvudgg";
const FN_URL = `https://${REF}.supabase.co/functions/v1`;
const ORDER = ["api", "admin", "advise", "visualize", "pano"]; // the plan's order (section 4)
const SAVED = { api: "api-next-v44", admin: "admin-next-v6", advise: "advise-next-v16", visualize: "visualize-next-v12", pano: "pano-next-v9" };
const FALLBACK_GIT = 'const TEST_FALLBACK = "";';
const FALLBACK_SAVED = "__PUT_TEST_ADDRESS_BACK__";

const argv = process.argv.slice(2);
const flag = (n) => argv.includes(n);
const opt = (n, d = "") => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : d; };
const DRY = flag("--dry-run");
const BACKUP = opt("--backup-dir", join(homedir(), "caesar-next-backup"));
const CAESAR = opt("--caesar-dir", existsSync("/mnt/project-files/caesar") ? "/mnt/project-files/caesar" : join(homedir(), "caesar"));

const log = (s = "") => console.log(s);
const ok = (s) => log("ok   " + s);
const note = (s) => log("     " + s);
const die = (s, fn) => {
  log(""); log("FAIL " + s);
  if (fn) { log(`הבדיקה נכשלה, ו-${fn}-next נשאר בגרסה החדשה. כדי להחזיר אותו לגרסה הקודמת:`); log(`   node tools/launch/next.mjs rollback ${fn}`); }
  process.exit(1);
};
const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8" }).trim();
function run(cmd, args, { cwd = ROOT } = {}) {
  if (DRY) { note(`(dry run) would run: ${cmd} ${args.join(" ")}`); return { status: 0, out: "" }; }
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8" });
  return { status: r.status ?? 1, out: (r.stdout || "") + (r.stderr || "") };
}
const onPath = (c) => (process.env.PATH || "").split(delimiter).some((d) => d && existsSync(join(d, c)));

let stdinLines = null;
function ask(prompt) {
  process.stdout.write(prompt);
  if (!stdinLines) stdinLines = process.stdin.isTTY ? null : readFileSync(0, "utf8").split("\n");
  if (stdinLines) { const a = (stdinLines.shift() ?? "").trim(); process.stdout.write(a + "\n"); return Promise.resolve(a); }
  return new Promise((res) => { process.stdin.resume(); process.stdin.once("data", (b) => { process.stdin.pause(); res(b.toString("utf8").trim()); }); });
}
const isAddress = (a) => /^[^@\s"\\]+@[^@\s"\\]+\.[^@\s"\\]+$/.test(a);

// The files of one copy, from the same list the launch uses (tools/deploy-files.mjs).
function filesOf(fn) {
  const out = execFileSync("node", [join(ROOT, "tools/deploy-files.mjs"), fn], { cwd: ROOT, encoding: "utf8" }).trim();
  if (!/^index\.ts( |$)/.test(out)) throw new Error(out);
  return out.split(" ");
}
// A folder that holds supabase/functions/<slug>/ with these files; the api copy gets the test address.
function stage(slug, from, files, fill) {
  const wd = mkdtempSync(join(tmpdir(), "next-"));
  for (const f of files) {
    const to = join(wd, "supabase", "functions", slug, f); mkdirSync(dirname(to), { recursive: true });
    copyFileSync(join(from, f), to);
  }
  if (fill) {
    const p = join(wd, "supabase", "functions", slug, "index.ts"), s = readFileSync(p, "utf8");
    const n = s.split(fill.from).length - 1;
    if (n !== 1) die(`index.ts of ${slug} has ${n} test-address lines, not 1`);
    writeFileSync(p, s.replace(fill.from, fill.to));
  }
  return wd;
}
// every file under a folder, as paths relative to it
const walk = (d, pre = "") => readdirSync(d).flatMap((f) => statSync(join(d, f)).isDirectory() ? walk(join(d, f), pre + f + "/") : [pre + f]);
function backup(slug, fn) {
  const to = join(BACKUP, slug);
  if (DRY) { note(`(dry run) would save ${slug} as it runs now into ${to}`); return; }
  rmSync(to, { recursive: true, force: true }); mkdirSync(to, { recursive: true });
  let r = run("supabase", ["functions", "download", slug, "--project-ref", REF, "--workdir", to]);
  if (r.status) r = run("supabase", ["functions", "download", slug, "--project-ref", REF, "--workdir", to, "--use-api"]);
  const dir = join(to, "supabase", "functions", slug);
  if (r.status || !existsSync(join(dir, "index.ts"))) die(`could not save ${slug} as it runs now, so nothing was deployed: ${r.out.trim().slice(0, 300)}`);
  ok(`${slug} as it runs now is saved (${walk(dir).length} files, ${to})`);
}
const unescape = (s) => s.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
function readBack(slug, wd, files, fn) {
  if (DRY) { note(`(dry run) would download ${slug} and compare ${files.length} files`); return; }
  const back = mkdtempSync(join(tmpdir(), "back-"));
  let r = run("supabase", ["functions", "download", slug, "--project-ref", REF, "--workdir", back]);
  if (r.status) r = run("supabase", ["functions", "download", slug, "--project-ref", REF, "--workdir", back, "--use-api"]);
  if (r.status) die(`could not download ${slug}: ${r.out.trim().slice(0, 300)}`, fn);
  for (const f of files) {
    const want = readFileSync(join(wd, "supabase", "functions", slug, f), "utf8");
    const p = join(back, "supabase", "functions", slug, f);
    if (!existsSync(p)) die(`${slug}/${f} is missing from the deployed copy`, fn);
    const got = readFileSync(p, "utf8");
    if (got !== want && unescape(got) !== unescape(want)) die(`${slug}/${f} differs from what was sent`, fn);
  }
  ok(`${slug}: all ${files.length} files read back the same`);
  rmSync(back, { recursive: true, force: true });
}
async function get(slug, q = "") {
  const r = await fetch(`${FN_URL}/${slug}${q}`).catch((e) => ({ ok: false, statusText: String(e) }));
  return r.ok ? r.json().catch(() => null) : null;
}
// The plan's checks after each copy (section 4), read from the copy's own GET and ?health=1.
const CHECKS = {
  api: (d, stamp) => d.engine === stamp && d.human === false && d.next && d.next.rep >= 1 && d.next.test_list >= 1 && d.next.builtin === true,
  admin: () => true,
  advise: (d) => d.chat === "focused" && d.profile === 1,
  visualize: (d) => d.same_job_not_remade === true && d.updates_previous_picture === true && d.floor_check === false && d.verified_only === true,
  pano: (d) => d.one_run_per_picture === true && d.verified_only === true,
};
async function check(fn, stamp) {
  const slug = fn + "-next";
  if (DRY) { note(`(dry run) would GET ${slug} and ${slug}?health=1`); return; }
  const h = await get(slug, "?health=1");
  if (!h || !h.ok || !h.db || (h.missing || []).length) die(`${slug} health: ${JSON.stringify(h).slice(0, 300)}`, fn);
  ok(`${slug} health: ok, db, nothing missing`);
  if (fn === "admin") return;
  const d = await get(slug);
  if (!d || !CHECKS[fn](d, stamp)) die(`${slug} answers differently than the plan expects: ${JSON.stringify(d).slice(0, 300)}`, fn);
  ok(`${slug} answers as the plan expects`);
}
async function deployOne(fn, address, stamp) {
  const slug = fn + "-next", files = filesOf(fn);
  log(""); log(`${slug}: ${files.length} files`);
  const wd = stage(slug, join(ROOT, "supabase", "functions", fn), files, fn === "api" ? { from: FALLBACK_GIT, to: `const TEST_FALLBACK = ${JSON.stringify(address)};` } : null);
  backup(slug, fn);
  const r = run("supabase", ["functions", "deploy", slug, "--project-ref", REF, "--no-verify-jwt", "--use-api"], { cwd: wd });
  if (r.status) die(`the deploy of ${slug} failed: ${r.out.trim().slice(-400)}`, fn);
  ok(`${slug} deployed${DRY ? " (dry run: not really)" : ""}`);
  readBack(slug, wd, files, fn);
  await check(fn, stamp);
  rmSync(wd, { recursive: true, force: true });
}
async function rollback(fn) {
  if (!SAVED[fn]) die(`no copy named ${fn}; one of: ${ORDER.join(", ")}`);
  const slug = fn + "-next", mine = join(BACKUP, slug, "supabase", "functions", slug);
  let wd;
  if (existsSync(join(mine, "index.ts"))) { // the backup taken just before this script's deploy: deploy it as it was
    wd = stage(slug, mine, walk(mine), null);
    log(`${slug}: back to what ran before (${mine})`);
  } else {
    const dir = join(CAESAR, "rollback-next", SAVED[fn]);
    if (!existsSync(join(dir, "FILES.txt"))) die(`no backup of ${slug} on this computer (${mine}) and no saved copy (${dir}); pass --backup-dir or --caesar-dir`);
    const files = readFileSync(join(dir, "FILES.txt"), "utf8").split("\n").map((l) => l.split("\t")).filter((p) => p.length === 2 && /^[\w./-]+$/.test(p[0])).map((p) => p[0]);
    let fill = null;
    if (fn === "api") {
      const a = await ask("כתובת הבדיקה שהעותק ישלח אליה / the test address: ");
      if (!isAddress(a)) die("that is not an email address, so nothing was done");
      fill = { from: FALLBACK_SAVED, to: a };
    }
    wd = stage(slug, dir, files, fill);
    log(`${slug}: back to the saved ${SAVED[fn]}`);
  }
  if (await ask(`כדי להחזיר את ${slug} כתבו yes / type yes to roll ${slug} back: `) !== "yes") { log("לא הוחזר, ושום דבר לא השתנה. / Not rolled back; nothing changed."); process.exit(1); }
  const r = run("supabase", ["functions", "deploy", slug, "--project-ref", REF, "--no-verify-jwt", "--use-api"], { cwd: wd });
  if (r.status) die(`the rollback deploy of ${slug} failed: ${r.out.trim().slice(-400)}`);
  ok(`${slug} is back`);
  rmSync(wd, { recursive: true, force: true });
}
async function main() {
  if (argv[0] === "rollback") { await rollback(argv[1] || ""); return; }
  const only = opt("--only");
  const fns = only ? [only] : ORDER;
  if (only && !ORDER.includes(only)) die(`--only takes one of: ${ORDER.join(", ")}`);
  log("עותקי הבדיקה של השרת / the test copies: " + fns.map((f) => f + "-next").join(", "));
  log("האתר החי לא משתנה, ושום דבר לא נכתב במסד הנתונים. / Live functions and the database are not touched.");
  // before anything: Node, the CLI, a clean checkout, and the engine stamp this checkout answers with
  if (+process.versions.node.split(".")[0] < 22) die(`Node 22 or newer is needed (this is ${process.versions.node})`);
  if (!DRY && !onPath("supabase")) die("the Supabase CLI is not installed (https://supabase.com/docs/guides/cli)");
  if (!DRY && run("supabase", ["projects", "list"]).status) die("the Supabase CLI is not logged in: run `supabase login` first");
  if (git("status", "--porcelain")) { if (DRY) note("(dry run) this checkout has changes; a real run stops here"); else die("this checkout has changes; deploy from a clean one"); }
  const stamp = (readFileSync(join(ROOT, "supabase/functions/api/engine/stamp.ts"), "utf8").match(/ENGINE_STAMP = "([0-9a-f]+)"/) || [])[1];
  ok(`checkout ${git("rev-parse", "--short=8", "HEAD")}, engine stamp ${stamp}`);
  for (const fn of fns) filesOf(fn); // every list resolves before the first deploy
  let address = "";
  if (fns.includes("api")) {
    address = await ask("כתובת הבדיקה שעותק הבדיקה ישלח אליה (לא נשמרת ב-git) / the test address api-next mails: ");
    if (!isAddress(address)) die("that is not an email address, so nothing was done");
  }
  const a = await ask("כדי להתחיל כתבו yes / type yes to start: ");
  if (a !== "yes") { log("לא התחלנו, ושום דבר לא השתנה. / Not started; nothing changed."); process.exit(1); }
  for (const fn of fns) await deployOne(fn, address, stamp);
  log("");
  log("עותקי הבדיקה מעודכנים ונבדקו. / The test copies are up to date and checked.");
  log("Next, by hand on the test link: the plan's section 4 item 1b and section 6 (mail equals the phone).");
}
main().catch((e) => die(e && e.stack || String(e)));
