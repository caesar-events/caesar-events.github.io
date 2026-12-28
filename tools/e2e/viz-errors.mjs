// The picture's error states on phones, in real browser engines: WebKit as an iPhone (390 px, and 360 px for the small
// ones) and Chromium as an Android phone. Run in CI with the e2e job. Nothing reaches a server: every outside request is
// blocked, and each state is set on the page the way the app sets it after the server's answer (VZ.err, VZ.code, VZ.fails).
// For each state, in Hebrew, Russian, Arabic and English (Russian runs longest), it checks on the result screen:
//  - the state's own box is there (title and words)
//  - nothing is wider than the phone
//  - each button under it is inside the screen, at least 44 px high, shows all its words, and a tap at its middle
//    reaches it (nothing covers it)
// The normal states get the same button checks: before a picture, while it's made (its waiting box fits), when it's ready
// (save or share, another one, the 360), and a picture from before a change.
// Error states: the daily limit (with and without an earlier picture), pictures paused, a photo the server can't use, a photo
// too small, no free floor, a picture that showed another place twice, one failure, two in a row, no connection, and a picture still on its way (also what a timeout ends in).
// In each one the customer can still go on to the spec: the send bar is there, on the screen and tappable (viz 24.12).
// Run:  python3 -m http.server 8080 &   then   node tools/e2e/viz-errors.mjs http://localhost:8080
import { chromium, webkit, devices } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
const small = { ...devices["iPhone 13"], viewport: { width: 360, height: 740 }, screen: { width: 360, height: 740 } };
const PHONES = [["iPhone (WebKit)", webkit, devices["iPhone 13"]], ["small iPhone (WebKit, 360 px)", webkit, small], ["Android (Chromium)", chromium, devices["Pixel 7"]]];
const LANGS = ["he", "ru", "ar", "en"];
const FAILED = "ההדמיה לא נוצרה הפעם. נסו שוב, ואם זה חוזר, אפשר לשלוח את המפרט גם בלי הדמיה.";
// [name, what the app stores after the answer, whether an earlier picture is on screen]
const STATES = [
  ["daily limit", { err: "נגמרו ההדמיות להיום.", code: 429 }, false],
  ["daily limit, earlier picture kept", { err: "נגמרו ההדמיות להיום.", code: 429 }, true],
  ["pictures paused", { err: "ההדמיות לא זמינות כרגע.", code: 429, paused: true }, false],
  ["photo it can't use", { err: "אי אפשר להכין הדמיה מהתמונה הזו. אם רואים בה אנשים, פנים או שלטים, נסו תמונה אחרת של המקום.", code: 422 }, false],
  ["photo too small", { err: "התמונה קטנה מדי להדמיה. נסו תמונה אחרת של המקום, ברורה יותר.", code: 422 }, false],
  ["no free floor", { err: "@NOFLOOR", code: "floor", why: "floor" }, false],
  ["place too small for the guests", { err: "x", code: "floor", why: "small" }, false],
  ["a selfie", { err: "x", code: "floor", why: "people" }, false],
  // the photo check on the server is on live since 26.12: a second "no" that the picture shows the same place ends here (422 "place")
  ["the picture showed another place, twice", { err: "x", code: "floor", stop: "other" }, false],
  ["failed once", { err: FAILED, code: 500, fails: 1 }, false],
  ["failed twice in a row", { err: FAILED, code: 500, fails: 2 }, false],
  ["failed, earlier picture kept", { err: FAILED, code: 500, fails: 1 }, true],
  ["no connection", { err: "אין חיבור לאינטרנט כרגע. בדקו את הרשת ונסו שוב.", code: 0, fails: 1 }, false],
  ["picture still on its way", { err: "@LOST", code: 0 }, false],
];
// the states with nothing wrong: [name, { busy, pic: "now" (the picture of what is chosen now) | "old" (from before a change) }]
const GOOD = [["before a picture", {}], ["while the picture is made", { busy: true }], ["picture ready", { pic: "now" }], ["picture from before a change", { pic: "old" }]];
let failed = 0, checked = 0;
const ok = () => { checked++; };
const bad = (m) => { failed++; console.error("FAIL " + m); };

for (const [phone, engine, dev] of PHONES) {
  const browser = await engine.launch();
  try {
    const ctx = await browser.newContext({ ...dev, locale: "he-IL", timezoneId: "Asia/Jerusalem" });
    await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(BASE + "/index.html?live=1");
    await page.waitForFunction(() => typeof go === "function" && typeof VZ === "object");
    // a made-up earlier picture, drawn by the browser itself
    await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 640; c.height = 480; const x = c.getContext("2d");
      x.fillStyle = "#8a7"; x.fillRect(0, 0, 640, 480); window.__pic = c.toDataURL("image/jpeg", 0.7); });
    for (const lang of LANGS) {
      const loaded = await page.evaluate(async (l) => {
        S.made = true; S.guests = 40; S.event = Object.assign({}, S.event || {}, { lang: l });
        if (l !== "he") { try { await loadChat(); await loadLang(); } catch (e) { return String(e); } }
        go("result"); return "";
      }, lang);
      if (loaded) { bad(`${phone}, ${lang}: the language lines did not load (${loaded})`); continue; }
      for (const [name, st, pic] of STATES) {
        const who = `${phone}, ${lang}, ${name}`;
        const m = await page.evaluate(([st, pic]) => {
          const err = st.err === "@NOFLOOR" ? NOFLOOR : st.err === "@LOST" ? LOST_MSG : st.err;
          S.photo = st.why ? window.__pic : null; S.read = st.why ? { why: st.why, size: st.why === "small" ? 15 : 0 } : null; // the photo check's made-up reading
          Object.assign(VZ, { on: true, busy: false, back: false, err, code: st.code, fails: st.fails || 0, paused: !!st.paused, stop: st.stop || '', stopG: S.guests,
            img: pic ? window.__pic : "", key: pic ? vizKey() : "" });
          keep();
          const sc = $("scr"), W = innerWidth, n = sc.querySelector(".notice");
          const out = { wide: Math.max(document.documentElement.scrollWidth, sc.scrollWidth) - W, notice: !!n, title: n ? n.querySelector("b").textContent : "",
            words: n ? (n.querySelector("p") || { textContent: "" }).textContent : "", noticeCut: n ? n.scrollWidth - n.clientWidth : 0, buttons: [] };
          // the buttons that go with the box: the row right after it
          const row = n && n.nextElementSibling && n.nextElementSibling.classList.contains("vact") ? n.nextElementSibling : null;
          for (const b of row ? row.querySelectorAll("button") : []) {
            b.scrollIntoView({ block: "center" });
            const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            out.buttons.push({ t: b.textContent.trim(), l: r.left, r: r.right, h: r.height, cut: b.scrollWidth - b.clientWidth, hit: !!hit && (hit === b || b.contains(hit)) });
          }
          // the way on to the spec without a picture: the send bar at the bottom of the result screen, whatever went wrong
          const cb = sc.querySelector(".cartbar");
          if (cb) { cb.scrollIntoView({ block: "end" }); const r = cb.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            out.cart = { h: r.height, in: r.top >= -1 && r.bottom <= innerHeight + 1, hit: !!hit && (hit === cb || cb.contains(hit)), to: (cb.getAttribute("onclick") || "").includes("checkout") }; }
          out.W = W; return out;
        }, [st, pic]);
        m.cart ? ok() : bad(`${who}: no way on to the spec (the send bar is missing)`);
        if (m.cart) {
          m.cart.to ? ok() : bad(`${who}: the send bar doesn't lead to the spec`);
          m.cart.h >= 44 && m.cart.in ? ok() : bad(`${who}: the send bar is ${Math.round(m.cart.h)} px high or off the screen`);
          m.cart.hit ? ok() : bad(`${who}: a tap on the send bar lands on something else`);
        }
        m.notice && m.title ? ok() : bad(`${who}: no box for it on the result screen`);
        m.wide <= 1 ? ok() : bad(`${who}: the screen is ${m.wide} px wider than the phone`);
        m.noticeCut <= 1 ? ok() : bad(`${who}: the box's words are cut by ${m.noticeCut} px`);
        m.buttons.length ? ok() : bad(`${who}: no buttons under the box ("${m.title}")`);
        for (const b of m.buttons) {
          b.l >= -1 && b.r <= m.W + 1 ? ok() : bad(`${who}: "${b.t}" is outside the screen (${Math.round(b.l)} to ${Math.round(b.r)} of ${m.W})`);
          b.h >= 44 ? ok() : bad(`${who}: "${b.t}" is ${Math.round(b.h)} px high, under 44`);
          b.cut <= 1 ? ok() : bad(`${who}: "${b.t}" doesn't show all its words (${b.cut} px cut)`);
          b.hit ? ok() : bad(`${who}: a tap at the middle of "${b.t}" lands on something else`);
        }
      }
      // the states with nothing wrong, the same checks on their buttons: before a picture, while it's made, when it's
      // ready (save or share, another one, the 360), and a picture from before a change
      for (const [name, st] of GOOD) {
        const who = `${phone}, ${lang}, ${name}`;
        const m = await page.evaluate((st) => {
          S.photo = S.read = null;
          Object.assign(VZ, { on: true, busy: !!st.busy, back: false, err: "", code: 200, fails: 0, paused: false, t0: Date.now(),
            img: st.pic ? window.__pic : "", key: st.pic === "now" ? vizKey() : st.pic ? "old" : "", id: st.pic ? "11111111-1111-1111-1111-111111111111" : "" });
          keep();
          const sc = $("scr"), W = innerWidth, wt = sc.querySelector(".vwait"), out = { wide: Math.max(document.documentElement.scrollWidth, sc.scrollWidth) - W, buttons: [], W };
          if (wt) { const r = wt.getBoundingClientRect(); out.wait = { l: r.left, r: r.right, cut: [...wt.querySelectorAll("b,small,span")].reduce((c, e) => Math.max(c, e.scrollWidth - e.clientWidth), 0) }; }
          out.onPic = sc.querySelectorAll(".stick .vold button").length; // UX 27.12 night: an outdated picture has its update button on the picture
          for (const b of sc.querySelectorAll(".stick .vact button, .stick .vpano, .stick .vold button")) {
            b.scrollIntoView({ block: "center" });
            const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            out.buttons.push({ t: b.textContent.trim().replace(/\s+/g, " "), l: r.left, r: r.right, h: r.height, cut: b.scrollWidth - b.clientWidth, hit: !!hit && (hit === b || b.contains(hit)) });
          }
          sc.scrollTop = 0; return out;
        }, st);
        m.wide <= 1 ? ok() : bad(`${who}: the screen is ${m.wide} px wider than the phone`);
        if (st.busy) { m.wait ? ok() : bad(`${who}: no waiting box while the picture is made`);
          if (m.wait) { m.wait.l >= -1 && m.wait.r <= m.W + 1 ? ok() : bad(`${who}: the waiting box is outside the screen`); m.wait.cut <= 1 ? ok() : bad(`${who}: the waiting box's words are cut by ${m.wait.cut} px`); } }
        else m.buttons.length ? ok() : bad(`${who}: no buttons under the picture`);
        if (st.pic === "old") m.onPic === 1 ? ok() : bad(`${who}: the update button is not on the outdated picture (${m.onPic})`);
        for (const b of m.buttons) {
          b.l >= -1 && b.r <= m.W + 1 ? ok() : bad(`${who}: "${b.t}" is outside the screen (${Math.round(b.l)} to ${Math.round(b.r)} of ${m.W})`);
          b.h >= 44 ? ok() : bad(`${who}: "${b.t}" is ${Math.round(b.h)} px high, under 44`);
          b.cut <= 1 ? ok() : bad(`${who}: "${b.t}" doesn't show all its words (${b.cut} px cut)`);
          b.hit ? ok() : bad(`${who}: a tap at the middle of "${b.t}" lands on something else`);
        }
      }
    }
    errors.length ? bad(`${phone}: script errors: ${errors.join(" | ")}`) : ok();
  } catch (e) { bad(`${phone}: ${e.message}`); }
  finally { await browser.close(); }
}
console.log(`${checked} checks passed, ${failed} failed (${PHONES.length} phones × ${LANGS.length} languages × ${STATES.length} picture error states and ${GOOD.length} normal ones)`);
process.exit(failed ? 1 : 0);
