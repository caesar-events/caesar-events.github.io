// The seating diagram's full view (planOpen) on phones, in real browser engines: WebKit as an iPhone and Chromium as an
// Android phone, in Hebrew and Russian. Run in CI with the e2e job. Nothing reaches a server: every outside request is blocked.
// For each phone and language it checks:
//  - the "תרשים הושבה" button opens it as a dialog
//  - the diagram is inside the screen and as wide as its card (or its own limit, centred); a tall one scrolls inside the card, never the page
//  - ✕ is inside the screen, 44 px, and nothing covers it
//  - turning the phone and back keeps the diagram inside the screen
//  - ✕ closes it
// Run:  python3 -m http.server 8080 &   then   node tools/e2e/viz-plan.mjs http://localhost:8080
import { chromium, webkit, devices } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
const PHONES = [["iPhone (WebKit)", webkit, devices["iPhone 13"]], ["Android (Chromium)", chromium, devices["Pixel 7"]]];
const LANGS = ["he", "ru"];
let failed = 0, checked = 0;
const ok = () => { checked++; };
const bad = (m) => { failed++; console.error("FAIL " + m); };
const measure = (page) => page.evaluate(() => { const o = document.getElementById("planv"); if (!o) return null;
  const pv = o.querySelector(".pv"), sv = pv.querySelector("svg"), c = pv.getBoundingClientRect(), s = sv ? sv.getBoundingClientRect() : null, x = o.querySelector(".px").getBoundingClientRect();
  const hit = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2);
  return { W: innerWidth, H: innerHeight, pageWide: document.documentElement.scrollWidth - innerWidth, svg: !!s,
    c: { l: c.left, r: c.right, t: c.top, b: c.bottom }, s: s && { l: s.left, r: s.right, w: s.width }, inner: pv.clientWidth - parseFloat(getComputedStyle(pv).paddingLeft) - parseFloat(getComputedStyle(pv).paddingRight), cap: sv ? parseFloat(getComputedStyle(sv).maxWidth) || 1e9 : 1e9, mid: (c.left + c.right) / 2,
    x: { l: x.left, r: x.right, t: x.top, w: x.width, h: x.height, hit: !!hit && (hit === o.querySelector(".px") || o.querySelector(".px").contains(hit)) } }; });
const inside = (m, who, when) => {
  m.c.l >= -1 && m.c.r <= m.W + 1 && m.c.t >= -1 && m.c.b <= m.H + 1 ? ok() : bad(`${who}: ${when}the diagram's card is outside the screen (${Math.round(m.c.l)}..${Math.round(m.c.r)} × ${Math.round(m.c.t)}..${Math.round(m.c.b)} in ${m.W}×${m.H})`);
  // as wide as the card, or as wide as the diagram lets itself grow (its own max-width: drawn size + 15%), centred
  const want = Math.min(m.inner, m.cap);
  m.s && Math.abs(m.s.w - want) <= 2 ? ok() : bad(`${who}: ${when}the diagram is ${m.s ? Math.round(m.s.w) : 0} px wide, wanted ${Math.round(want)} (card ${Math.round(m.inner)}, its own limit ${Math.round(m.cap)})`);
  m.s && Math.abs((m.s.l + m.s.r) / 2 - m.mid) <= 2 ? ok() : bad(`${who}: ${when}the diagram is not centred in its card`);
  m.pageWide <= 1 ? ok() : bad(`${who}: ${when}the page is ${m.pageWide} px wider than the phone`);
};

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
      await page.waitForFunction(() => typeof go === "function" && typeof planOpen === "function");
      const loaded = await page.evaluate(async (l) => {
        S.made = true; S.guests = 80; S.event = Object.assign({}, S.event || {}, { lang: l });
        if (l !== "he") { try { await loadChat(); await loadLang(); } catch (e) { return String(e); } }
        Object.assign(VZ, { on: true, busy: true, back: false, err: "", code: 200, fails: 0, paused: false, t0: Date.now(), img: "", key: "" });
        go("result"); $("scr").scrollTop = 0; return typeof seatPlan === "function" && seatPlan() ? "" : "no seating plan for 80 guests";
      }, lang);
      if (loaded) { bad(`${who}: ${loaded}`); await ctx.close(); continue; }
      // while the picture is made, the button under it opens the diagram
      const pb = page.locator("#scr .stick .vact button[onclick*='planOpen']");
      if (!(await pb.count())) { bad(`${who}: no seating diagram button under the picture`); await ctx.close(); continue; }
      await pb.first().click();
      const open = await page.waitForFunction(() => !!document.querySelector("#planv .pv svg"), null, { timeout: 3000 }).then(() => true, () => false);
      open ? ok() : bad(`${who}: the button doesn't open the seating diagram`);
      if (!open) { await ctx.close(); continue; }
      (await page.evaluate(() => document.getElementById("planv").getAttribute("role"))) === "dialog" ? ok() : bad(`${who}: the diagram's view is not a dialog`);
      let m = await measure(page);
      inside(m, who, "");
      m.x.l >= -1 && m.x.r <= m.W + 1 && m.x.t >= -1 ? ok() : bad(`${who}: ✕ is outside the screen`);
      m.x.w >= 44 && m.x.h >= 44 ? ok() : bad(`${who}: ✕ is ${Math.round(m.x.w)}×${Math.round(m.x.h)} px, under 44`);
      m.x.hit ? ok() : bad(`${who}: a tap on ✕ lands on something else`);
      await page.setViewportSize({ width: dev.viewport.height, height: dev.viewport.width }); await page.waitForTimeout(400);
      inside(await measure(page), who, "after turning the phone, ");
      await page.setViewportSize(dev.viewport); await page.waitForTimeout(400);
      inside(await measure(page), who, "after turning back, ");
      await page.locator("#planv .px").click();
      (await page.evaluate(() => !document.getElementById("planv"))) ? ok() : bad(`${who}: ✕ doesn't close the seating diagram`);
      errors.length ? bad(`${who}: script errors: ${errors.join(" | ")}`) : ok();
      await page.evaluate(() => { VZ.busy = false; });
      await ctx.close();
    }
  } catch (e) { bad(`${phone}: ${e.message}`); }
  finally { await browser.close(); }
}
console.log(`${checked} checks passed, ${failed} failed (${PHONES.length} phones × ${LANGS.length} languages, the seating diagram's full view)`);
process.exit(failed ? 1 : 0);
