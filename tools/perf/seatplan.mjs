// The seating drawing on a LOW-END phone (Moto G4 profile, CPU 4x slower, slow 4G), for a big event: the demo walk with
// ?maxg=400 and the slider at 400 guests, round tables (the most chairs to draw). It prints, and holds to BUDGET:
// - spec: the tap on the list's bar until the spec screen shows the drawing (first draw, with the rest of the screen)
// - build: one call of seatPlan() (the engine's list and the drawing's SVG text), the median of 7
// - scroll: the spec screen scrolled down over the drawing and back, frames slower than 50 ms (janky) and the worst frame
// - viewer: planOpen(), the full-screen drawing, until it is painted
// - png: planPng(), the PNG the rep gets with the order (made on the phone while sending)
// Nothing reaches a server: outside requests are blocked.
// Run:  node tools/perf/serve.mjs 8080 &   then   node tools/perf/seatplan.mjs http://localhost:8080
// Needs the playwright package and its Chromium (the speed workflow installs them).
import { chromium, devices } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
const GUESTS = 400;
// Budgets (14.12, first numbers from CI to follow; wide on purpose, a shared runner's times move).
// First CI run (14.12, c25bc16): spec 286 ms, build 1.1 ms, 0 janky frames, worst 17 ms, viewer 70 ms, PNG 304 ms.
// The budget is about 5x that, so a real slowdown fails the run while a noisy runner does not.
const BUDGET = { spec: 1500, build: 10, jank: 3, worst: 100, viewer: 400, png: 1500 };

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices["Moto G4"], locale: "he-IL", timezoneId: "Asia/Jerusalem" });
await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send("Network.enable");
await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
await ctx.addInitScript(() => {
  window.__long = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ type: "longtask", buffered: true }); } catch {}
});
const out = [], over = [];
const row = (what, v, unit, max, note = "") => { out.push([what, v, unit, note]); if (max !== undefined && v > max) over.push(`${what} ${v} ${unit} > budget ${max} ${unit}`); };

try {
  await page.goto(`${BASE}/index.html?maxg=${GUESTS}`);
  await page.getByRole("button", { name: "להתחיל מתמונה" }).click();
  await page.getByRole("button", { name: /מקום לדוגמה/ }).click();
  await page.getByRole("heading", { name: "כמה אורחים?" }).waitFor();
  const g = page.getByRole("slider", { name: "מספר אורחים" });
  await g.fill(String(GUESTS)); await g.dispatchEvent("change");
  await page.getByRole("button", { name: "להמשיך לשאלות על האירוע" }).click();
  await page.getByRole("textbox", { name: "מייל" }).fill("test@example.com");
  await page.getByRole("textbox", { name: "טלפון" }).fill("050-0000000");
  await page.getByRole("button", { name: "להמשיך", exact: true }).click();
  const chat = page.getByRole("dialog", { name: "קיסר סטודיו" });
  await chat.getByText("איזה אירוע אתם מתכננים?").waitFor({ timeout: 60000 });
  const bar = page.locator(".cartbar"), goOn = chat.getByRole("button", { name: "לראות את האירוע" });
  for (const until = Date.now() + 150000; Date.now() < until;) {
    if (await goOn.isVisible() || await bar.first().isVisible()) break;
    const chips = chat.getByRole("group", { name: "תשובות מוכנות" }).last().getByRole("button");
    const c = await chips.count().catch(() => 0);
    // the first answer, except a chip that names round tables, which is taken when offered (more chairs to draw)
    if (c) { const names = await chips.allTextContents(); const r = names.findIndex((t) => /עגול/.test(t)); await chips.nth(r >= 0 ? r : 0).click().catch(() => {}); }
    else await page.waitForTimeout(200);
  }
  if (await goOn.isVisible()) await goOn.click();
  await bar.first().waitFor({ timeout: 90000 });
  await page.waitForTimeout(1500);

  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.evaluate(() => { window.__long = []; });
  const t0 = Date.now();
  await bar.first().click();
  await page.locator("#scr .splan svg").first().waitFor({ state: "visible", timeout: 60000 });
  const spec = Date.now() - t0;
  const longSpec = await page.evaluate(() => window.__long.slice());
  const info = await page.evaluate(() => { const s = document.querySelector("#scr .splan svg"); return { guests: S.guests, nodes: s ? s.querySelectorAll("*").length : 0, h: s ? Math.round(s.getBoundingClientRect().height) : 0 }; });
  row("spec screen with the drawing", spec, "ms", BUDGET.spec, `${info.guests} guests, ${info.nodes} drawing elements, ${info.h}px tall; long tasks ${longSpec.join(", ") || "none"} ms`);

  const build = await page.evaluate(() => { const t = []; for (let i = 0; i < 7; i++) { const a = performance.now(); seatPlan(); t.push(performance.now() - a); } t.sort((x, y) => x - y); return Math.round(t[3] * 10) / 10; });
  row("seatPlan() once", build, "ms", BUDGET.build);

  // scroll the screen so the drawing passes the view, then back, counting frames
  const sc = await page.evaluate(async () => {
    const el = document.getElementById("scr"), svg = document.querySelector("#scr .splan svg");
    const top = svg.getBoundingClientRect().top + el.scrollTop - 200, end = top + svg.getBoundingClientRect().height + 400;
    el.scrollTop = Math.max(0, top - 400);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const gaps = []; let last = performance.now(), y = el.scrollTop, dir = 1;
    await new Promise((done) => {
      const f = (now) => {
        gaps.push(now - last); last = now;
        y += dir * 40; if (y >= end) dir = -1;
        el.scrollTop = y;
        if (dir < 0 && y <= top - 400) return done();
        requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
    gaps.shift();
    return { frames: gaps.length, jank: gaps.filter((g) => g > 50).length, worst: Math.round(Math.max(...gaps)), avg: Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) };
  });
  row("scroll over the drawing: janky frames", sc.jank, "frames", BUDGET.jank, `of ${sc.frames}, average ${sc.avg} ms a frame`);
  row("scroll over the drawing: worst frame", sc.worst, "ms", BUDGET.worst);

  const viewer = await page.evaluate(() => new Promise((r) => { const a = performance.now(); planOpen(); requestAnimationFrame(() => requestAnimationFrame(() => { const v = performance.now() - a; planClose(); r(Math.round(v)); })); }));
  row("full-screen drawing opens", viewer, "ms", BUDGET.viewer);

  const png = await page.evaluate(async () => { const a = performance.now(); const d = await planPng(); return { ms: Math.round(performance.now() - a), kb: d ? Math.round(d.length * 3 / 4 / 1024) : 0 }; });
  row("PNG for the rep (while sending)", png.ms, "ms", BUDGET.png, png.kb ? `${png.kb} KB` : "no PNG made");
} catch (e) {
  over.push("the walk did not finish: " + String(e.message || e).split("\n")[0]);
}
await browser.close();
console.log(`\nseating drawing, ${GUESTS} guests (Moto G4, CPU 4x, slow 4G)\nwhat                                      value`);
for (const [w, v, u, n] of out) console.log(`${w.padEnd(40)} ${String(v).padStart(6)} ${u}${n ? "   " + n : ""}`);
if (over.length) { console.log("\nFAIL (tools/perf/seatplan.mjs BUDGET):\n- " + over.join("\n- ")); process.exitCode = 1; }
else console.log("\nthe seating drawing is within its speed budget");
