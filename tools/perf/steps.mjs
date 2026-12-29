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
let bytes = 0, files = 0, img = 0, js = 0;
const kind = new Map(), early3d = [];
cdp.on("Network.responseReceived", (e) => { kind.set(e.requestId, e.type); if (/model-viewer|\.glb|\.usdz/.test(e.response.url)) early3d.push(e.response.url); });
cdp.on("Network.loadingFinished", (e) => { const b = e.encodedDataLength || 0, k = kind.get(e.requestId); bytes += b; files++; if (k === "Image") img += b; else if (k === "Script") js += b; });
// layout shift on each screen (CLS without the shifts that follow a tap), read from the page itself
await ctx.addInitScript(() => {
  window.__cls = 0; window.__who = {};
  const name = (n) => !n || !n.tagName ? "text" : n.tagName.toLowerCase() + (n.id ? "#" + n.id : "") + (typeof n.className === "string" && n.className.trim() ? "." + n.className.trim().split(/\s+/).slice(0, 2).join(".") : "");
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) { window.__cls += e.value; for (const s of e.sources || []) { const k = name(s.node); window.__who[k] = (window.__who[k] || 0) + e.value; } } }).observe({ type: "layout-shift", buffered: true }); } catch (e) {}
});
const movers = [];
// the shift on a screen, and (when it is noticeable) which elements moved most, for the table's notes
const cls = async (screen) => { const r = await page.evaluate(() => { const v = window.__cls || 0, w = window.__who || {}; window.__cls = 0; window.__who = {}; return [v, w]; }).catch(() => [0, {}]);
  if (screen && r[0] >= 0.05) movers.push(`${screen}: ` + Object.entries(r[1]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${v.toFixed(3)}`).join(", "));
  return r[0]; };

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
  const b0 = bytes, f0 = files, i0 = img, j0 = js, t0 = Date.now();
  await act();
  await appear.first().waitFor({ state: "visible", timeout: 60000 });
  await page.waitForLoadState("networkidle").catch(() => {});
  rows.push([screen, Date.now() - t0, bytes - b0, files - f0, img - i0, js - j0, await cls(screen)]);
  await axe(screen);
}

await step("home (first load)", () => page.goto(BASE + "/index.html"), page.getByRole("button", { name: "להתחיל מתמונה" }));
// release 11 (Noam 28.12): the brown button opens sign-up first, then the photo
await step("sign-up", () => page.getByRole("button", { name: "להתחיל מתמונה" }).click(), page.getByRole("heading", { name: "נרשמים ומתחילים" }));
await page.getByRole("textbox", { name: "מייל" }).fill("test@example.com");
await page.getByRole("textbox", { name: "טלפון" }).fill("050-0000000");
await step("photo", () => page.getByRole("button", { name: /^(להמשיך|לשלוח לי קוד)$/ }).click(), page.getByRole("heading", { name: /צלמו את המקום|בחרו תמונה של המקום/ }));
// UX 27.12 night: no guests screen; the conversation page, with the chat opening over it by itself
await step("conversation page", () => page.getByRole("button", { name: /מקום לדוגמה/ }).click(), page.getByRole("heading", { name: "ספרו לנו על האירוע" }));
// release 11: nothing after the questions asks for mail or phone again
const chat = page.getByRole("dialog", { name: "קיסר סטודיו" });
await step("chat", () => page.waitForTimeout(0), chat.getByText("ספרו לי על האירוע שלכם"));
const bar = page.locator(".cartbar"), goOn = chat.getByRole("button", { name: "לראות את האירוע" }), joinH = page.getByRole("heading", { name: "רגע לפני ההדמיה" });
await cls();
const t0 = Date.now(), b0 = bytes, f0 = files, i0 = img, j0 = js;
for (const until = Date.now() + 120000; Date.now() < until;) {
  if (await goOn.isVisible() || await bar.first().isVisible() || await joinH.isVisible()) break;
  const chip = chat.getByRole("group", { name: "תשובות מוכנות" }).getByRole("button").first();
  if (await chip.isVisible().catch(() => false)) await chip.click(); else await page.waitForTimeout(200);
}
if (await goOn.isVisible()) await goOn.click();
if (await joinH.isVisible()) throw new Error("mail and phone were asked again after the questions (release 11: sign-up is at the start)");
await bar.first().waitFor({ state: "visible", timeout: 60000 });
await page.waitForLoadState("networkidle").catch(() => {});
rows.push(["chat answers → event list (includes the chat's typing pauses)", Date.now() - t0, bytes - b0, files - f0, img - i0, js - j0, await cls("chat answers → event list")]);
await axe("event list");
await step("spec", () => bar.first().click(), page.getByRole("heading", { name: "סיום ההזמנה" }));
await page.locator("#addr").fill("הרצל 1, תל אביב");
await page.locator("#date").fill(new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10)); if (await page.locator("#dok").isVisible().catch(() => false)) await page.locator("#dok").click(); /* Noam 29.12: the date counts after "זה התאריך" */
await step("sent (demo)", async () => { await page.locator("#knob").click(); await page.waitForTimeout(300); await page.locator("#knob").click(); }, page.getByText("דמו: ככה נראה המסך אחרי השליחה"));
// The first screen in English, Russian and Arabic on the same slow phone (design 29.12, #1080): 1.5 s after the page
// starts, the logo shows and no Hebrew word does (the language row's own "עברית" aside), never a blank page.
const langFirst = [];
for (const L of ["en", "ru", "ar"]) {
  const c2 = await browser.newContext({ ...devices["iPhone 13"], locale: "he-IL", timezoneId: "Asia/Jerusalem" });
  await c2.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
  const p2 = await c2.newPage(), d2 = await c2.newCDPSession(p2);
  await d2.send("Network.enable");
  await d2.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await d2.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await p2.goto(BASE + "/index.html?lang=" + L, { waitUntil: "commit" });
  await p2.waitForTimeout(1500);
  const r = await p2.evaluate(() => {
    const seen = (el) => { for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const st = getComputedStyle(e); if (st.visibility === "hidden" || st.display === "none" || +st.opacity === 0) return false; } const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight; };
    const logo = [...document.querySelectorAll(".brand img.logo")].some((i) => seen(i));
    const he = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode()); ) { const t = n.textContent.trim(), el = n.parentElement; if (!t || !/[\u0590-\u05FF]/.test(t) || !el || el.closest(".langs,script,style,noscript")) continue; if (seen(el)) he.push(t.slice(0, 30)); }
    return { logo, he: he.slice(0, 3) };
  }).catch((e) => ({ logo: false, he: ["(page not ready: " + e.message.slice(0, 40) + ")"] }));
  langFirst.push(`${L}: logo ${r.logo ? "shows" : "MISSING"}, Hebrew words ${r.he.length ? "SHOWN (" + r.he.join(" | ") + ")" : "none"}`);
  if (!r.logo || r.he.length) process.exitCode = 1;
  await c2.close();
}
await browser.close();

console.log("\nstep on a slow phone (slow 4G, CPU 4x)          time     downloaded  files    images   scripts  shift");
for (const [s, t, b, f, i, j, c] of rows) console.log(`${s.padEnd(46).slice(0, 46)} ${(t / 1000).toFixed(1).padStart(5)} s  ${kb(b).padStart(9)}  ${String(f).padStart(5)} ${kb(i).padStart(9)} ${kb(j).padStart(9)}  ${c.toFixed(3)}`);
if (movers.length) console.log("what moved (shift 0.05 or more): " + movers.join("; "));
console.log(`total downloaded: ${kb(bytes)} in ${files} files (images ${kb(img)}, scripts ${kb(js)})`);
console.log("first screen at 1.5 s, slow phone: " + langFirst.join("; "));
// 3D (model-viewer, about 1 MB) and the 360 picture load only when someone opens them; the walk never opens them
console.log(early3d.length ? `3D loaded before anyone opened it: ${early3d.join(", ")}` : "3D: nothing loaded before it was opened");
if (early3d.length) process.exitCode = 1;
console.log(`\naccessibility (axe-core, WCAG 2.1 AA): ${issues.size ? issues.size + " kinds of problem" : "nothing found"}`);
for (const [k, e] of issues) {
  console.log(`- ${k} (${e.impact}): ${e.help}  [on: ${[...e.screens].join(", ")}]`);
  for (const [t, s] of e.nodes) console.log(`    ${t.slice(0, 120)}${s ? "  → " + s.slice(0, 160) : ""}`);
}
// a serious or critical accessibility problem fails the check (none on 13.12.2026)
if ([...issues.values()].some((e) => e.impact === "serious" || e.impact === "critical")) { console.log("FAIL: serious accessibility problems above"); process.exitCode = 1; }
