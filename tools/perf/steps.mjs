// Speed and accessibility of every step of the customer flow on a slow phone, in a real (headless) browser.
// It walks the demo (sample venue) as an iPhone 13 on a slow 4G line (150 ms round trip, 1.6 Mbit/s down) with the CPU
// slowed 4x, like Lighthouse's mobile run, and for each screen prints how long it took to appear after the tap and how
// much was downloaded for it. On each screen it also runs axe-core (WCAG 2.1 A and AA) and prints what it finds.
// Every request that leaves the local server is blocked, so nothing reaches the server functions or costs money.
// Run:  python3 -m http.server 8080 &   then   node tools/perf/steps.mjs http://localhost:8080
// Needs the playwright and axe-core packages and Playwright's Chromium (the speed workflow installs them).
import { chromium, devices } from "playwright";
import { createRequire } from "node:module";
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices["iPhone 13"], locale: "he-IL", timezoneId: "Asia/Jerusalem" });
await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send("Network.enable");
await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
let bytes = 0, files = 0;
cdp.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength || 0; files++; });

const rows = [], issues = new Map();
const kb = (b) => Math.round(b / 1024) + " KB";
async function axe(screen) {
  // let fade-ins finish first, or axe reads a half-faded colour as poor contrast
  await page.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter(a => a.effect && a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))), new Promise(r => setTimeout(r, 3000))]));
  await page.waitForTimeout(300);
  if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ path: axePath });
  const r = await page.evaluate(() => window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] }));
  for (const v of r.violations) {
    const k = v.id, e = issues.get(k) || { help: v.help, impact: v.impact, screens: new Set(), nodes: new Map() };
    e.screens.add(screen);
    for (const n of v.nodes) if (e.nodes.size < 8) e.nodes.set(n.target.join(" "), (n.failureSummary || "").split("\n").slice(1, 2).join(" ").trim());
    issues.set(k, e);
  }
}
async function step(screen, act, appear) {
  const b0 = bytes, f0 = files, t0 = Date.now();
  await act();
  await appear.first().waitFor({ state: "visible", timeout: 60000 });
  await page.waitForLoadState("networkidle").catch(() => {});
  rows.push([screen, Date.now() - t0, bytes - b0, files - f0]);
  await axe(screen);
}

await step("home (first load)", () => page.goto(BASE + "/index.html"), page.getByRole("button", { name: "בואו נתחיל" }));
await step("photo", () => page.getByRole("button", { name: "בואו נתחיל" }).click(), page.getByRole("heading", { name: /צלמו את המקום|בחרו תמונה של המקום/ }));
await step("guests", () => page.getByRole("button", { name: /מקום לדוגמה/ }).click(), page.getByRole("heading", { name: "כמה אורחים?" }));
await step("sign-up", () => page.getByRole("button", { name: "להמשיך לשאלות על האירוע" }).click(), page.getByRole("heading", { name: "רגע לפני שממשיכים" }));
await page.getByRole("textbox", { name: "מייל" }).fill("test@example.com");
await page.getByRole("textbox", { name: "טלפון" }).fill("050-0000000");
const chat = page.getByRole("dialog", { name: "קיסר סטודיו" });
await step("chat", () => page.getByRole("button", { name: "להמשיך", exact: true }).click(), chat.getByText("איזה אירוע אתם מתכננים?"));
const bar = page.locator(".cartbar"), goOn = chat.getByRole("button", { name: "לראות את האירוע" });
// Layout shift while the chat runs (CLS, as Lighthouse counts it: shifts not within half a second of a tap, grouped in
// windows of at most 5 s with gaps under 1 s; the worst window is the score). Bubbles that move when a new line or new
// answer buttons arrive show here. Google calls 0.1 or less good.
await page.evaluate(() => { const w = window; w.__cls = { all: 0, worst: 0, cur: 0, start: 0, last: 0, n: 0 };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) { if (e.hadRecentInput) continue; const c = w.__cls; c.all += e.value; c.n++;
    if (e.startTime - c.last > 1000 || e.startTime - c.start > 5000) { c.cur = 0; c.start = e.startTime; } c.cur += e.value; c.last = e.startTime; c.worst = Math.max(c.worst, c.cur); } }).observe({ type: "layout-shift" }); });
const t0 = Date.now(), b0 = bytes, f0 = files;
for (const until = Date.now() + 120000; Date.now() < until;) {
  if (await goOn.isVisible() || await bar.first().isVisible()) break;
  const chip = chat.getByRole("group", { name: "תשובות מוכנות" }).getByRole("button").first();
  if (await chip.isVisible().catch(() => false)) await chip.click(); else await page.waitForTimeout(200);
}
const cls = await page.evaluate(() => window.__cls);
if (await goOn.isVisible()) await goOn.click();
await bar.first().waitFor({ state: "visible", timeout: 60000 });
await page.waitForLoadState("networkidle").catch(() => {});
rows.push(["chat answers → event list (includes the chat's typing pauses)", Date.now() - t0, bytes - b0, files - f0]);
await axe("event list");
await step("spec", () => bar.first().click(), page.getByRole("heading", { name: "המפרט שלכם" }));
await page.locator("#addr").fill("הרצל 1, תל אביב");
await page.locator("#date").fill(new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10));
await step("sent (demo)", async () => { await page.locator("#knob").click(); await page.waitForTimeout(300); await page.locator("#knob").click(); }, page.getByText("דמו: ככה נראה המסך אחרי השליחה"));
await browser.close();

console.log("\nstep on a slow phone (slow 4G, CPU 4x)          time     downloaded  files");
for (const [s, t, b, f] of rows) console.log(`${s.padEnd(46).slice(0, 46)} ${(t / 1000).toFixed(1).padStart(5)} s  ${kb(b).padStart(9)}  ${String(f).padStart(5)}`);
console.log(`total downloaded: ${kb(bytes)} in ${files} files`);
console.log(`\nchat screen layout shift (CLS): ${cls.worst.toFixed(3)} (worst 5-second window; ${cls.n} shifts, ${cls.all.toFixed(3)} in all). Good is 0.1 or less.`);
console.log(`\naccessibility (axe-core, WCAG 2.1 AA): ${issues.size ? issues.size + " kinds of problem" : "nothing found"}`);
for (const [k, e] of issues) {
  console.log(`- ${k} (${e.impact}): ${e.help}  [on: ${[...e.screens].join(", ")}]`);
  for (const [t, s] of e.nodes) console.log(`    ${t.slice(0, 120)}${s ? "  → " + s.slice(0, 160) : ""}`);
}
// a serious or critical accessibility problem fails the check (none on 13.12.2026)
if ([...issues.values()].some((e) => e.impact === "serious" || e.impact === "critical")) { console.log("FAIL: serious accessibility problems above"); process.exitCode = 1; }
