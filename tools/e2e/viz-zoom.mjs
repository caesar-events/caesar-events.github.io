// The picture in full screen (vizOpen) on phones, in real browser engines: WebKit as an iPhone and Chromium as an Android
// phone, in Hebrew and Russian (right-to-left and left-to-right). Run in CI with the e2e job. Nothing reaches a server:
// every outside request is blocked, and the picture is a made-up one drawn by the browser.
// For each phone and language it checks:
//  - the zoom button under the picture opens it full screen, as a dialog, with the focus on ✕
//  - the whole picture fits the screen, filling it one way
//  - ✕ is inside the screen, 44 px, and nothing covers it
//  - two taps zoom in (2.5×), two more zoom back out
//  - turning the phone fits the whole picture to the turned screen, and turning back fits it again
//  - ✕ closes it, with the focus back on the zoom button
// Run:  python3 -m http.server 8080 &   then   node tools/e2e/viz-zoom.mjs http://localhost:8080
import { chromium, webkit, devices } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
const PHONES = [["iPhone (WebKit)", webkit, devices["iPhone 13"]], ["Android (Chromium)", chromium, devices["Pixel 7"]]];
const LANGS = ["he", "ru"];
let failed = 0, checked = 0;
const ok = () => { checked++; };
const bad = (m) => { failed++; console.error("FAIL " + m); };
const near = (a, b, d) => Math.abs(a - b) <= d;
// the picture's size against its frame: it fits (no side larger) and fills one way (one side within 2 px)
const measure = (page) => page.evaluate(() => { const o = document.getElementById("vzv"); if (!o) return null;
  const f = o.querySelector(".zs").getBoundingClientRect(), i = o.querySelector(".zs img").getBoundingClientRect(), x = o.querySelector(".px").getBoundingClientRect();
  const hit = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2);
  return { fw: f.width, fh: f.height, iw: i.width, ih: i.height, z: VV.z, zin: o.classList.contains("zin"), W: innerWidth, H: innerHeight,
    x: { l: x.left, r: x.right, t: x.top, b: x.bottom, w: x.width, h: x.height, hit: !!hit && (hit === o.querySelector(".px") || o.querySelector(".px").contains(hit)) } }; });
const fits = (m) => m.iw <= m.fw + 1 && m.ih <= m.fh + 1 && (near(m.iw, m.fw, 2) || near(m.ih, m.fh, 2));
const sizes = (m) => `picture ${Math.round(m.iw)}×${Math.round(m.ih)} in ${Math.round(m.fw)}×${Math.round(m.fh)}`;
// after a turn the layout can take a few frames: wait until the picture stops changing size (200 ms), at most 3 s
const settle = (page) => page.waitForFunction(() => { const i = document.querySelector("#vzv .zs img"); if (!i) return true;
  const now = `${innerWidth}|${Math.round(i.getBoundingClientRect().width)}`, w = window.__zst || (window.__zst = { v: "", t: 0 });
  if (w.v !== now) { w.v = now; w.t = performance.now(); return false; } return performance.now() - w.t > 200; }, null, { timeout: 3000, polling: 50 }).catch(() => {});

for (const [phone, engine, dev] of PHONES) {
  const browser = await engine.launch();
  try {
    for (const lang of LANGS) {
      const who = `${phone}, ${lang}`;
      const ctx = await browser.newContext({ ...dev, locale: "he-IL", timezoneId: "Asia/Jerusalem" });
      await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(BASE + "/index.html?live=1");
      await page.waitForFunction(() => typeof go === "function" && typeof VZ === "object");
      const loaded = await page.evaluate(async (l) => {
        const c = document.createElement("canvas"); c.width = 1600; c.height = 1000; const x = c.getContext("2d");
        x.fillStyle = "#8a7"; x.fillRect(0, 0, 1600, 1000); x.fillStyle = "#c95"; x.fillRect(500, 300, 600, 400);
        S.made = true; S.guests = 40; S.event = Object.assign({}, S.event || {}, { lang: l });
        if (l !== "he") { try { await loadChat(); await loadLang(); } catch (e) { return String(e); } }
        Object.assign(VZ, { on: true, busy: false, back: false, err: "", code: 200, fails: 0, paused: false, img: c.toDataURL("image/jpeg", 0.8), key: vizKey() });
        go("result"); $("scr").scrollTop = 0; return "";
      }, lang);
      if (loaded) { bad(`${who}: the language lines did not load (${loaded})`); await ctx.close(); continue; }
      const zb = page.locator("#scr .shot.vz .vzm");
      if (!(await zb.count())) { bad(`${who}: no zoom button on the picture`); await ctx.close(); continue; }
      await zb.click();
      const open = await page.waitForFunction(() => { const i = document.querySelector("#vzv .zs img"); return !!i && i.complete && i.naturalWidth > 0; }, null, { timeout: 3000 }).then(() => true, () => false);
      open ? ok() : bad(`${who}: the zoom button doesn't open the picture full screen`);
      if (!open) { await ctx.close(); continue; }
      await settle(page);
      const dlg = await page.evaluate(() => { const o = document.getElementById("vzv"); return { role: o.getAttribute("role"), modal: o.getAttribute("aria-modal"), focus: document.activeElement === o.querySelector(".px") }; });
      dlg.role === "dialog" && dlg.modal === "true" ? ok() : bad(`${who}: the full screen is not a dialog (${dlg.role}, aria-modal ${dlg.modal})`);
      dlg.focus ? ok() : bad(`${who}: the focus is not on ✕ when it opens`);
      let m = await measure(page);
      fits(m) ? ok() : bad(`${who}: the whole picture doesn't fit the screen (${sizes(m)})`);
      m.x.l >= -1 && m.x.r <= m.W + 1 && m.x.t >= -1 ? ok() : bad(`${who}: ✕ is outside the screen`);
      m.x.w >= 44 && m.x.h >= 44 ? ok() : bad(`${who}: ✕ is ${Math.round(m.x.w)}×${Math.round(m.x.h)} px, under 44`);
      m.x.hit ? ok() : bad(`${who}: a tap on ✕ lands on something else`);
      // two taps in a row zoom in, two more zoom back out
      const frame = page.locator("#vzv .zs"), box = await frame.boundingBox(), at = { x: box.width / 2, y: box.height / 2 };
      const twice = async () => { await frame.click({ position: at }); await page.waitForTimeout(90); await frame.click({ position: at }); await page.waitForTimeout(250); };
      const base = m.iw;
      await twice(); m = await measure(page);
      m.zin && near(m.iw, base * 2.5, 3) ? ok() : bad(`${who}: two taps don't zoom in (z ${m.z}, ${Math.round(m.iw)} px wide, wanted ${Math.round(base * 2.5)})`);
      await twice(); m = await measure(page);
      !m.zin && near(m.iw, base, 2) ? ok() : bad(`${who}: two more taps don't zoom back out (z ${m.z}, ${Math.round(m.iw)} px wide, wanted ${Math.round(base)})`);
      // turning the phone, and back
      await page.evaluate(() => { window.__zst = null; });
      await page.setViewportSize({ width: dev.viewport.height, height: dev.viewport.width }); await page.waitForTimeout(100); await settle(page);
      m = await measure(page);
      fits(m) ? ok() : bad(`${who}: after turning the phone the picture doesn't fit the turned screen (${sizes(m)})`);
      await page.evaluate(() => { window.__zst = null; });
      await page.setViewportSize(dev.viewport); await page.waitForTimeout(100); await settle(page);
      m = await measure(page);
      fits(m) ? ok() : bad(`${who}: after turning back the picture doesn't fit the screen (${sizes(m)})`);
      // ✕ closes it, and the focus goes back to the zoom button
      await page.locator("#vzv .px").click();
      const shut = await page.evaluate(() => ({ gone: !document.getElementById("vzv"), focus: !!document.activeElement && document.activeElement.classList.contains("vzm") }));
      shut.gone ? ok() : bad(`${who}: ✕ doesn't close the full screen`);
      shut.focus ? ok() : bad(`${who}: after ✕ the focus is not back on the zoom button`);
      errors.length ? bad(`${who}: script errors: ${errors.join(" | ")}`) : ok();
      await ctx.close();
    }
  } catch (e) { bad(`${phone}: ${e.message}`); }
  finally { await browser.close(); }
}
console.log(`${checked} checks passed, ${failed} failed (${PHONES.length} phones × ${LANGS.length} languages, the picture in full screen)`);
process.exit(failed ? 1 : 0);
