// The 360 view on phones, in real browser engines: WebKit as an iPhone (Safari's engine) and Chromium as an Android phone.
// Run in CI with the e2e job. Nothing reaches a server: the 360 server's reply is answered here with a made-up wide picture,
// sent after a delay as on a slow network.
// For each phone it checks:
//  - while the 360 is made, the box says so to a screen reader (role=status)
//  - the picture fills the height, can be moved sideways, and opens at its middle
//  - only sideways moves are taken (touch-action pan-x), so a pinch doesn't zoom the page and a drag past the end doesn't
//    trigger the phone's swipe back; the dark parts around it take no moves (touch-action none)
//  - turning the phone keeps the same spot of the picture in view
//  - the phone's back button closes the 360 and leaves the screen under it as it was
//  - ✕ closes it and puts the focus back on the button that opened it
// The 360 view has no tilt-the-phone mode, so no motion permission is asked for (checked: nothing calls DeviceOrientation).
// Run:  python3 -m http.server 8080 &   then   node tools/e2e/pano.mjs http://localhost:8080
import { chromium, webkit, devices } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, OPTIONS" };
const PHONES = [["iPhone (WebKit)", webkit, devices["iPhone 13"]], ["Android (Chromium)", chromium, devices["Pixel 7"]]];
const DELAY = 2500; // the slow-network wait before the 360 arrives
let failed = 0;
const ok = (m) => console.log("ok   " + m);
const bad = (m) => { failed++; console.error("FAIL " + m); };
const near = (a, b, d) => Math.abs(a - b) <= d;
// after a turn the layout can take a few frames (WebKit lays the box out, then the picture): wait until the 360 stops
// moving (the same width and position for 200 ms), at most 3 s, instead of a fixed wait
const settle = (page) => page.waitForFunction(() => { const s = document.querySelector("#pano .ps"); if (!s) return true;
  const now = `${s.clientWidth}|${s.scrollWidth}|${Math.round(s.scrollLeft)}`, w = window.__pst || (window.__pst = { v: "", t: 0 });
  if (w.v !== now) { w.v = now; w.t = performance.now(); return false; } return performance.now() - w.t > 200; }, null, { timeout: 3000, polling: 50 }).catch(() => {});

for (const [name, engine, dev] of PHONES) {
  const browser = await engine.launch();
  try {
    const ctx = await browser.newContext({ ...dev, locale: "he-IL", timezoneId: "Asia/Jerusalem" });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // a made-up 2:1 picture, drawn by the browser itself
    await page.goto(BASE + "/index.html");
    const img = await page.evaluate(() => {
      const c = document.createElement("canvas"); c.width = 2048; c.height = 1024; const x = c.getContext("2d");
      for (let i = 0; i < 16; i++) { x.fillStyle = `hsl(${i * 22},60%,${40 + (i % 2) * 20}%)`; x.fillRect(i * 128, 0, 128, 1024); }
      return c.toDataURL("image/jpeg", 0.8).split(",")[1];
    });
    let asked = 0;
    await ctx.route("**/*", async (r) => {
      const u = r.request().url();
      if (u.startsWith(BASE)) return r.continue();
      if (/supabase\.co\/functions\/v1\/pano/.test(u)) {
        if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
        asked++; await new Promise((z) => setTimeout(z, DELAY));
        return r.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify({ image: img, mime: "image/jpeg" }) });
      }
      return r.abort();
    });
    await page.goto(BASE + "/index.html?live=1");
    // the screen under the 360, and a button that opens it (the result screen's own button needs a made picture)
    await page.evaluate(() => {
      go("photo"); VZ.id = "11111111-1111-1111-1111-111111111111"; TICKET = "t";
      const b = document.createElement("button"); b.id = "openpano"; b.textContent = "360"; b.onclick = () => pano(); document.body.appendChild(b);
    });
    const motion = await page.evaluate(() => /DeviceOrientation|deviceorientation/.test(document.documentElement.innerHTML));
    motion ? bad(`${name}: the page asks for the phone's tilt`) : ok(`${name}: no tilt permission asked`);
    await page.locator("#openpano").focus(); await page.keyboard.press("Enter");
    await page.locator('#pano .pw[role="status"]').waitFor({ timeout: 3000 }).then(() => ok(`${name}: the wait is read out (role=status)`), () => bad(`${name}: no status box while waiting`));
    await page.locator("#pano .ps img").waitFor({ timeout: DELAY + 8000 });
    await page.waitForFunction(() => { const i = document.querySelector("#pano .ps img"); return i && i.complete && i.naturalWidth > 0; });
    await page.waitForTimeout(300);
    const g = () => page.evaluate(() => { const s = document.querySelector("#pano .ps"), i = s.querySelector("img"), o = document.getElementById("pano");
      return { sh: s.clientHeight, ih: i.getBoundingClientRect().height, sw: s.scrollWidth, cw: s.clientWidth, sl: Math.abs(s.scrollLeft),
        ta: getComputedStyle(s).touchAction, tao: getComputedStyle(o).touchAction, ob: getComputedStyle(s).overscrollBehaviorX }; });
    let m = await g();
    near(m.ih, m.sh, 2) ? ok(`${name}: the picture fills the height (${Math.round(m.ih)} px)`) : bad(`${name}: picture ${m.ih} px high in a ${m.sh} px box`);
    m.sw > m.cw * 1.5 ? ok(`${name}: it moves sideways (${m.sw} px wide in ${m.cw})`) : bad(`${name}: nothing to move (${m.sw} in ${m.cw})`);
    near(m.sl + m.cw / 2, m.sw / 2, 4) ? ok(`${name}: it opens at its middle`) : bad(`${name}: it opens at ${m.sl} of ${m.sw}`);
    m.ta === "pan-x" ? ok(`${name}: only sideways moves (touch-action pan-x)`) : bad(`${name}: touch-action is ${m.ta}`);
    m.tao === "none" ? ok(`${name}: the dark parts take no moves`) : bad(`${name}: the dark parts take ${m.tao}`);
    if (name.startsWith("Android")) m.ob === "contain" ? ok(`${name}: a drag past the end stays in the 360 (no swipe back)`) : bad(`${name}: overscroll-behavior-x is ${m.ob}`);
    // the customer looks a quarter of the way in, then turns the phone
    await page.evaluate(() => { const s = document.querySelector("#pano .ps"); s.dispatchEvent(new Event("pointerdown")); s.scrollLeft = s.scrollWidth * 0.25 - s.clientWidth / 2; s.dispatchEvent(new Event("scroll")); s.dispatchEvent(new Event("pointerup")); }); // the customer drags a quarter of the way in
    await page.waitForTimeout(1600); // past a swipe's glide, so the turn's own scrolls can't count as the customer's
    await page.setViewportSize({ width: dev.viewport.height, height: dev.viewport.width });
    await page.waitForTimeout(100); await settle(page);
    m = await g();
    if (m.sw <= m.cw + 1) ok(`${name}: on its side the whole 360 fits the screen (${m.sw} px in ${m.cw})`);
    else { const want = Math.min(Math.max(0, 0.25 * m.sw - m.cw / 2), m.sw - m.cw); // as close to the spot as the wider screen lets it scroll
      near(m.sl, want, 6) ? ok(`${name}: turning the phone keeps the same spot in view (as near as it scrolls)`) : bad(`${name}: after turning, scrolled to ${m.sl}, wanted ${Math.round(want)} of ${m.sw - m.cw}`); }
    const side = await page.evaluate(() => { const o = document.getElementById("pano"); return o && o.spot ? JSON.stringify(o.spot()) : "?"; }); // what the 360 kept while on its side, for the line below if it fails
    await page.setViewportSize(dev.viewport);
    await page.waitForTimeout(100); await settle(page);
    m = await g();
    near((m.sl + m.cw / 2) / m.sw, 0.25, 0.02) ? ok(`${name}: turning it back, the same spot is in view again`) : bad(`${name}: after turning back, the middle is at ${((m.sl + m.cw / 2) / m.sw).toFixed(2)} (scrolled ${m.sl} of ${m.sw}, screen ${m.cw}; kept on its side ${side}, now ${await page.evaluate(() => { const o = document.getElementById("pano"); return o && o.spot ? JSON.stringify(o.spot()) : "?"; })})`);
    // the phone's back button
    await page.goBack();
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => ({ open: !!document.getElementById("pano"), scr: S.scr }));
    !after.open && after.scr === "photo" ? ok(`${name}: back closes the 360 and the screen under it stays`) : bad(`${name}: after back: 360 open ${after.open}, screen ${after.scr}`);
    // open again (from the phone's memory or the cached picture) and close with ✕
    await page.locator("#openpano").focus(); await page.keyboard.press("Enter");
    await page.locator("#pano .ps img").waitFor({ timeout: DELAY + 8000 });
    asked <= 1 ? ok(`${name}: opening it again downloads nothing new`) : bad(`${name}: the 360 was asked for ${asked} times`);
    await page.locator("#pano .px").click();
    const back = await page.evaluate(() => ({ open: !!document.getElementById("pano"), focus: document.activeElement && document.activeElement.id }));
    !back.open && back.focus === "openpano" ? ok(`${name}: ✕ closes it and the focus goes back`) : bad(`${name}: after ✕: open ${back.open}, focus on ${back.focus}`);
    errors.length ? bad(`${name}: script errors: ${errors.join(" | ")}`) : ok(`${name}: no script errors`);
  } catch (e) { bad(`${name}: ${e.message.split("\n")[0]}`); } finally { await browser.close(); }
}
if (failed) { console.error(`${failed} 360-view checks failed`); process.exit(1); }
console.log("the 360 view works on both phones");
