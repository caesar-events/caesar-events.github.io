// The back office's item photo step (coordinator 29.12), on the preview (admin.html?demo), in a real headless Chromium on a 390 px
// phone and at 1440. Every picture is made in the page itself (a canvas), so the repo holds no photo and nothing leaves the page.
// What the staff member sees at each step:
//   - a phone photo taken sideways (EXIF turn 6): it uploads and shows upright (taller than wide)
//   - a very large photo (6000 × 4000): it uploads, and what is kept is at most 1600 px on its long side
//   - a small one (300 × 200) and a long strip (1600 × 400): one plain line each, nothing uploaded
//   - a dark photo: it uploads, with "התמונה כהה. כדאי לצלם שוב באור"
//   - a file that isn't a picture: "לא הצלחנו לפתוח את התמונה. נסו תמונה אחרת"
//   - a new item: its photo shows in the form and in "כך זה ייראה ללקוח"
// After each step nothing on the page is wider than the screen.
// Run: serve the repo root (python3 -m http.server 8080), then node tools/e2e/admin-photo.mjs http://localhost:8080
import { chromium } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
const LINE = "צלמו את הפריט לבד, מקרוב, באור יום ועל רקע חלק.";
const SAY = { small: "התמונה קטנה מדי. צלמו מקרוב יותר", shape: "התמונה צרה וארוכה מדי. צלמו את הפריט כולו", unreadable: "לא הצלחנו לפתוח את התמונה. נסו תמונה אחרת", dark: "התמונה כהה. כדאי לצלם שוב באור", done: "התמונה עלתה. היא תישמר עם הפריט." };
let fails = 0;
const ok = (cond, what) => { console.log((cond ? "ok   " : "FAIL ") + what); if (!cond) fails++; };

// a JPEG with an EXIF note that says "turn 90° to the right" (orientation 6), as a phone held sideways writes it
function withTurn(jpeg, turn) {
  const tiff = Buffer.from([0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0]);
  const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  const len = Buffer.alloc(2); len.writeUInt16BE(body.length + 2);
  return Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1]), len, body, jpeg.subarray(2)]);
}

async function run(width, height, label) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height }, locale: "he-IL" });
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => ok(false, `${label}: no page error (${e.message})`));
  await page.goto(BASE + "/admin.html?demo");
  await page.getByRole("button", { name: "פריטים" }).first().click();
  await page.locator("button.iadd").waitFor({ timeout: 20000 });

  // pictures drawn in the page: a light piece on a plain background, or all dark
  const make = (w, h, dark, type = "image/jpeg") => page.evaluate(async ([w, h, dark, type]) => {
    const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d");
    g.fillStyle = dark ? "#111" : "#f4f1ea"; g.fillRect(0, 0, w, h); g.fillStyle = dark ? "#222" : "#8a6a3c"; g.fillRect(w * 0.3, h * 0.2, w * 0.4, h * 0.6);
    const b = await new Promise((ok) => c.toBlob(ok, type, 0.9)); const u = new Uint8Array(await b.arrayBuffer()); let s = ""; for (const x of u) s += String.fromCharCode(x); return btoa(s);
  }, [w, h, dark, type]).then((b64) => Buffer.from(b64, "base64"));
  const fits = async (what) => ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${label}: ${what}: nothing wider than the screen`);
  const line = () => page.locator("#iph").innerText();
  const pick = async (file) => { await page.locator("label.btn", { hasText: "מהגלריה" }).locator("input[type=file]").setInputFiles(file); await page.waitForFunction(() => !/מעלים/.test(document.getElementById("iph")?.textContent || ""), null, { timeout: 20000 }); };
  const shown = () => page.evaluate(() => { const i = document.getElementById("iimg"); return i && i.tagName === "IMG" && i.complete ? { w: i.naturalWidth, h: i.naturalHeight, src: i.src } : null; });

  // an item already in the catalog that the staff can change (not one the calculator counts, which is read-only)
  const id = await page.evaluate(() => itemsAll().find((i) => !i.lock).id);
  await page.evaluate((id) => itemOpen(id), id);
  await page.locator("#iph").waitFor();
  ok((await line()) === LINE, `${label}: the line under the photo buttons`);
  await fits("item page");

  await pick({ name: "IMG_0001.jpg", mimeType: "image/jpeg", buffer: withTurn(await make(1200, 900), 6) });
  ok((await line()) === SAY.done, `${label}: sideways phone photo: "${SAY.done}"`);
  await page.waitForFunction(() => { const i = document.getElementById("iimg"); return i && i.tagName === "IMG" && i.complete && i.naturalWidth > 0 && /^data:/.test(i.src); }, null, { timeout: 15000 });
  let s = await shown(); ok(s && s.h > s.w, `${label}: sideways phone photo shows upright (${s && s.w}×${s && s.h})`);
  await fits("after the sideways photo");

  await pick({ name: "IMG_0002.jpg", mimeType: "image/jpeg", buffer: await make(6000, 4000) });
  ok((await line()) === SAY.done, `${label}: very large photo: "${SAY.done}"`);
  await page.waitForFunction((prev) => { const i = document.getElementById("iimg"); return i && i.tagName === "IMG" && i.complete && i.naturalWidth > 0 && i.src !== prev; }, s && s.src); s = await shown(); ok(s && Math.max(s.w, s.h) <= 1600, `${label}: very large photo kept at 1600 px or less (${s && s.w}×${s && s.h})`);
  await fits("after the large photo");

  const before = (await shown())?.src;
  await pick({ name: "small.jpg", mimeType: "image/jpeg", buffer: await make(300, 200) });
  ok((await line()) === SAY.small, `${label}: small photo: "${SAY.small}"`);
  await pick({ name: "strip.jpg", mimeType: "image/jpeg", buffer: await make(1600, 400) });
  ok((await line()) === SAY.shape, `${label}: long strip: "${SAY.shape}"`);
  ok((await shown())?.src === before, `${label}: a refused photo changes nothing on the page`);

  await pick({ name: "dark.jpg", mimeType: "image/jpeg", buffer: await make(900, 900, true) });
  ok((await line()) === SAY.dark, `${label}: dark photo uploads with "${SAY.dark}"`);

  await pick({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 not a picture") });
  ok((await line()) === SAY.unreadable, `${label}: a file that isn't a picture: "${SAY.unreadable}"`);
  await fits("after the refused file");

  // leaving asks once, as there is an unsaved photo; leave without saving
  await page.getByRole("button", { name: "→ כל הפריטים" }).click();
  ok(await page.getByText("לשמור את השינוי?").isVisible(), `${label}: leaving with a new photo asks "לשמור את השינוי?"`);
  await page.getByRole("button", { name: "לצאת בלי לשמור" }).click();

  // a new item: the photo shows in the form and in the customer's preview
  await page.locator("button.iadd").click();
  await page.locator("#iph").waitFor();
  await pick({ name: "IMG_0003.jpg", mimeType: "image/jpeg", buffer: await make(1000, 1000) });
  ok((await line()) === SAY.done, `${label}: new item photo: "${SAY.done}"`);
  ok(await page.evaluate(() => { const p = document.getElementById("ipimg"); return !!p && p.tagName === "IMG"; }), `${label}: new item photo shows in "כך זה ייראה ללקוח"`);
  await fits("new item");
  await browser.close();
}

await run(390, 844, "phone 390");
await run(1440, 900, "computer 1440");
console.log(fails ? `${fails} failed` : "all photo steps passed");
process.exit(fails ? 1 : 0);
