// The customer flow on an iPhone engine (WebKit, iPhone 13 profile: touch, mobile, Safari's user agent) at 375 and 390 px,
// with the same walk in Chromium beside it, so what differs on an iPhone shows. UX 29.12: Noam and most customers are on
// an iPhone, and the other walks run in Chromium. Demo mode with every outside request blocked: no server, no picture
// made by a model, no cost, no secrets. One more WebKit run loads every file of the page slowly (a weak connection).
// Each screen is saved as a picture in e2e-webkit/ (the job keeps it as the artifact "webkit-walk"), named
// engine-width-step.png, so a person can lay the iPhone and Chrome pictures side by side.
// It fails only on a fault on the iPhone engine:
// - a field a customer types in with text under 16 px (Safari zooms the whole page in when it is tapped);
// - a screen wider than the phone (a sideways scroll);
// - the list's "לסיום ההזמנה" bar or the spec's send bar outside the screen when the page is scrolled to the end,
//   or covering the last line of the list;
// - a new screen that opens scrolled down (a scroll jump), or a chat that doesn't keep its newest line in view;
// - the date field not taking a date;
// - a step that doesn't appear, or a script error.
// What only differs between the engines (font height, page height) is printed as "diff", not failed.
// The real iPhone keyboard can't be shown here; Noam's phone covers it.
// Run:  python3 -m http.server 8080 &   then   node tools/e2e/webkit-walk.mjs http://localhost:8080
import { webkit, chromium, devices } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
const OUT = "e2e-webkit";
mkdirSync(OUT, { recursive: true });
const errors = [], faults = [], records = {};
const step = (n) => console.log("ok   " + n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const phone = (w) => ({ ...devices["iPhone 13"], viewport: { width: w, height: w === 375 ? 667 : 844 }, screen: { width: w, height: w === 375 ? 667 : 844 }, locale: "he-IL", timezoneId: "Asia/Jerusalem" });

async function stop(page, m) {
  console.error("FAIL " + m);
  try { console.error("page text: " + (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 700)); } catch {}
  try { await page.screenshot({ path: `${OUT}/failure.png`, fullPage: true }); } catch {}
  throw new Error(m);
}

// what a screen looks like to a customer, measured the same way on both engines
async function look(page, how, name) {
  await page.waitForTimeout(900); // the soft movement between screens ends first
  await page.screenshot({ path: `${OUT}/${how}-${name}.png` });
  const r = await page.evaluate(() => {
    const vis = (e) => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width > 0 && b.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
    const small = [...document.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]),textarea,select")]
      .filter(vis).map((e) => ({ id: e.id || e.getAttribute("aria-label") || e.placeholder || e.tagName, px: parseFloat(getComputedStyle(e).fontSize) })).filter((x) => x.px < 16);
    const h = document.querySelector("#scr h2, [role=dialog] h2, h2");
    const sc = document.getElementById("scr") || document.scrollingElement;
    return { sw: document.documentElement.scrollWidth, w: innerWidth, y: Math.round(sc.scrollTop), small, h2: h ? Math.round(h.getBoundingClientRect().height) : 0, ph: document.documentElement.scrollHeight, fonts: document.fonts.status };
  });
  (records[name] ||= {})[how] = r;
  if (how.startsWith("webkit")) {
    if (r.sw > r.w + 1) faults.push(`${how} ${name}: the screen is ${r.sw}px wide on a ${r.w}px phone`);
    for (const s of r.small) faults.push(`${how} ${name}: the field "${s.id}" has ${s.px}px text, so Safari zooms in when it is tapped (needs 16px)`);
  }
  step(`${how}: ${name}`);
  return r;
}
// a new screen opens at its top (the screens scroll inside #scr, not the window)
async function atTop(page, how, name) {
  const y = await page.evaluate(() => Math.round(Math.max(scrollY, (document.getElementById("scr") || {}).scrollTop || 0)));
  if (y > 4 && how.startsWith("webkit")) faults.push(`${how} ${name}: the screen opened scrolled down by ${y}px`);
}
// a fixed bar at the end of the page: inside the screen and not over the last line
async function barAtEnd(page, how, name, bar, last) {
  await page.evaluate(() => { const sc = document.getElementById("scr") || document.scrollingElement; sc.scrollTop = sc.scrollHeight; window.scrollTo(0, document.documentElement.scrollHeight); });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${how}-${name}-end.png` });
  const r = await page.evaluate(([b, l]) => {
    const be = document.querySelector(b), bb = be?.getBoundingClientRect();
    // the last thing on the page above the bar: the deepest visible element with words, outside the bar
    let lb = null;
    if (l) for (const e of [...document.querySelectorAll("#scr *")].reverse()) {
      if (be && (be === e || be.contains(e) || e.contains(be)) || e.children.length || !e.textContent.trim()) continue;
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e); if (r.height && r.width && cs.visibility !== "hidden") { lb = r; lb.what = e.tagName + " " + e.textContent.trim().slice(0, 30); break; }
    }
    return { bar: bb ? { top: Math.round(bb.top), bottom: Math.round(bb.bottom) } : null, last: lb ? Math.round(lb.bottom) : null, what: lb ? lb.what : "", vh: innerHeight };
  }, [bar, last]);
  if (!how.startsWith("webkit")) return;
  if (!r.bar) return faults.push(`${how} ${name}: no ${bar} at the end of the page`);
  if (r.bar.bottom > r.vh + 1 || r.bar.top < 0) faults.push(`${how} ${name}: the bar ${bar} is outside the screen at the end of the page (${r.bar.top}-${r.bar.bottom} of ${r.vh})`);
  if (r.last != null && r.last > r.bar.top + 1) faults.push(`${how} ${name}: the bar covers the last line "${r.what}" (its bottom at ${r.last}, the bar's top at ${r.bar.top})`);
}

async function walk(engine, how, w, { slow = false } = {}) {
  const browser = await engine.launch();
  const ctx = await browser.newContext(phone(w));
  await ctx.route("**/*", async (r) => {
    if (!r.request().url().startsWith(BASE)) return r.abort(); // nothing leaves the local server
    if (slow) await sleep(700); // every file of the page arrives late, one by one as the browser asks
    return r.continue();
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${how}: ${e.message}`));
  const see = async (what, loc, t = 20000) => { try { await loc.first().waitFor({ state: "visible", timeout: t }); } catch { await stop(page, `${how}: ${what} did not appear`); } };
  const chat = page.getByRole("dialog", { name: "קיסר סטודיו" });
  const chips = chat.getByRole("group", { name: "תשובות מוכנות" }).getByRole("button");
  const t0 = Date.now(), chatDate = inDays(40);
  try {
    await page.goto(BASE + "/index.html", { waitUntil: "commit" });
    if (slow) { await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}/${how}-loading.png` }); }
    await see("home screen", page.getByRole("button", { name: "להתחיל מתמונה" }), slow ? 60000 : 20000);
    if (slow) step(`${how}: the home screen came after ${Math.round((Date.now() - t0) / 1000)} s`);
    await look(page, how, "1-home");

    await page.getByRole("button", { name: "להתחיל מתמונה" }).tap();
    await see("sign-up", page.getByRole("heading", { name: "נרשמים ומתחילים" }));
    await atTop(page, how, "2-signup");
    await look(page, how, "2-signup");
    await page.getByRole("textbox", { name: "מייל" }).tap();
    await page.getByRole("textbox", { name: "מייל" }).fill("test@example.com");
    await page.getByRole("textbox", { name: "טלפון" }).fill("050-0000000");
    await page.getByRole("button", { name: /^(להמשיך|לשלוח לי קוד)$/ }).tap();

    await see("photo screen", page.getByRole("heading", { name: /צלמו את המקום|בחרו תמונה של המקום/ }));
    await atTop(page, how, "3-photo");
    await look(page, how, "3-photo");
    await page.getByRole("button", { name: /מקום לדוגמה/ }).tap();

    await see("chat", chat.getByText("ספרו לי על האירוע שלכם"), 30000);
    await look(page, how, "4-chat");
    // the chat: the first chip each time; at the "when" question the date field (390) or "עוד לא יודעים" (375)
    let n = 0, dated = false;
    for (const until = Date.now() + 90000; Date.now() < until;) {
      if (await page.locator("#scr .cartbar").first().isVisible().catch(() => false)) break;
      const df = chat.locator("#chctl:not(.wait) #cdt");
      if (w === 390 && !dated && await df.isVisible().catch(() => false)) {
        await look(page, how, "5-chat-date");
        await df.fill(chatDate); // a picked date waits for "זה התאריך" (Noam 29.12: no date without a press)
        if (await df.isVisible().catch(() => false)) await chat.getByRole("button", { name: "זה התאריך", exact: true }).tap().catch(() => {});
        const next = await chat.getByText("מתי ביום?").last().waitFor({ state: "visible", timeout: 6000 }).then(() => true, () => false);
        if (!next && how.startsWith("webkit")) faults.push(`${how}: the chat's date field did not take ${chatDate} (no "מתי ביום?" after it)`);
        dated = true; n++; await page.waitForTimeout(400); continue;
      }
      const sum = chat.getByRole("group", { name: "מה שהבנתי" });
      if (await sum.isVisible().catch(() => false) && !records["6-chat-summary"]?.[how]) await look(page, how, "6-chat-summary");
      const c = chips.first();
      if (await c.isVisible().catch(() => false)) {
        await c.tap(); n++;
        await page.waitForTimeout(500);
        // the newest line stays in view after an answer
        const kept = await page.evaluate(() => { const l = document.querySelector("[role=dialog] [role=log]"); return !l || l.scrollHeight - l.scrollTop - l.clientHeight < 40; });
        if (!kept && how.startsWith("webkit")) faults.push(`${how}: after answer ${n} the chat's newest line is out of view`);
      } else await page.waitForTimeout(250);
    }
    step(`${how}: chat answered (${n} answers)`);
    if (w === 390 && !dated) faults.push(`${how}: the chat never showed its date field`);
    const wait = page.getByRole("heading", { name: "רגע, מסדרים." });
    if (await wait.isVisible().catch(() => false)) await look(page, how, "7-wait");

    await see("list", page.locator("#scr .cartbar"), slow ? 60000 : 30000);
    await atTop(page, how, "8-list");
    await look(page, how, "8-list");
    await barAtEnd(page, how, "8-list", "#scr .cartbar", true);
    await page.locator("#scr .cartbar").tap();

    await see("spec", page.getByRole("heading", { name: "סיום ההזמנה" }));
    await atTop(page, how, "9-spec");
    await look(page, how, "9-spec");
    await page.locator("#addr").tap();
    await page.locator("#addr").fill("הרצל 1, תל אביב");
    // the chat's date reaches the spec by itself
    if (dated) { const got = await page.locator("#date").inputValue(); if (got !== chatDate && how.startsWith("webkit")) faults.push(`${how}: the chat's date (${chatDate}) is not on the spec (it shows "${got}")`); }
    const d = inDays(45);
    await page.locator("#date").fill(d); if (await page.locator("#dok").isVisible().catch(() => false)) await page.locator("#dok").click(); /* Noam 29.12: the date counts after "זה התאריך" */
    if ((await page.locator("#date").inputValue()) !== d && how.startsWith("webkit")) faults.push(`${how}: the spec's date field did not take ${d}`);
    await barAtEnd(page, how, "9-spec", "#scr .bar", null);
    await page.locator("#knob").tap();
    await page.waitForTimeout(400);
    await page.locator("#knob").tap();
    await see("sent screen (demo)", page.locator("#scr").getByText("דמו: ככה נראה המסך אחרי השליחה"), slow ? 60000 : 20000);
    await atTop(page, how, "10-sent");
    await look(page, how, "10-sent");
    step(`${how}: walked to the sent screen in ${Math.round((Date.now() - t0) / 1000)} s`);
  } finally { await browser.close(); }
}

// Two events on one iPhone (Friday's first must, coordinator 29.12): the hosted app (?live=1&chat=script) with fake server
// replies (sign-up and saving answered here, nothing else), so no server, mail or picture model is reached.
// Event A gets hand counts through + and −, one item down to 0, one extra and one wish, then its own address and date on
// the spec. "אירוע חדש" starts event B, which must start clean and gets other answers, guests and date. Then back to A
// from the opening screen, a reload, and back to B: each must keep its own counts, extras, wishes, date and spec.
async function twoEvents(engine, how) {
  const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, OPTIONS" };
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: "application/json", headers: CORS, body: JSON.stringify(body) });
  const browser = await engine.launch();
  const ctx = await browser.newContext(phone(390));
  await ctx.route("**/*", async (r) => {
    const u = r.request().url(), m = r.request().method();
    if (u.startsWith(BASE)) return r.continue();
    if (/supabase\.co/.test(u)) {
      if (m === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
      if (/\/rest\/v1\/products/.test(u)) return json(r, []);
      if (/\/functions\/v1\/api$/.test(u) && m === "POST") {
        let a = ""; try { a = JSON.parse(r.request().postData() || "{}").action; } catch {}
        if (a === "join") return json(r, { ticket: "e2e-ticket" });
        if (a === "event") return json(r, { ok: true });
        if (a === "catalog") return json(r, { ok: true, v: 0, overlay: null }); // release 17: no staff file, so the repo list
      }
      if (/\/functions\/v1\/(visualize|pano|advise)$/.test(u)) return json(r, { error: "not found" }, 404);
    }
    return r.abort();
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${how}: ${e.message}`));
  const see = async (what, loc, t = 20000) => { try { await loc.first().waitFor({ state: "visible", timeout: t }); } catch { await stop(page, `${how}: ${what} did not appear`); } };
  const chat = page.getByRole("dialog", { name: "קיסר סטודיו" });
  const chips = chat.getByRole("group", { name: "תשובות מוכנות" }).getByRole("button");
  const bar = page.locator("#scr .cartbar"), specH = page.getByRole("heading", { name: "סיום ההזמנה" });
  // what belongs to one event: its answers, hand counts, own extras, wishes, address and date, and the spec's lines
  const state = () => page.evaluate(() => ({ guests: S.guests, date: S.date || "", addr: S.addr || "", hq: JSON.stringify(S.hq || {}), xMine: JSON.stringify(Object.assign({}, S.xMine || {}, Object.fromEntries(Object.entries(S.add || {}).filter(([k, v]) => v && !["cloth", "dish", "crew"].includes(k))))), /* own extras: an app piece (S.xMine) or a piece from Caesar's list (S.add); release 14: a piece with no room asks the rep instead, so the first "להוסיף" can be either */ xWish: JSON.stringify(S.xWish || {}) }));
  const specRows = async () => (await page.locator("#scr .row").allTextContents()).map((t) => t.replace(/\s+/g, " ").trim()).join(" | ");
  const toList = async () => {
    if (await specH.isVisible().catch(() => false)) await page.getByRole("button", { name: "חזרה לאירוע" }).tap();
    if (!(await bar.first().waitFor({ state: "visible", timeout: 6000 }).then(() => true, () => false))) {
      step(`${how}: on screen "${await page.evaluate(() => S.scr)}", not the list`);
      const on = page.getByRole("button", { name: /^(להראות לי את האירוע|לראות את האירוע|להמשיך לשאלות על האירוע|להמשיך בשיחה)$/ });
      if (await on.first().isVisible().catch(() => false)) await on.first().tap();
    }
    await see("the list", bar, 30000);
  };
  async function answer(pick, date, wish) {
    await see("chat", chat.getByText("ספרו לי על האירוע שלכם"), 30000);
    let wished = false;
    for (const until = Date.now() + 90000; Date.now() < until;) {
      if (await bar.first().isVisible().catch(() => false)) break;
      // after a wish the chat says what it took and offers its own way on, outside the ready answers
      const on = chat.getByRole("button", { name: /^(לראות את האירוע|להראות לי את האירוע)$/ });
      if (await on.last().isVisible().catch(() => false)) { await on.last().tap(); await page.waitForTimeout(600); continue; }
      const df = chat.locator("#chctl:not(.wait) #cdt");
      if (date && await df.isVisible().catch(() => false)) { await df.fill(date); if (await df.isVisible().catch(() => false)) await chat.getByRole("button", { name: "זה התאריך", exact: true }).tap().catch(() => {}); await page.waitForTimeout(500); continue; }
      if (wish && !wished && await chat.getByRole("group", { name: "מה שהבנתי" }).isVisible().catch(() => false)) {
        await chat.getByRole("textbox", { name: "בקשה במילים שלכם" }).fill(wish);
        await chat.getByRole("button", { name: /^(שליחה|Send)$/ }).tap(); wished = true; await page.waitForTimeout(600); continue;
      }
      const all = chips, k = await all.count();
      if (k) { const c = all.nth(Math.min(pick, k - 1)); if (await c.isVisible().catch(() => false)) { await c.tap(); await page.waitForTimeout(500); continue; } }
      await page.waitForTimeout(250);
    }
    await see("the list", bar, 30000);
  }
  const spec = async (addr, date) => {
    await bar.tap(); await see("spec", specH);
    await page.locator("#addr").fill(addr); await page.locator("#addr").press("Tab").catch(() => {});
    if (date && !(await page.locator("#date").inputValue())) await page.locator("#date").fill(date); if (await page.locator("#dok").isVisible().catch(() => false)) await page.locator("#dok").click(); /* Noam 29.12: the date counts after "זה התאריך" */
    await page.waitForTimeout(500);
    return specRows();
  };
  const same = async (name, want, rows) => {
    const got = await state();
    // the address is not kept with a saved event on purpose (UX round 52, and the privacy notice says so): the spec asks for it again
    for (const k of Object.keys(want)) if (k !== "addr" && got[k] !== want[k]) faults.push(`${how} ${name}: ${k} is ${got[k]}, it should be ${want[k]}`);
    if (rows != null) { await bar.tap().catch(() => {}); await see("spec", specH); const r = await specRows(); if (r !== rows) faults.push(`${how} ${name}: the spec changed:\n  was  ${rows.slice(0, 300)}\n  now  ${r.slice(0, 300)}`); await toList(); }
    step(`${how}: ${name} kept (${got.guests} guests, date ${got.date || "none"})`);
  };
  try {
    await page.goto(BASE + "/index.html?live=1&chat=script");
    await see("home", page.getByRole("button", { name: "להתחיל מתמונה" }));
    await page.getByRole("button", { name: "להתחיל מתמונה" }).tap();
    await see("sign-up", page.getByRole("heading", { name: "נרשמים ומתחילים" }));
    await page.getByRole("textbox", { name: "מייל" }).fill("test@example.com");
    await page.getByRole("textbox", { name: "טלפון" }).fill("050-0000000");
    await page.getByRole("button", { name: /^(להמשיך|לשלוח לי קוד)$/ }).tap();
    await see("photo", page.getByRole("heading", { name: /צלמו את המקום|בחרו תמונה של המקום/ }));
    await page.getByRole("button", { name: /מקום לדוגמה/ }).tap();

    // event A: first answers, a wish at the summary, then hand counts, one item to 0, one extra
    await answer(0, "", "פינת ישיבה ליד הבר");
    const names = await page.locator("#scr button[aria-label^='עוד ']").evaluateAll((b) => b.map((x) => x.getAttribute("aria-label").slice(4)));
    if (names.length < 3) await stop(page, `${how}: the list of A has only ${names.length} cards with + and −`);
    await page.getByRole("button", { name: "עוד " + names[0], exact: true }).tap();
    await page.getByRole("button", { name: "עוד " + names[0], exact: true }).tap();
    await page.getByRole("button", { name: "פחות " + names[1], exact: true }).tap();
    // one item down to 0: tap − until its count is 0 (or the card leaves the list)
    const z = names[names.length - 1];
    for (let i = 0; i < 400; i++) {
      const minus = page.getByRole("button", { name: "פחות " + z, exact: true });
      if (!(await minus.isVisible().catch(() => false))) break;
      const n = await minus.locator("xpath=..").locator("[aria-label$='ברשימה']").getAttribute("aria-label").catch(() => "");
      if (/^0 /.test(n || "")) break;
      if (await minus.isDisabled().catch(() => false)) break;
      await minus.tap(); await page.waitForTimeout(60);
    }
    const add = page.locator("#scr button[aria-label^='להוסיף ']").first();
    await add.scrollIntoViewIfNeeded(); await add.tap(); await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${how}-A-list.png` });
    const rowsA = await spec("הרצל 1, תל אביב", inDays(40));
    const A = await state();
    if (A.hq === "{}" || A.xMine === "{}") faults.push(`${how}: event A kept no hand counts (${A.hq}) or no extra (${A.xMine})`);
    step(`${how}: event A ready (${A.guests} guests, counts ${A.hq.length} chars, extras ${A.xMine}, wishes ${A.xWish})`);
    await toList();

    // event B from the list screen's "אירוע חדש": it must start clean
    await page.locator("#scr").getByRole("button", { name: "אירוע חדש", exact: true }).last().tap();
    await see("the new-event sheet", page.getByRole("button", { name: "כן, אירוע חדש" }));
    await page.getByRole("button", { name: "כן, אירוע חדש" }).tap();
    // release 17 (Noam 29.12): a new event asks mail and phone again, filled in; the same two go on without a code
    await see("details for B", page.getByRole("heading", { name: "הפרטים שלכם" }));
    if ((await page.getByRole("textbox", { name: "מייל" }).inputValue()) !== "") faults.push(`${how}: the details came filled in (Noam 30.12: customers fill in their own)`); await page.getByRole("textbox", { name: "מייל" }).fill("test@example.com"); await page.getByRole("textbox", { name: "טלפון" }).fill("050-0000000");
    await page.getByRole("button", { name: "להמשיך" }).tap();
    await see("photo for B", page.getByRole("heading", { name: /צלמו את המקום|בחרו תמונה של המקום/ }));
    const B0 = await state();
    for (const k of ["hq", "xMine", "xWish"]) if (B0[k] !== "{}") faults.push(`${how}: event B did not start clean, ${k} is ${B0[k]}`);
    if (B0.addr || B0.date) faults.push(`${how}: event B did not start clean (address "${B0.addr}", date "${B0.date}")`);
    await page.getByRole("button", { name: /מקום לדוגמה/ }).tap();
    await answer(1, inDays(70), "");
    const rowsB = await spec("ויצמן 5, כפר סבא", inDays(70));
    const B = await state();
    if (B.guests === A.guests) console.log(`note ${how}: B got the same guests as A (${B.guests}); the second chips gave no other count`);
    if (B.date === A.date) faults.push(`${how}: B has A's date ${A.date}`);
    if (rowsB === rowsA) faults.push(`${how}: B's spec is the same as A's`);
    step(`${how}: event B ready (${B.guests} guests, date ${B.date})`);

    // back to A from the opening screen
    await page.getByRole("button", { name: "קיסר סטודיו: למסך הפתיחה" }).tap();
    await see("A on the opening screen", page.getByRole("button", { name: "להמשיך", exact: true }));
    await page.screenshot({ path: `${OUT}/${how}-home-two.png` });
    await page.getByRole("button", { name: "להמשיך", exact: true }).first().tap();
    // Noam 29.12: going on with a saved event asks mail and phone first, filled in; the same two go on without a code
    await see("details before A", page.getByRole("heading", { name: "הפרטים שלכם" }));
    if ((await page.getByRole("textbox", { name: "מייל" }).inputValue()) !== "") faults.push(`${how}: the details came filled in (Noam 30.12: customers fill in their own)`); await page.getByRole("textbox", { name: "מייל" }).fill("test@example.com"); await page.getByRole("textbox", { name: "טלפון" }).fill("050-0000000");
    await page.getByRole("button", { name: "להמשיך", exact: true }).tap();
    await page.waitForTimeout(1200);
    await toList();
    await same("A after B", A, rowsA);
    // a reload keeps A
    await page.reload();
    await page.waitForTimeout(1500);
    const cta = page.getByRole("button", { name: /^להמשיך(:| באירוע שלכם)/ });
    if (await cta.isVisible().catch(() => false)) {
      await cta.tap();
      // Noam 29.12: going on with a saved event asks mail and phone first, filled in; the same two go on without a code
      await see("details before A after a reload", page.getByRole("heading", { name: "הפרטים שלכם" }));
      if ((await page.getByRole("textbox", { name: "מייל" }).inputValue()) !== "") faults.push(`${how}: the details came filled in (Noam 30.12: customers fill in their own)`); await page.getByRole("textbox", { name: "מייל" }).fill("test@example.com"); await page.getByRole("textbox", { name: "טלפון" }).fill("050-0000000");
      await page.getByRole("button", { name: "להמשיך", exact: true }).tap();
    }
    await toList();
    await same("A after a reload", A, rowsA);
    // and B is still there, as it was
    await page.getByRole("button", { name: "קיסר סטודיו: למסך הפתיחה" }).tap();
    await see("B on the opening screen", page.getByRole("button", { name: "להמשיך", exact: true }));
    await page.getByRole("button", { name: "להמשיך", exact: true }).first().tap();
    // Noam 29.12: going on with a saved event asks mail and phone first, filled in; the same two go on without a code
    await see("details before B", page.getByRole("heading", { name: "הפרטים שלכם" }));
    if ((await page.getByRole("textbox", { name: "מייל" }).inputValue()) !== "") faults.push(`${how}: the details came filled in (Noam 30.12: customers fill in their own)`); await page.getByRole("textbox", { name: "מייל" }).fill("test@example.com"); await page.getByRole("textbox", { name: "טלפון" }).fill("050-0000000");
    await page.getByRole("button", { name: "להמשיך", exact: true }).tap();
    await page.waitForTimeout(1200);
    await toList();
    await same("B after A and a reload", B, rowsB);
  } finally { await browser.close(); }
}

// A date typed with the keyboard on a computer (UX 29.12): the field changes at every digit and the first digit of the year
// reads as year 0002, which used to answer at once ("15 ביוני 2"). Now nothing is sent until the year is whole, and Enter
// with a half date says so. Chromium types into the field's parts; where an engine's date field takes no typing, it says so.
async function typedDate(engine, how, half) {
  const browser = await engine.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "he-IL", timezoneId: "Asia/Jerusalem" });
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${how}: ${e.message}`));
  const see = async (what, loc, t = 20000) => { try { await loc.first().waitFor({ state: "visible", timeout: t }); } catch { await stop(page, `${how}: ${what} did not appear`); } };
  const chat = page.getByRole("dialog", { name: "קיסר סטודיו" });
  const chips = chat.getByRole("group", { name: "תשובות מוכנות" }).getByRole("button");
  try {
    await page.goto(BASE + "/index.html");
    await page.getByRole("button", { name: "להתחיל מתמונה" }).press("Enter");
    await page.getByRole("textbox", { name: "מייל" }).fill("x");
    await page.getByRole("textbox", { name: "טלפון" }).fill("x");
    await page.getByRole("textbox", { name: "טלפון" }).press("Enter");
    await see("photo", page.getByRole("heading", { name: /בחרו תמונה של המקום|צלמו את המקום/ }));
    await page.getByRole("button", { name: /מקום לדוגמה/ }).press("Enter");
    await see("chat", chat.getByText("ספרו לי על האירוע שלכם"), 30000);
    const df = chat.locator("#chctl:not(.wait) #cdt");
    for (const until = Date.now() + 40000; Date.now() < until && !(await df.isVisible().catch(() => false));) {
      const c = chips.first(); if (await c.isVisible().catch(() => false)) { await c.press("Enter"); } await page.waitForTimeout(400);
    }
    if (!(await df.isVisible().catch(() => false))) await stop(page, `${how}: no date field in the chat`);
    const y = new Date().getFullYear() + 1;
    await df.focus();
    if (half) {
      await page.keyboard.type("1506" + "2", { delay: 60 }); // day, month and the first digit of the year (he-IL: dd.mm.yyyy)
      await page.waitForTimeout(600);
      const mid = await df.inputValue().catch(() => "gone");
      if (mid === "" && !(await df.evaluate((i) => i.validity.badInput).catch(() => false))) { console.log(`note ${how}: this engine's date field takes no typing here, so only the calendar path is checked`); return; }
      if (!(await df.isVisible().catch(() => false))) { faults.push(`${how}: the chat took the date after the first digit of the year (it had "${mid}")`); return; }
      await page.keyboard.press("Enter");
      await page.waitForTimeout(400);
      const msg = (await chat.locator("#cdmsg").textContent().catch(() => "")) || "";
      if (!(await df.isVisible().catch(() => false))) faults.push(`${how}: Enter sent a half-typed year`);
      else if (!msg.trim()) faults.push(`${how}: Enter with a half-typed year said nothing`);
      else step(`${how}: a half year waits, and Enter says "${msg.trim()}"`);
      return;
    }
    await page.keyboard.type("1506" + y, { delay: 60 });
    const typed = await df.inputValue().catch(() => "gone");
    if (typed === "") { console.log(`note ${how}: this engine's date field takes no typing here`); return; }
    await page.waitForTimeout(500);
    if (!(await df.isVisible().catch(() => false))) { faults.push(`${how}: the whole typed date went in before any press (Noam 29.12: only "זה התאריך" or Enter sends it)`); return; }
    await page.keyboard.press("Enter"); // the press that sends it
    const ok = await chat.getByText("מתי ביום?").last().waitFor({ state: "visible", timeout: 6000 }).then(() => true, () => false);
    const mine = (await chat.locator("[role=log] .me").allInnerTexts().catch(() => [])).pop() || (await chat.locator("[role=log]").innerText().catch(() => "")).slice(-160);
    if (!ok) faults.push(`${how}: the whole typed date was not taken (the field had "${typed}")`);
    else if (!mine.includes(String(y))) faults.push(`${how}: the typed year ${y} is not in the answer "${mine.trim()}"`);
    else step(`${how}: the whole typed date went in as "${mine.replace(/\s+/g, " ").trim()}"`);
  } finally { await browser.close(); }
}

for (const w of [375, 390]) {
  await walk(webkit, `webkit-${w}`, w);
  await walk(chromium, `chrome-${w}`, w);
}
await walk(webkit, "webkit-390-slow", 390, { slow: true });
await twoEvents(webkit, "webkit-two-events");
for (const [e, n] of [[chromium, "chrome"], [webkit, "webkit"]]) { await typedDate(e, `${n}-1440-half-date`, true); await typedDate(e, `${n}-1440-typed-date`, false); }

// what differs between the engines on the same screen (not a fault by itself)
for (const [name, by] of Object.entries(records)) for (const w of [375, 390]) {
  const a = by[`webkit-${w}`], b = by[`chrome-${w}`];
  if (!a || !b) continue;
  if (Math.abs(a.h2 - b.h2) > 6) console.log(`diff ${w} ${name}: heading ${a.h2}px on the iPhone engine, ${b.h2}px in Chrome`);
  if (Math.abs(a.ph - b.ph) > b.ph * 0.08) console.log(`diff ${w} ${name}: page ${a.ph}px tall on the iPhone engine, ${b.ph}px in Chrome`);
  if (a.fonts !== "loaded") console.log(`diff ${w} ${name}: fonts still "${a.fonts}" on the iPhone engine`);
}
if (errors.length) { console.error("FAIL script errors on the page:\n" + errors.join("\n")); process.exit(1); }
if (faults.length) { console.error("FAIL on the iPhone engine:\n" + [...new Set(faults)].join("\n")); process.exit(1); }
console.log(`webkit-walk: the customer flow works on the iPhone engine at 375 and 390 px and on a slow connection, and two events on one phone keep their own counts, extras, wishes, dates and specs; pictures of every screen in ${OUT}/`);
