// The customer's file from the save button (spec/spec.js documentHTML) in a real browser engine, 25.12: the four language
// copies and the biggest list (tools/preview/spec/out, rebuilt by tools/preview/spec/build.mjs). Run in CI with the e2e job.
// Nothing reaches a server: every outside request is blocked.
// For each page it checks:
//  - printed on A4 (what "שמירה כ-PDF" saves) it takes one or two pages
//  - on a 360 px phone nothing runs past the screen's width, and the letterhead, the title line and the next steps show
//  - the page reads right to left in Hebrew and Arabic, left to right in English and Russian
// Run:  python3 -m http.server 8080 &   then   node tools/e2e/spec-doc.mjs http://localhost:8080
import { chromium } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
const PAGES = [["he", "rtl"], ["en", "ltr"], ["ru", "ltr"], ["ar", "rtl"], ["long-he", "rtl"], ["70-he", "rtl"]];
// the 70-line order (25.12) may take more than two pages: it is held to three, and its count is printed for the record
const MAX = { "70-he": 3 };
let failed = 0, checked = 0;
const ok = () => { checked++; };
const bad = (m) => { failed++; console.error("FAIL " + m); };

const browser = await chromium.launch();
try {
  for (const [name, dir] of PAGES) {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2 });
    await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${BASE}/tools/preview/spec/out/spec-${name}.html`, { waitUntil: "load" });
    const s = await page.evaluate(() => {
      const r = (q) => { const e = document.querySelector(q); return e ? e.getBoundingClientRect() : null; };
      return { dir: document.documentElement.dir, sw: document.documentElement.scrollWidth, w: innerWidth,
        k: r(".k i"), sub: r(".sub"), st: document.querySelectorAll(".st li").length, h1: r("h1") };
    });
    s.dir === dir ? ok() : bad(`${name}: dir is ${s.dir}, not ${dir}`);
    s.sw <= s.w + 1 ? ok() : bad(`${name}: the page is ${s.sw} px wide on a ${s.w} px phone`);
    s.k && s.k.left >= 0 && s.k.right <= s.w + 1 ? ok() : bad(`${name}: the letterhead's date is not on the screen`);
    s.sub && s.sub.height > 0 ? ok() : bad(`${name}: no line under the title`);
    s.st === 3 ? ok() : bad(`${name}: ${s.st} next steps, not 3`);
    const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true, printBackground: true });
    const n = (pdf.toString("latin1").match(/\/Type\s*\/Page(?![s\w])/g) || []).length;
    n >= 1 && n <= (MAX[name] || 2) ? ok() : bad(`${name}: printed on ${n} A4 pages, at most ${MAX[name] || 2} expected`);
    console.log(`${name}: ${n} A4 page${n === 1 ? "" : "s"}`);
    errors.length ? bad(`${name}: page errors: ${errors.join(" | ")}`) : ok();
    if (failed) await page.screenshot({ path: "e2e-failure.png", fullPage: true }).catch(() => {});
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(failed ? `spec doc: ${failed} failed of ${checked}` : `spec doc: ${checked} checks passed`);
process.exit(failed ? 1 : 0);
