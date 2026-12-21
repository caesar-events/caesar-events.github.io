// The result screen's picture strip (vMini, design 20.12) on phones, in real browser engines: WebKit as an iPhone (390 px
// and 360 px) and Chromium as an Android phone, in Hebrew, Russian, Arabic and English. Run in CI with the e2e job.
// Nothing reaches a server: every outside request is blocked, and the picture is a made-up one drawn by the browser.
// For each phone and language it checks:
//  - at the top of the screen the strip is hidden, and the big picture is in view
//  - once the picture block (the picture with its buttons and notes) has scrolled away, the strip shows at the top of the screen, inside the phone's width, 70 px high,
//    with all its words shown, in the customer's language (no Hebrew outside Hebrew), and nothing covers it
//  - showing it moves nothing on the page (it takes no room of its own)
//  - a tap on it brings the screen back to the full picture, and the strip goes away again
// Run:  python3 -m http.server 8080 &   then   node tools/e2e/viz-strip.mjs http://localhost:8080
import { chromium, webkit, devices } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
const small = { ...devices["iPhone 13"], viewport: { width: 360, height: 740 }, screen: { width: 360, height: 740 } };
const PHONES = [["iPhone (WebKit)", webkit, devices["iPhone 13"]], ["small iPhone (WebKit, 360 px)", webkit, small], ["Android (Chromium)", chromium, devices["Pixel 7"]]];
const LANGS = ["he", "ru", "ar", "en"];
const HEB = /[\u0590-\u05FF]/;
let failed = 0, checked = 0;
const ok = () => { checked++; };
const bad = (m) => { failed++; console.error("FAIL " + m); };

for (const [phone, engine, dev] of PHONES) {
  const browser = await engine.launch();
  try {
    const ctx = await browser.newContext({ ...dev, locale: "he-IL", timezoneId: "Asia/Jerusalem", reducedMotion: "reduce" });
    await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(BASE + "/index.html?live=1");
    await page.waitForFunction(() => typeof go === "function" && typeof VZ === "object");
    await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 1024; c.height = 768; const x = c.getContext("2d");
      x.fillStyle = "#8a7"; x.fillRect(0, 0, 1024, 768); x.fillStyle = "#c95"; x.fillRect(300, 300, 400, 300); window.__pic = c.toDataURL("image/jpeg", 0.7); });
    for (const lang of LANGS) {
      const who = `${phone}, ${lang}`;
      const loaded = await page.evaluate(async (l) => {
        S.made = true; S.guests = 40; S.event = Object.assign({}, S.event || {}, { lang: l });
        if (l !== "he") { try { await loadChat(); await loadLang(); } catch (e) { return String(e); } }
        Object.assign(VZ, { on: true, busy: false, back: false, err: "", code: 200, fails: 0, paused: false, img: window.__pic, key: vizKey() });
        go("result"); $("scr").scrollTop = 0; return "";
      }, lang);
      if (loaded) { bad(`${who}: the language lines did not load (${loaded})`); continue; }
      await page.waitForTimeout(250);
      const top = await page.evaluate(() => { const m = $("scr").querySelector(".vmini"), sh = $("scr").querySelector(".stick .shot");
        return { strip: !!m, on: !!m && m.classList.contains("on"), shown: !!m && getComputedStyle(m).display !== "none", shot: !!sh && sh.getBoundingClientRect().bottom > 0 }; });
      if (!top.strip) { bad(`${who}: the result screen has no picture strip`); continue; }
      !top.on && !top.shown ? ok() : bad(`${who}: the strip shows at the top of the screen, over the big picture`);
      top.shot ? ok() : bad(`${who}: the big picture is not in view at the top`);
      // scroll the picture away, as a thumb would, once the picture has its full height (scrolling before it loads leaves
      // the strip's place below the top when the picture then grows)
      await page.waitForFunction(() => { const i = $("scr").querySelector(".stick .shot img"); return !i || (i.complete && i.naturalWidth > 0); }, null, { timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(150);
      // halfway: the picture itself is gone but its buttons and notes are still in view. The strip may not show here in
      // mid-screen (over the next heading); if it shows at all, it is at the top
      const mid = await page.evaluate(async () => { const sc = $("scr"), sh = sc.querySelector(".stick .shot"), t = sc.getBoundingClientRect().top;
        sc.scrollTop = sc.scrollTop + sh.getBoundingClientRect().bottom - t + 4; await new Promise((z) => setTimeout(z, 400));
        const v = sc.querySelector(".vmini"), st = sc.querySelector(".stick").getBoundingClientRect();
        return { tail: Math.round(st.bottom - t), on: v.classList.contains("on"), at: Math.round(v.getBoundingClientRect().top - t) }; });
      mid.tail <= 0 || !mid.on || Math.abs(mid.at) <= 12 ? ok() : bad(`${who}: with the picture gone and ${mid.tail} px of its buttons and notes still in view, the strip shows in mid-screen, ${mid.at} px below the top`);
      await page.evaluate(() => { const sc = $("scr"), sh = sc.querySelector(".stick"); window.__vst = null; sc.scrollTop = sc.scrollTop + sh.getBoundingClientRect().bottom - sc.getBoundingClientRect().top + 120; });
      const on = await page.waitForFunction(() => { const m = $("scr").querySelector(".vmini"); return !!m && m.classList.contains("on"); }, null, { timeout: 2000 }).then(() => true, () => false);
      on ? ok() : bad(`${who}: the strip doesn't show once the picture block has scrolled away`);
      if (!on) continue;
      // wait until the screen and the strip stop moving (the same scroll and the same place for 200 ms), at most 2 s; if the
      // picture is still partly in view then (the page above it grew after the scroll), scroll past it again, up to 3 times
      let past = null;
      for (let i = 0; i < 3; i++) {
        await page.waitForFunction(() => { const sc = $("scr"), v = sc.querySelector(".vmini"), now = `${Math.round(sc.scrollTop)}|${Math.round(v.getBoundingClientRect().top)}`, w = window.__vst || (window.__vst = { v: "", t: 0 });
          if (w.v !== now) { w.v = now; w.t = performance.now(); return false; } return performance.now() - w.t > 200; }, null, { timeout: 2000, polling: 50 }).catch(() => {});
        past = await page.evaluate(() => { const sc = $("scr"), sh = sc.querySelector(".stick"), b = sh.getBoundingClientRect().bottom, t = sc.getBoundingClientRect().top;
          const d = { shotBottom: Math.round(b), top: Math.round(t), y: Math.round(sc.scrollTop), max: sc.scrollHeight - sc.clientHeight };
          if (b <= t + 1) return { ok: true, d }; window.__vst = null; sc.scrollTop = sc.scrollTop + b - t + 120; return { ok: false, d }; });
        if (past.ok) break;
      }
      if (!past.ok) { bad(`${who}: the picture block stays in view after scrolling past it (${JSON.stringify(past.d)})`); continue; }
      const m = await page.evaluate(() => { const sc = $("scr"), v = sc.querySelector(".vmini"), r = v.getBoundingClientRect(), s = sc.getBoundingClientRect(), sp = v.querySelector("span");
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        // what showing it moves: the next card's place with the strip on and off
        const nx = v.nextElementSibling, y1 = nx ? nx.getBoundingClientRect().top : 0; v.classList.remove("on"); const y0 = nx ? nx.getBoundingClientRect().top : 0; v.classList.add("on");
        // the words themselves (not the arrow drawn after them, whose turned corner sticks out by a pixel or two): inside the strip and the phone
        let cut = 0; if (sp && sp.firstChild) { const rg = document.createRange(); rg.selectNodeContents(sp); const w = rg.getBoundingClientRect();
          cut = Math.max(0, Math.round(Math.max(r.left, 0) - w.left), Math.round(w.right - Math.min(r.right, innerWidth)), rg.getClientRects().length > 1 ? 99 : 0); }
        return { l: r.left, r: r.right, t: r.top, h: r.height, st: s.top, W: innerWidth, hit: !!hit && (hit === v || v.contains(hit)), cut,
          words: (sp ? sp.textContent : "") + " | " + (v.getAttribute("aria-label") || ""), moved: Math.round(y1 - y0), img: !!v.querySelector("img") && v.querySelector("img").complete };
      });
      m.l >= -1 && m.r <= m.W + 1 ? ok() : bad(`${who}: the strip is outside the screen (${Math.round(m.l)} to ${Math.round(m.r)} of ${m.W})`);
      m.t >= m.st - 12 && m.t <= m.st + 12 ? ok() : bad(`${who}: the strip is at ${Math.round(m.t)} px, not at the top of the screen (${Math.round(m.st)})`);
      Math.abs(m.h - 70) <= 1 ? ok() : bad(`${who}: the strip is ${Math.round(m.h)} px high, not 70`);
      m.hit ? ok() : bad(`${who}: a tap on the strip lands on something else`);
      m.cut <= 1 ? ok() : bad(`${who}: the strip's words ${m.cut === 99 ? "break onto a second line" : `run ${m.cut} px past the strip`}`);
      lang === "he" || !HEB.test(m.words) ? ok() : bad(`${who}: the strip speaks Hebrew: "${m.words}"`);
      m.moved === 0 ? ok() : bad(`${who}: showing the strip moves the page by ${m.moved} px`);
      m.img ? ok() : bad(`${who}: the strip's picture didn't load`);
      // a tap brings back the full picture
      await page.locator("#scr .vmini").click();
      const back = await page.waitForFunction(() => $("scr").scrollTop < 2, null, { timeout: 2000 }).then(() => true, () => false);
      back ? ok() : bad(`${who}: a tap on the strip doesn't bring the screen back to the picture`);
      const gone = await page.waitForFunction(() => { const v = $("scr").querySelector(".vmini"); return !!v && !v.classList.contains("on"); }, null, { timeout: 2000 }).then(() => true, () => false);
      gone ? ok() : bad(`${who}: the strip stays after going back to the picture`);
    }
    errors.length ? bad(`${phone}: script errors: ${errors.join(" | ")}`) : ok();
  } catch (e) { bad(`${phone}: ${e.message}`); }
  finally { await browser.close(); }
}
console.log(`${checked} checks passed, ${failed} failed (${PHONES.length} phones × ${LANGS.length} languages, the result picture's strip)`);
process.exit(failed ? 1 : 0);
