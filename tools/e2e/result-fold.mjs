// The result screen after the picture on a laptop (Noam 30.12: about 1440 × 700 with the bookmarks bar). In Chromium, with
// nothing reaching a server, a made-up picture is set on the page the way the app sets it after the server's answer.
// At 1440 × 700, before any scrolling, in Hebrew, Arabic and English:
//  - a ready picture: "לשמור או לשתף" and "הדמיה נוספת" are fully inside the window
//  - a picture from before a change: "לעדכן את ההדמיה" (on the picture) is fully inside the window
//  - the send bar "לסיום ההזמנה" is in the window
// At 390 and 320 (phones), the same states: nothing wider than the screen.
// Run:  python3 -m http.server 8080 &   then   node tools/e2e/result-fold.mjs http://localhost:8080
import { chromium } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
const SIZES = [[1440, 700, true], [390, 844, false], [320, 640, false]];
const LANGS = ["he", "ar", "en"];
const STATES = [["picture ready", "now"], ["picture from before a change", "old"]];
let failed = 0, checked = 0;
const ok = () => { checked++; };
const bad = (m) => { failed++; console.error("FAIL " + m); };

const browser = await chromium.launch();
try {
  for (const [w, h, fold] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: "he-IL", timezoneId: "Asia/Jerusalem" });
    await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(BASE + "/index.html?live=1");
    await page.waitForFunction(() => typeof go === "function" && typeof VZ === "object");
    // a wide made-up picture, as the picture server returns (4:3), drawn by the browser itself
    await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 1024; c.height = 768; const x = c.getContext("2d");
      x.fillStyle = "#8a7"; x.fillRect(0, 0, 1024, 768); window.__pic = c.toDataURL("image/jpeg", 0.7); });
    for (const lang of LANGS) {
      const loaded = await page.evaluate(async (l) => {
        S.made = true; S.guests = 40; S.event = Object.assign({}, S.event || {}, { lang: l });
        if (l !== "he") { try { await loadChat(); await loadLang(); } catch (e) { return String(e); } }
        go("result"); return "";
      }, lang);
      if (loaded) { bad(`${w}, ${lang}: the language lines did not load (${loaded})`); continue; }
      for (const [name, pic] of STATES) {
        const who = `${w}×${h}, ${lang}, ${name}`;
        await page.evaluate((pic) => {
          S.photo = S.read = null;
          Object.assign(VZ, { on: true, busy: false, back: false, err: "", code: 200, fails: 0, paused: false,
            img: window.__pic, key: pic === "now" ? vizKey() : "old", id: "11111111-1111-1111-1111-111111111111" });
          keep(); scrollTo(0, 0); const sc = $("scr"); if (sc) sc.scrollTop = 0;
        }, pic);
        await page.waitForFunction(() => { const i = document.querySelector(".stick .shot.vz img"); return i && i.complete; });
        const m = await page.evaluate(() => {
          const sc = $("scr"), W = innerWidth, H = innerHeight, out = { wide: Math.max(document.documentElement.scrollWidth, sc.scrollWidth) - W, buttons: [] };
          for (const b of sc.querySelectorAll(".stick .vact button, .stick .vold button")) {
            const r = b.getBoundingClientRect();
            out.buttons.push({ t: b.textContent.trim().replace(/\s+/g, " "), top: r.top, bottom: r.bottom, l: r.left, r: r.right, in: r.top >= -1 && r.bottom <= H + 1 && r.left >= -1 && r.right <= W + 1 });
          }
          const cb = sc.querySelector(".cartbar"); if (cb) { const r = cb.getBoundingClientRect(); out.cart = r.top >= -1 && r.bottom <= H + 1; }
          return out;
        });
        m.wide <= 1 ? ok() : bad(`${who}: the screen is ${m.wide} px wider than the window`);
        m.buttons.length ? ok() : bad(`${who}: no buttons under the picture`);
        if (fold) {
          for (const b of m.buttons) b.in ? ok() : bad(`${who}: "${b.t}" is not in view without scrolling (${Math.round(b.top)} to ${Math.round(b.bottom)} of ${h})`);
          m.cart ? ok() : bad(`${who}: "לסיום ההזמנה" is not in view without scrolling`);
        }
      }
    }
    errors.length ? bad(`${w}: script errors: ${errors.join(" | ")}`) : ok();
    await ctx.close();
  }
} catch (e) { bad(e.message); }
await browser.close();
console.log(failed ? `${failed} of ${checked + failed} result-screen fold checks failed` : `result-fold: the buttons under the picture and the send bar are in view at 1440 × 700, nothing too wide at 390 and 320, in Hebrew, Arabic and English (${checked} checks)`);
process.exit(failed ? 1 : 0);
