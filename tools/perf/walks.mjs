// The regression speed pass on a LOW-END ANDROID phone (Moto G4 profile, CPU 6x slower, slow 4G: 150 ms round trip,
// 1.6 Mbit/s down): the whole customer walk for three kinds of customer, and the rep desk with a busy day of specs.
// For each it prints time and download per step, and it fails when a step goes over the budget in BUDGET below,
// so a merge that makes the app slower or heavier shows in the speed check instead of on a customer's phone.
// Nothing reaches a server: outside requests are blocked, and the rep desk's server is answered by sample data here.
// Run:  node tools/perf/serve.mjs 8080 &   then   node tools/perf/walks.mjs http://localhost:8080
// Needs the playwright package and its Chromium (the speed workflow installs them).
import { chromium, devices } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
// Budgets (14.12, from the first run of this file, PR #524, plus about 15% room; small numbers get a floor). Bytes are steady between runs; times on a
// shared runner are not, so their limits are wider. Change a number here only with the reason in caesar/perf notes.
const BUDGET = {
  home: { ms: 6000, kb: 306, js: 110 },             // first load, until "להתחיל מתמונה" can be tapped. 306 since 28.12 night (design #968): the styles of the screens after the opening moved to ui/v2-screens.css (about 5.2 KB zipped), loaded on the first touch or when another screen is drawn; home keeps ui/v2-app.css (about 1.8 KB: the opening and the computer frame). Before: 309 309 with design #957 and UX #966 together (each measured alone over 305): 307 since 28.12 night (design, #957 on top of 305): the real screens restyled in ui/v2-app.css (about 5 KB zipped: opening, chat, forms, result list, waiting, computer layout) less what left v2.css (now tokens only, -2.7 KB) and ui.css (-0.7 KB); together about +1.5 KB. Before: 305 since 28.12 night (engine): #953's exact picture words add about 1 KB zipped to index.html on top of the 304 below (its own note: "300 since 28.12 night: the picture's exact words... add about 1 KB"). 304 since 27.12 night (engine): the order and sent screens' computer layout (#955) adds about 1 KB zipped on top of the v2 layer (home read 303 KB with both); design folds old ui.css rules into v2 tonight and wins it back. 302 since 27.12 night: the new design layer ui/v2.css (direction 2, tokens and shared pieces) adds about 3.4 KB zipped after its comments moved to ui/v2-notes.md; the design team wins it back by folding the old ui.css rules into it screen by screen. 298 again since 27.12: ui.css notes moved to ui/ui-notes.md (#893) win back about 2 KB. 300 in 26.12 release 4: the item sheet's photo panel and notice card (#882), the round back button (#887) and the season nouns (#883) add about 1.2 KB zipped (home read 299 KB). 298 since 26.12 release 3: the chat's retry after a failed AI turn (#859, Noam's phone test) and the network-drop recovery (#858) together put home at 297 KB zipped. 296 since 26.12 evening: the network-drop recovery (#858, from Noam's phone test: sign-up, code and send wait for the network and try once more) adds about half a KB zipped, after its comments were cut short. 295 since 26.12: the example picture is off the home screen (Noam), but the day's other merges (side-panel words in four languages, sign-up-soon look) put home at 291 KB, so 290 had no room left; the time budget is unchanged And: 306 since 28.12: the new chat (#958, #959) adds about 4 KB zipped to chat/chat.js on top of the night's 304. 304 since 27.12 night (engine): the order and sent screens' computer layout (#955) adds about 1 KB zipped on top of the v2 layer (home read 303 KB with both); design folds old ui.css rules into v2 tonight and wins it back. 302 since 27.12 night: the new design layer ui/v2.css (direction 2, tokens and shared pieces) adds about 3.4 KB zipped after its comments moved to ui/v2-notes.md; the design team wins it back by folding the old ui.css rules into it screen by screen. 298 again since 27.12: ui.css notes moved to ui/ui-notes.md (#893) win back about 2 KB. 300 in 26.12 release 4: the item sheet's photo panel and notice card (#882), the round back button (#887) and the season nouns (#883) add about 1.2 KB zipped (home read 299 KB). 298 since 26.12 release 3: the chat's retry after a failed AI turn (#859, Noam's phone test) and the network-drop recovery (#858) together put home at 297 KB zipped. 296 since 26.12 evening: the network-drop recovery (#858, from Noam's phone test: sign-up, code and send wait for the network and try once more) adds about half a KB zipped, after its comments were cut short. 295 since 26.12: the example picture is off the home screen (Noam), but the day's other merges (side-panel words in four languages, sign-up-soon look) put home at 291 KB, so 290 had no room left; the time budget is unchanged
  chat: { ms: 3000, kb: 270 },                      // the chat opens with its first question (mostly the answer pictures)
  list: { ms: 20000, kb: 1700 },                    // chat answers → event list (includes the chat's typing pauses)
  walk: { kb: 2700 },                               // one customer's whole walk, home to sent
  repHome: { ms: 4000, kb: 110 },                   // the rep desk's first load
  repList: { ms: 3000, kb: 80 },                    // the rep desk: sign in → the busy day's list (pictures load as they scroll in)
  repOpen: { ms: 2000, kb: 150 },                   // opening the first spec
  // the 3D view of an item (14.12, first set from the sizes: the viewer is about 290 KB zipped, a model 3-20 KB). The time
  // stays under the 15 s after which the app tells the customer "התצוגה עדיין נטענת" (M3_SLOW in index.html).
  view3d: { ms: 14000, kb: 360 },                   // the first item opened in 3D: the viewer itself and one model
  next3d: { ms: 5000, kb: 40 },                     // a second item in 3D: only its model (the viewer is already loaded)
  model: { kb: 40 },                                // any one model file (.glb) on its own
};
const PERSONAS = [
  { name: "A: first answer to every question, 30 guests", chip: (n) => 0, guests: 0 },
  { name: "B: last answer to every question, most guests the slider takes", chip: (n) => n - 1, guests: +999 },
  { name: "C: second answer to every question, 80 guests", chip: (n) => Math.min(1, n - 1), guests: +50 },
];
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, OPTIONS" };
const kb = (b) => Math.round(b / 1024);
const over = [];
const check = (who, what, v, max, unit, r) => {
  if (max === undefined || v <= max) return;
  // a download over budget lists its biggest files, so the log says what grew
  const files = unit === "KB" && r?.top?.length ? "\n    " + r.top.map(([b, u]) => `${kb(b)} KB ${u.replace(BASE, "")}`).join("\n    ") : "";
  over.push(`${who}: ${what} ${v} ${unit} > budget ${max} ${unit}${files}`);
};

async function slowPhone(browser, fake) { // fake: answers the rep desk's server calls
  const ctx = await browser.newContext({ ...devices["Moto G4"], locale: "he-IL", timezoneId: "Asia/Jerusalem" });
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.startsWith(BASE)) return r.continue();
    if (fake && /supabase\.co/.test(u)) {
      if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
      if (await fake(u, r.request(), r)) return;
    }
    return r.abort();
  });
  const page = await ctx.newPage();
  // the 3D viewer (about 290 KB zipped) and the models load only when a customer taps the 3D button: every request for them is noted
  const v3 = [];
  page.on("request", (q) => { if (/\/viz\/(model-viewer\.min\.js|models\/)/.test(q.url())) v3.push(q.url().split("/").slice(-2).join("/")); });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  const n = { bytes: 0, img: 0, js: 0, files: 0 }, kind = new Map(), url = new Map(), open = new Set();
  let got = [], lastDone = Date.now();
  cdp.on("Network.requestWillBeSent", (e) => { open.add(e.requestId); url.set(e.requestId, e.request.url); });
  cdp.on("Network.responseReceived", (e) => kind.set(e.requestId, e.type));
  cdp.on("Network.loadingFailed", (e) => { open.delete(e.requestId); lastDone = Date.now(); });
  cdp.on("Network.loadingFinished", (e) => {
    const b = e.encodedDataLength || 0, k = kind.get(e.requestId); n.bytes += b; n.files++; if (k === "Image") n.img += b; else if (k === "Script") n.js += b;
    open.delete(e.requestId); lastDone = Date.now(); got.push([b, url.get(e.requestId) || ""]);
  });
  // Each step ends only when nothing has been downloading for 500 ms. waitForLoadState("networkidle") resolves at once
  // after the first load, so a file started in one step could finish in the next and be counted there: customer A's
  // "chat opens" read 231 KB on some runs and 272 KB on others (14.12) with the same code.
  const quiet = async (max = 15000) => { for (const until = Date.now() + max; Date.now() < until;) { if (!open.size && Date.now() - lastDone >= 500) return; await page.waitForTimeout(100); } };
  const rows = [];
  const step = async (label, act, appear, t = 60000) => {
    await quiet();
    const b0 = { ...n }, t0 = Date.now(); got = [];
    await act();
    await appear.first().waitFor({ state: "visible", timeout: t });
    await page.waitForLoadState("networkidle").catch(() => {}); // the time is measured as before (the first load waits for the network)
    const ms = Date.now() - t0;
    await quiet();
    const r = { label, ms, kb: kb(n.bytes - b0.bytes), img: kb(n.img - b0.img), js: kb(n.js - b0.js), files: n.files - b0.files, top: got.sort((x, y) => y[0] - x[0]).slice(0, 8) };
    rows.push(r); return r;
  };
  return { ctx, page, n, rows, step, v3 };
}
const print = (title, rows, total) => {
  console.log(`\n${title}\nstep                                   time   downloaded  images  scripts  files`);
  for (const r of rows) console.log(`${r.label.padEnd(38).slice(0, 38)} ${(r.ms / 1000).toFixed(1).padStart(5)} s ${String(r.kb).padStart(7)} KB ${String(r.img).padStart(5)} KB ${String(r.js).padStart(5)} KB ${String(r.files).padStart(5)}`);
  if (total !== undefined) console.log(`whole walk: ${total} KB`);
};

async function customer(browser, p) {
  const { ctx, page, n, rows, step, v3 } = await slowPhone(browser);
  const home = await step("home (first load)", () => page.goto(BASE + "/index.html"), page.getByRole("button", { name: "להתחיל מתמונה" }));
  await step("photo", () => page.getByRole("button", { name: "להתחיל מתמונה" }).click(), page.getByRole("heading", { name: /צלמו את המקום|בחרו תמונה של המקום/ }));
  // UX 27.12 night: no guests screen; the conversation page, with the chat opening over it by itself
  await step("conversation page", () => page.getByRole("button", { name: /מקום לדוגמה/ }).click(), page.getByRole("heading", { name: "ספרו לנו על האירוע" }));
  if (p.guests) await page.evaluate((d) => { S.guests = Math.min(MAXG, S.guests + d); S.guestsAsk = false; }, p.guests); // the most guests the app takes, as the slider did
  // UX 27.12 night: the questions open without sign-up; sign-up comes once, after the last question, before the list
  const chat = page.getByRole("dialog", { name: "קיסר סטודיו" });
  const op = await step("chat opens", () => page.waitForTimeout(0), chat.getByText("ספרו לי על האירוע שלכם"));
  const bar = page.locator(".cartbar"), goOn = chat.getByRole("button", { name: "לראות את האירוע" }), joinH = page.getByRole("heading", { name: "רגע לפני התמונה" });
  const list = await step("chat answers → event list", async () => {
    for (const until = Date.now() + 150000; Date.now() < until;) {
      if (await goOn.isVisible() || await bar.first().isVisible() || await joinH.isVisible()) break;
      const chips = chat.getByRole("group", { name: "תשובות מוכנות" }).last().getByRole("button");
      const c = await chips.count().catch(() => 0);
      if (c) await chips.nth(p.chip(c)).click().catch(() => {}); else await page.waitForTimeout(200);
    }
    if (await goOn.isVisible()) await goOn.click();
    await joinH.waitFor({ state: "visible", timeout: 30000 });
    await page.getByRole("textbox", { name: "מייל" }).fill("test@example.com");
    await page.getByRole("textbox", { name: "טלפון" }).fill("050-0000000");
    await page.getByRole("button", { name: /^(להמשיך|לשלוח לי קוד)$/ }).click();
  }, bar, 90000);
  await step("spec", () => bar.first().click(), page.getByRole("heading", { name: "המפרט שלכם" }));
  await page.locator("#addr").fill("הרצל 1, תל אביב");
  await page.locator("#date").fill(new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10));
  await step("sent (demo)", async () => { await page.locator("#knob").click(); await page.waitForTimeout(300); await page.locator("#knob").click(); }, page.getByText("דמו: ככה נראה המסך אחרי השליחה"));
  const total = kb(n.bytes);
  print(`customer ${p.name} (Moto G4, CPU 6x, slow 4G)`, rows, total);
  const who = "customer " + p.name.slice(0, 1);
  check(who, "home time", home.ms, BUDGET.home.ms, "ms"); check(who, "home download", home.kb, BUDGET.home.kb, "KB", home); check(who, "home scripts", home.js, BUDGET.home.js, "KB");
  check(who, "chat open time", op.ms, BUDGET.chat.ms, "ms"); check(who, "chat open download", op.kb, BUDGET.chat.kb, "KB", op);
  check(who, "chat → list time", list.ms, BUDGET.list.ms, "ms"); check(who, "chat → list download", list.kb, BUDGET.list.kb, "KB", list);
  check(who, "whole walk download", total, BUDGET.walk.kb, "KB");
  // no tap on 3D in this walk, so the viewer and the models must never have been fetched (not on home, the list or the spec)
  if (v3.length) over.push(`${who}: the 3D viewer or a model was downloaded without a tap on the 3D button: ${[...new Set(v3)].join(", ")}`);
  else console.log("3D viewer and models: not downloaded in this walk (they wait for a tap on the 3D button)");
  await ctx.close();
}

// A rep's busy day: 60 specs, each with a picture (the sample venue) and a small copy, the one from the email link first.
async function rep(browser) {
  const day = (k) => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
  const orders = Array.from({ length: 60 }, (_, i) => ({
    id: "o" + i, no: "K-" + String(100000 + i), name: i % 3 ? "לקוח " + i : "", created_at: new Date(Date.now() - i * 36e5).toISOString(),
    status: ["new", "confirmed", "quoted"][i % 3], picture: "assets/venue.jpg", picture_small: "assets/venue.jpg",
    kind: ["חתונה", "בר מצווה", "יום הולדת"][i % 3], holiday: "", event_date: day((i % 40) - 5), guests: 40 + (i % 9) * 20, style: "כפרי",
    address: "רעננה, אולם", area: "sharon", details: "", note: i % 4 ? "" : "אפשר מפות בצבע חול?", email: `c${i}@example.com`, phone: "050-12345" + String(i).padStart(2, "0"),
    track: { handler: "", follow_up: "", callback_on: "", rep_note: "" },
    lines: [{ name: "שולחן עגול 180", q: 6 + (i % 10), origin: "auto", reason: "שולחן לכל 10 סועדים" }, { name: "כיסא נייטיב עץ", q: 60 + i, origin: "picked", reason: "כיסא לכל אורח" }, { name: "צוות הקמה", q: 1, origin: "auto", reason: "לפי גודל האירוע" }],
  }));
  const ANSWERS = {
    stats: { stats: { days: 30, sessions: 0, joins: 0, orders: 60, realistic: 0, funnel: {}, top: [], by_day: [] } },
    products: { products: [] }, orders: { orders, tracking: true, today: day(0) }, orders_new: { orders: [], today: day(0) },
    admin_deliveries: { setup: { mail: true, rep: true, crm: false }, deliveries: {} },
  };
  const fake = (u, req, r) => {
    if (!/\/functions\/v1\/(admin|api)$/.test(u) || req.method() !== "POST") return false;
    let b = {}; try { b = JSON.parse(req.postData() || "{}"); } catch {}
    if (req.headers()["x-admin-code"] !== "perf-sample") return r.fulfill({ status: 401, headers: CORS, contentType: "application/json", body: '{"error":"code"}' }).then(() => true);
    return r.fulfill({ status: 200, headers: CORS, contentType: "application/json", body: JSON.stringify(ANSWERS[b.action] || { ok: true }) }).then(() => true);
  };
  const { ctx, page, rows, step } = await slowPhone(browser, fake);
  const h = await step("rep desk (first load)", () => page.goto(BASE + "/admin.html"), page.getByLabel("קוד ניהול"));
  await page.getByLabel("קוד ניהול").fill("perf-sample");
  const l = await step("sign in → busy day's list (60 specs)", () => page.getByRole("button", { name: "כניסה" }).click(), page.locator("#o-K-100000"));
  const o = await step("open the first spec", () => page.locator("#o-K-100000 .ox").click(), page.locator("#o-K-100000.open").getByText("שולחן עגול 180"));
  print("rep desk (Moto G4, CPU 6x, slow 4G)", rows);
  check("rep", "first load time", h.ms, BUDGET.repHome.ms, "ms"); check("rep", "first load download", h.kb, BUDGET.repHome.kb, "KB", h);
  check("rep", "list time", l.ms, BUDGET.repList.ms, "ms"); check("rep", "list download", l.kb, BUDGET.repList.kb, "KB", l);
  check("rep", "open time", o.ms, BUDGET.repOpen.ms, "ms"); check("rep", "open download", o.kb, BUDGET.repOpen.kb, "KB", o);
  await ctx.close();
}

// The 3D view of an item ("לראות בתלת־ממד ואצלכם במקום"), on the same low-end phone. It needs WebGL, which a headless
// browser draws in software (SwiftShader), so it gets its own browser started with that switched on. From the home screen
// the item sheet is opened the way a tile on the list opens it (openItem), then the 3D button is tapped, until the line
// under the model says it is ready (model-viewer's "load"). Then a second item, when only its model is new.
async function view3d() {
  (await import("node:fs")).mkdirSync("shots-3d", { recursive: true });
  const b3 = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });
  try {
    const { ctx, page, rows, step, v3 } = await slowPhone(b3);
    const models = [];
    page.on("response", async (r) => { if (/\/viz\/models\/m-[a-z]+\.glb$/.test(r.url())) models.push({ name: r.url().split("/").pop(), kb: kb((await r.body().catch(() => Buffer.alloc(0))).length) }); });
    await page.goto(BASE + "/index.html"); await page.getByRole("button", { name: "להתחיל מתמונה" }).waitFor();
    const ready = page.getByText(/דגם להמחשה בגודל אמיתי/);
    const open = async (id) => {
      await page.evaluate((x) => window.openItem(x), id);
      const btn = page.locator("#b3d");
      if (!(await btn.count())) throw new Error("no 3D button on the item: this browser drew no WebGL, so the 3D view was not measured");
      return btn;
    };
    // a picture of each model as the customer sees it, for the design check (the speed job keeps them as "3d-view")
    const shot = async (id) => { await page.waitForTimeout(1500); await page.locator("#sheetBody .big").screenshot({ path: `shots-3d/${id}.png` }).catch((e) => console.log("no picture of " + id + ": " + String(e.message || e).split("\n")[0])); };
    // until the tap, nothing of 3D: the item sheet itself fetches neither the viewer nor a model
    await open("tb-oak");
    if (v3.length) over.push(`3D: fetched before the tap on the 3D button: ${[...new Set(v3)].join(", ")}`);
    // while it loads the frame is never empty: the item's picture stays until the viewer arrives, then (design's #544)
    // the viewer shows that picture as its poster until the model is ready
    const usesPoster = /model-viewer[^`]*\$\{pic\?` poster=/.test(await (await fetch(BASE + "/index.html")).text());
    let waitLook = "";
    const first = await step("3D: first item (viewer + model)", async () => {
      await page.locator("#b3d").click();
      const pic0 = await page.locator("#sheetBody .big img").count();
      await page.locator("#sheetBody model-viewer").waitFor({ state: "attached", timeout: 40000 });
      const poster = await page.locator("#sheetBody model-viewer").getAttribute("poster");
      waitLook = `item picture while the viewer downloads: ${pic0 ? "yes" : "NO"}; poster while the model loads: ${poster ? "yes" : usesPoster ? "NO" : "not set by the app yet (design's #544)"}`;
      if (!pic0) over.push("3D: the frame was empty while the viewer downloaded");
      if (usesPoster && !poster) over.push("3D: no poster while the model loads");
    }, ready, 40000);
    if (!v3.some((u) => u.endsWith("model-viewer.min.js"))) over.push("3D: the viewer was not fetched on the tap");
    await shot("tb-oak");
    const second = await step("3D: second item (its model only)", async () => (await open("tb-x")).click(), ready, 20000);
    await shot("tb-x");
    await (await open("hibar")).click(); await ready.first().waitFor({ timeout: 20000 }).then(() => shot("hibar"), () => console.log("hibar 3D did not load in time"));
    print("3D view of an item (Moto G4, CPU 6x, slow 4G, software WebGL)", rows);
    console.log(waitLook);
    for (const m of models) console.log(`model ${m.name}: ${m.kb} KB`);
    check("3D", "first item time", first.ms, BUDGET.view3d.ms, "ms"); check("3D", "first item download", first.kb, BUDGET.view3d.kb, "KB");
    check("3D", "second item time", second.ms, BUDGET.next3d.ms, "ms"); check("3D", "second item download", second.kb, BUDGET.next3d.kb, "KB");
    for (const m of models) check("3D", "model " + m.name, m.kb, BUDGET.model.kb, "KB");
    await ctx.close();
  } finally { await b3.close(); }
}

const browser = await chromium.launch();
const broke = [];
for (const p of PERSONAS) { try { await customer(browser, p); } catch (e) { broke.push(`customer ${p.name}: ${String(e.message || e).split("\n")[0]}`); } }
try { await rep(browser); } catch (e) { broke.push(`rep desk: ${String(e.message || e).split("\n")[0]}`); }
try { await view3d(); } catch (e) { broke.push(`3D view: ${String(e.message || e).split("\n")[0]}`); }
await browser.close();
if (broke.length) { console.log("\nFAIL: a walk did not finish (the e2e check shows why):\n- " + broke.join("\n- ")); process.exitCode = 1; }
if (over.length) { console.log("\nFAIL: over the speed budget (tools/perf/walks.mjs BUDGET):\n- " + over.join("\n- ")); process.exitCode = 1; }
else if (!broke.length) console.log("\nall walks within the speed budget");
