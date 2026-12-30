// The chat after the picture (Noam 30.12, #1148): on the result screen with a made-up picture, at 1440 × 700 and 390,
// the writing line is in view; a sentence changes the list (one long table → separate tables, heaters); the picture shows
// "לעדכן את ההדמיה"; one press calls updatePicture once (stubbed here, nothing reaches a server). Pictures go to e2e-webkit/.
// Run:  python3 -m http.server 8080 &   then   node tools/e2e/ask-after.mjs http://localhost:8080
import { chromium } from "playwright";
import { mkdirSync } from "fs";
const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
mkdirSync("e2e-webkit", { recursive: true });
const b = await chromium.launch(); let fail = 0;
for (const [w, h] of [[1440, 700], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: "he-IL" });
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(BASE + "/index.html?live=1");
  await p.waitForFunction(() => typeof go === "function" && typeof VZ === "object");
  await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 1024; c.height = 768; const x = c.getContext("2d"); x.fillStyle = "#8a7"; x.fillRect(0, 0, 1024, 768);
    S.made = true; S.guests = 40; S.layout = "long"; S.pick = Object.assign({ chair: "ch-byron", table: "tb-oak", x: {} }, S.pick || {});
    window.__calls = []; window.updatePicture = (o) => { window.__calls.push(o); VZ.key = vizKey(); keep(); return Promise.resolve({ ok: true, mode: "new", left: 4 }); };
    go("result"); Object.assign(VZ, { on: true, busy: false, back: false, err: "", code: 200, fails: 0, paused: false, img: c.toDataURL("image/jpeg", 0.7), key: vizKey(), id: "11111111-1111-1111-1111-111111111111" }); keep(); });
  const inp = p.locator(".vask input"); await inp.waitFor({ timeout: 5000 });
  const seen = await p.evaluate((h) => { const r = document.querySelector(".vask input").getBoundingClientRect(); return r.height > 0 && r.top >= -1 && r.bottom <= h + 1; }, h);
  await p.screenshot({ path: `e2e-webkit/ask-${w}-1-line.png` });
  await inp.fill("לא אוהב את השולחן הארוך, תחליפו לכמה קטנים ותוסיפו פטריות חימום"); await p.locator(".vask button").click();
  await p.waitForFunction(() => S.layout === "", null, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(400);
  const st = await p.evaluate(() => ({ layout: S.layout, heater: S.pick.x.heater, note: S.note || "", toast: (document.querySelector(".toast,#toast") || {}).textContent || "", old: !!document.querySelector(".vold button"), val: (document.querySelector(".vask input") || {}).value }));
  await p.screenshot({ path: `e2e-webkit/ask-${w}-2-changed.png` });
  if (st.old) { await p.locator(".vold button").click(); await p.waitForTimeout(300); }
  const after = await p.evaluate(() => ({ calls: window.__calls, old: !!document.querySelector(".vold button") }));
  await p.screenshot({ path: `e2e-webkit/ask-${w}-3-updated.png` });
  console.log(w, JSON.stringify({ seen, ...st, after, errs }));
  if (!seen || st.layout !== "" || (st.heater !== true && !/פטריות חימום/.test(st.note)) || /עגול|ריו|round/.test(st.toast) || !st.old || after.calls.length !== 1 || errs.length) fail++;
  await ctx.close();
}
await b.close(); console.log(fail ? "FAIL the chat after the picture" : "the chat after the picture: sentence, change, one press, at 1440 and 390"); process.exit(fail ? 1 : 0);
