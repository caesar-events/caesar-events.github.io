// Post-deploy check (read-only). The go-live runbook runs it after every step:
//   sh tools/smoke.sh next                       all test copies + the test site (this commit on raw.githack.com)
//   sh tools/smoke.sh live --only api            one live function, right after deploying it
//   sh tools/smoke.sh live                       every live function + https://caesar-events.github.io/
// Options: --only api,visualize   --site <url>   --no-site   --no-console   --curl (automatic when HTTPS_PROXY is set)
// It only reads: GET to each function, GET/HEAD to every file the page loads, and (when Playwright is installed)
// one page load with every non-GET request blocked, so nothing is saved and no email goes out.
// Needs Node 22+. Nothing to install; the console check runs only if Playwright and its Chromium are already there.
// Results: ok, FAIL (exit code 1), warn (outside this deploy, exit code unchanged), skip (not checked here).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { execFile, execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FUNCTIONS = process.env.SMOKE_FUNCTIONS || "https://kizbawgcjjyhyvwvudgg.supabase.co/functions/v1";
const LIVE_SITE = "https://caesar-events.github.io/";
// The test site is raw.githack.com at this checkout's commit, with every test copy switched on.
const NEXT_QUERY = "?live=1&api=api-next&vizfn=visualize-next&chatfn=advise-next";
// Pictures a customer may make in a day (visualize, pano): 15 on live (Noam, 11.12.2026), 30 on the -next test copies.
export const PICTURES_PER_DAY = { live: 15, next: 30 };

// What each function's GET must say. Every check returns null when fine, or a short reason.
const has = (k, want) => (d) => (d[k] === want ? null : `${k} is ${JSON.stringify(d[k])}, expected ${JSON.stringify(want)}`);
export const FUNCTION_CHECKS = {
  api: (t) => [has("ok", true), has("verify_email", true),
    ...(t === "live"
      ? [has("mail", true), has("rep", true), (d) => (d.next ? "live api shows the test-only 'next' block" : null)]
      : [(d) => (d.next ? null : "no 'next' block: is this really api-next?"),
         (d) => (d.next && d.next.rep > 0 ? null : "next.rep is 0: the test rep address is not set"),
         (d) => (d.next && d.next.test_list > 0 ? null : "next.test_list is 0: test mail would go nowhere")])],
  advise: () => [has("enabled", true), has("signup_required", true)],
  visualize: (t) => [has("verified_only", true), has("per_person_per_day", PICTURES_PER_DAY[t]), (d) => (d.provider ? null : "no provider")],
  pano: (t) => [has("enabled", true), has("verified_only", true), has("per_person_per_day", PICTURES_PER_DAY[t])],
  admin: () => [has("enabled", true)],
};
// Shown next to "ok" so the person running it sees the numbers, not only a pass.
const SHOW = { api: ["mail", "rep", "crm", "next"], advise: ["enabled", "profile"], visualize: ["provider", "per_person_per_day", "tickets"], pano: ["per_person_per_day", "tickets"], admin: ["enabled"] };
// admin-next (#294) is the back office test copy; its GET answers {enabled:true} like the live one.
const NAMES = { live: ["api", "advise", "visualize", "pano", "admin"], next: ["api", "advise", "visualize", "pano", "admin"] };

// Every same-site file a page names: src/href attributes, quoted paths into the app's folders, the manifest's icons.
// Files the page asks for that may not be in the repo yet, because the page falls back without them: the sample venue's
// emptied copy (viz 26.12, made once by one paid picture; until then the sample photo itself is sent, tests/viz-sample-empty.test.js).
// Take a name off this list once its file is in the repo.
export const MAY_BE_MISSING = ["assets/venue-empty.jpg", "engine/floor-sizes.json"];
export function localRefs(html) {
  const out = new Set();
  const keep = (p) => {
    p = p.trim().split("#")[0].split("?")[0];
    if (!p || /^(https?:|data:|blob:|mailto:|tel:|javascript:|\/\/)/i.test(p) || p.includes("${") || p.includes("'+") || /\s/.test(p)) return;
    p = p.replace(/^\.\//, "").replace(/^\//, "");
    if (MAY_BE_MISSING.includes(p) && !existsSync(new URL("../" + p, import.meta.url))) return;
    out.add(p);
  };
  for (const m of html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) keep(m[1]);
  for (const m of html.matchAll(/["'(]((?:assets|ui|chat|viz|engine|spec)\/[A-Za-z0-9_./-]+\.[a-z0-9]{2,6})["')]/g)) keep(m[1]);
  return [...out].sort();
}
// Files a script loads later, which index.html never names: chat.js loads chat/lang.js for a chat in another language (14.12);
// ui/catalog.js (named in index.html) loads ui/catalog.css and engine/site-catalog.json (UX 23.12).
export const LATER_FILES = ["chat/lang.js", "ui/catalog.css", "engine/site-catalog.json"];
export const manifestRefs = (json) => (Array.isArray(json?.icons) ? json.icons.map((i) => String(i.src || "")).filter(Boolean) : []);
// catalog.json keeps its products as an object by id (an array is read the same way).
export const catalogRefs = (json) => {
  const items = json?.items && typeof json.items === "object" ? Object.values(json.items) : [];
  return [...new Set(items.map((i) => String(i?.img || "")).filter((p) => p && !/^https?:/.test(p)))];
};
// Product pictures that live on Caesar's own website (caesarevents.com), not in this repo.
export const catalogOutside = (json) => {
  const items = json?.items && typeof json.items === "object" ? Object.values(json.items) : [];
  return [...new Set(items.map((i) => String(i?.img || "")).filter((p) => /^https:\/\//.test(p)))];
};
// The 3D models load by name at run time (viz/models/m-<name>.glb), so they are listed from this checkout.
export const modelRefs = (root = ROOT) => {
  const d = join(root, "viz/models");
  return existsSync(d) ? readdirSync(d).filter((f) => /^m-.+\.(glb|usdz)$/.test(f)).map((f) => "viz/models/" + f).sort() : [];
};

const results = [];
const report = (state, what, note = "") => { results.push(state); console.log(`${state.padEnd(4)} ${what}${note ? ": " + note : ""}`); };
// Node's own fetch ignores HTTPS_PROXY, so behind a proxy (some build machines and cloud sessions) every request fails.
// There, and with --curl, each request goes through curl, which uses the proxy and its certificates as the machine does.
const USE_CURL = process.argv.includes("--curl") || !!(process.env.HTTPS_PROXY || process.env.https_proxy);
const curl = (args) => new Promise((ok) => execFile("curl", ["-sS", "-L", "--max-time", "20", ...args], { maxBuffer: 32 << 20 }, (e, out, err) => ok({ e, out: String(out), err: String(err || (e && e.message) || "") })));
async function viaCurl(url, opt) {
  if (opt.method === "HEAD" || opt.statusOnly) { // only the answer's number is needed: no body is kept
    const r = await curl([...(opt.method === "HEAD" ? ["-I"] : []), "-o", "/dev/null", "-w", "%{http_code}", String(url)]);
    const status = Number(r.out.trim().slice(-3));
    if (!status) throw new Error(r.err.trim().split("\n").pop() || "curl failed");
    return { status, ok: status >= 200 && status < 300, json: async () => null, text: async () => "" };
  }
  const r = await curl(["-w", "\n%{http_code}", String(url)]);
  const cut = r.out.lastIndexOf("\n"), status = Number(r.out.slice(cut + 1));
  if (!status) throw new Error(r.err.trim().split("\n").pop() || "curl failed");
  const body = r.out.slice(0, cut);
  return { status, ok: status >= 200 && status < 300, json: async () => JSON.parse(body), text: async () => body };
}
const timed = (url, opt = {}) => USE_CURL ? viaCurl(url, opt) : fetch(url, { redirect: "follow", signal: AbortSignal.timeout(20000), ...opt });

async function checkFunction(target, name) {
  const fn = target === "next" ? name + "-next" : name;
  let d;
  try {
    const r = await timed(`${FUNCTIONS}/${fn}`);
    if (r.status !== 200) return report("FAIL", fn, `GET answered ${r.status}`);
    d = await r.json();
  } catch (e) { return report("FAIL", fn, `GET failed (${String(e.message || e).slice(0, 80)})`); }
  const bad = FUNCTION_CHECKS[name](target).map((c) => c(d)).filter(Boolean);
  const shown = SHOW[name].filter((k) => k in d).map((k) => `${k}=${JSON.stringify(d[k])}`).join(" ");
  bad.length ? report("FAIL", fn, bad.join("; ")) : report("ok", fn, shown);
}

async function status(url) {
  try {
    let r = await timed(url, { method: "HEAD" });
    if (r.status === 405 || r.status === 501 || r.status === 403) r = await timed(url, { statusOnly: true }); // some CDNs refuse HEAD
    return r.status;
  } catch (e) { return String(e.message || e).slice(0, 60); }
}

async function checkSite(site) {
  let html;
  try {
    const r = await timed(site);
    if (r.status !== 200) return report("FAIL", "site " + site, `answered ${r.status}`);
    html = await r.text();
  } catch (e) { return report("FAIL", "site " + site, String(e.message || e).slice(0, 80)); }
  report("ok", "site " + site);
  const base = new URL(".", site.split("?")[0]);
  const getJson = async (p) => { try { const r = await timed(new URL(p, base)); return r.ok ? await r.json() : null; } catch { return null; } };
  const files = new Set([...localRefs(html), ...LATER_FILES, "engine/rules.json", "engine/catalog.json", ...modelRefs()]);
  if (files.has("manifest.webmanifest")) manifestRefs(await getJson("manifest.webmanifest")).forEach((p) => files.add(p));
  const cat = await getJson("engine/catalog.json");
  if (!cat) report("FAIL", "engine/catalog.json", "not readable, so the product pictures were not checked");
  catalogRefs(cat).forEach((p) => files.add(p));
  const list = [...files].sort(), bad = [];
  for (let i = 0; i < list.length; i += 8) {
    const got = await Promise.all(list.slice(i, i + 8).map((p) => status(new URL(p, base).href)));
    got.forEach((s, j) => { if (s !== 200) bad.push(`${list[i + j]} (${s})`); });
  }
  bad.length ? report("FAIL", `site files: ${bad.length} of ${list.length} missing`, bad.slice(0, 15).join(", ") + (bad.length > 15 ? " ..." : ""))
    : report("ok", `site files: all ${list.length} answer 200`, "scripts, ui/ui.css, chat/, viz/, engine/, spec/, product pictures, 3D models, icons");
  // Pictures on Caesar's website: if these break, the product cards show no photo.
  const outside = catalogOutside(cat), badOut = [];
  for (let i = 0; i < outside.length; i += 8) {
    const got = await Promise.all(outside.slice(i, i + 8).map((u) => status(u)));
    got.forEach((s, j) => { if (s !== 200) badOut.push(`${decodeURIComponent(outside[i + j].split("/").pop())} (${s})`); });
  }
  if (outside.length) badOut.length ? report("warn", `product pictures on caesarevents.com: ${badOut.length} of ${outside.length} missing`, badOut.slice(0, 10).join(", "))
    : report("ok", `product pictures on caesarevents.com: all ${outside.length} answer 200`);
}

// One page load in headless Chromium. Every request other than GET/HEAD is blocked (no order, no event, no email).
async function checkConsole(site) {
  let pw;
  try { pw = await import("playwright"); } catch { return report("skip", "console", "Playwright is not installed (optional: npm i --no-save playwright && npx playwright install chromium); open the page and look at the console by hand"); }
  let browser;
  try { browser = await pw.chromium.launch(); } catch { return report("skip", "console", "Playwright has no Chromium here (npx playwright install chromium); check the console by hand"); }
  const errors = [], blocked = [];
  try {
    const page = await browser.newPage();
    await page.route("**/*", (route) => {
      const m = route.request().method();
      if (m === "GET" || m === "HEAD") return route.continue();
      blocked.push(m + " " + route.request().url().replace(/\?.*/, ""));
      return route.abort();
    });
    page.on("console", (m) => { if (m.type() === "error" && !/net::ERR_FAILED/.test(m.text())) errors.push(m.text()); });
    page.on("pageerror", (e) => errors.push(String(e.message || e)));
    await page.goto(site, { waitUntil: "load", timeout: 30000 });
    await page.waitForTimeout(4000);
  } catch (e) { errors.push("page did not load: " + String(e.message || e).slice(0, 100)); }
  await browser.close();
  if (blocked.length) console.log(`info blocked ${blocked.length} write request(s) the page tried on load (nothing was sent): ${[...new Set(blocked)].slice(0, 5).join(", ")}`);
  errors.length ? report("FAIL", `console: ${errors.length} error(s)`, errors.slice(0, 5).join(" | ").slice(0, 400)) : report("ok", "console: no errors on load");
}

async function main(argv) {
  const target = argv[0];
  if (target !== "next" && target !== "live") {
    console.log("usage: sh tools/smoke.sh next|live [--only api,visualize] [--site <url>] [--no-site] [--no-console] [--curl]");
    process.exit(2);
  }
  const opt = (k) => { const i = argv.indexOf(k); return i > 0 ? argv[i + 1] : undefined; };
  const only = opt("--only")?.split(",").map((s) => s.trim()).filter(Boolean);
  for (const n of only || []) if (!NAMES[target].includes(n) && n !== "site") { console.log(`unknown name "${n}" for ${target}: ${NAMES[target].join(", ")}, site`); process.exit(2); }
  let site = opt("--site");
  if (!site) {
    if (target === "live") site = LIVE_SITE;
    else { const sha = execSync("git rev-parse HEAD", { cwd: ROOT }).toString().trim(); site = `https://raw.githack.com/caesar-events/caesar-events.github.io/${sha}/index.html${NEXT_QUERY}`; }
  }
  console.log(`smoke check, ${target}, read-only (${new Date().toISOString()})`);
  for (const n of NAMES[target]) if (!only || only.includes(n)) await checkFunction(target, n);
  if (!argv.includes("--no-site") && (!only || only.includes("site"))) {
    await checkSite(site);
    if (!argv.includes("--no-console")) await checkConsole(site);
  }
  const fails = results.filter((s) => s === "FAIL").length, warns = results.filter((s) => s === "warn").length;
  if (warns) console.log(`${warns} warning(s): outside this deploy (Caesar's website); tell the team, no rollback needed`);
  console.log(!fails ? "all checks passed" : target === "live" ? `${fails} check(s) failed: stop, and follow this step's rollback in go-live-runbook.md` : `${fails} check(s) failed: fix on the test copies before anything goes live`);
  process.exit(fails ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) main(process.argv.slice(2));
