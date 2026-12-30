// The waits after sign-up on a 390 px phone (UX waits pass, 25.12): the chat, the picture and the send, each with a server
// that is slow (10 and 40 seconds), fails once, fails twice, or with the connection dropping midway and coming back.
// In each case the customer must see what is happening, lose nothing they entered (here: the guest count, 31, and the
// address), and have one clear way on. Run in CI with the e2e job, next to flow.mjs.
// Nothing reaches a server: the hosted app (?live=1) runs with every server function answered here by fake replies
// (the same shapes as tools/e2e/flow.mjs), so no run costs money or uses a daily limit.
// Run:  python3 -m http.server 8080 &   then   node tools/e2e/waits.mjs http://localhost:8080
import { chromium, devices } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
const errors = [], serverCalls = [];
const step = (n) => console.log("ok   " + n);
const fail = async (page, m) => {
  console.error("FAIL " + m);
  try { console.error("page text: " + (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 900)); } catch {}
  if (errors.length) console.error("script errors so far:\n" + errors.join("\n"));
  try { await page.screenshot({ path: "e2e-waits-failure.png", fullPage: true }); console.error("screenshot: e2e-waits-failure.png"); } catch {}
  throw new Error(m);
};
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, OPTIONS" };
const json = (r, body, status = 200) => r.fulfill({ status, contentType: "application/json", headers: CORS, body: JSON.stringify(body) }).then(() => true, () => true);
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const phone = { ...devices["iPhone 13"], viewport: { width: 390, height: 780 }, screen: { width: 390, height: 780 }, locale: "he-IL", timezoneId: "Asia/Jerusalem" };
// a 1×1 picture, enough for the page to show "a picture came"
const PIC = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC";

const chatOf = (page) => page.getByRole("dialog", { name: /^(קיסר סטודיו|Caesar Studio|قيصر ستوديو)$/ });
const chipsOf = (page) => chatOf(page).getByRole("group", { name: /^(תשובות מוכנות|Ready answers|Готовые ответы|إجابات جاهزة)$/ }).getByRole("button");
const FELL = "העוזר החכם לא עונה כרגע, אז נמשיך בשאלות קצרות. כל מה שעניתם נשמר.";
const FELL_OFF = "נראה שהחיבור לאינטרנט נפל. נמשיך בשאלות קצרות, וכל מה שעניתם נשמר.";

// fake(u, req, r) answers a request to the server functions, or returns false to leave it blocked (and counted)
async function open(browser, how, fake) {
  const ctx = await browser.newContext(phone);
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.startsWith(BASE)) return r.continue();
    if (/supabase\.co/.test(u)) {
      if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
      if (await fake(u, r.request(), r)) return;
      serverCalls.push(`${how}: ${r.request().method()} ${u.split("?")[0]}`);
    }
    return r.abort();
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${how}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push(`${how}: console: ${m.text()}`); });
  const see = async (what, loc, t = 15000) => {
    try { await loc.and(page.locator("*:visible")).first().waitFor({ state: "visible", timeout: t }); } catch { await fail(page, `${how}: ${what} did not appear`); }
    step(`${how}: ${what}`);
  };
  return { ctx, page, see };
}
const bodyOf = (req) => { try { return JSON.parse(req.postData() || "{}"); } catch { return {}; } };
// the parts every run answers the same way: the catalog keeps the app's own list, sign-up gets a ticket at once
const base = (u, req, r) => {
  if (/\/rest\/v1\/products/.test(u)) return json(r, []);
  if (/\/functions\/v1\/pano$/.test(u)) return json(r, { error: "not found" }, 404);
  if (/\/functions\/v1\/api$/.test(u) && req.method() === "POST") {
    const a = bodyOf(req).action;
    if (a === "join") return json(r, { ticket: "e2e-ticket" });
    if (a === "event") return json(r, { ok: true });
    if (a === "catalog") return json(r, { ok: true, v: 0, overlay: null }); // release 17: no staff file, the repo list
  }
  return null;
};

// home → sample place → 31 guests → the chat opens. A returning customer (signed up on this phone before), so the AI chat
// runs with their ticket and no sign-up shows; tools/e2e/flow.mjs walks the sign-up after the questions (UX 27.12 night).
async function toChat(page, see, url, first = "ספרו לי על האירוע שלכם", fresh = false) {
  if (!fresh) await page.addInitScript(() => { try { localStorage.setItem("ks_me", JSON.stringify({ u: "test@example.com", p: "050-0000000", n: "", t: "e2e-ticket" })); } catch {} });
  await page.goto(url);
  await see("home screen (hosted)", page.getByRole("button", { name: "להתחיל מתמונה" }));
  await page.getByRole("button", { name: "להתחיל מתמונה" }).click();
  if (fresh) { // release 11: a new customer signs up right after the brown button, then photographs their own place
    await see("sign-up first", page.getByRole("textbox", { name: "מייל" }), 20000);
    await page.getByRole("textbox", { name: "מייל" }).fill("test@example.com");
    await page.getByRole("textbox", { name: "טלפון" }).fill("050-0000000");
    await page.getByRole("button", { name: /^(להמשיך|לשלוח לי קוד)$/ }).click();
    await see("photo screen", page.getByRole("heading", { name: /צלמו את המקום|בחרו תמונה של המקום/ }), 30000);
    await page.locator((await page.locator("#fgal").count()) ? "#fgal" : "#fcam").setInputFiles("assets/venue.jpg");
  } else { // release 17 (Noam 29.12): a known customer sees the sign-up too; release 18 (Noam 30.12): the boxes start empty, and the same two go on with "להמשיך", no code
    await see("known customer's details", page.getByRole("heading", { name: "הפרטים שלכם" }), 20000);
    if ((await page.getByRole("textbox", { name: "מייל" }).inputValue()) !== "") await fail(page, "a known customer's details came filled in (Noam 30.12)");
    await page.getByRole("textbox", { name: "מייל" }).fill("test@example.com"); await page.getByRole("textbox", { name: "טלפון" }).fill("050-0000000");
    await page.getByRole("button", { name: "להמשיך" }).click();
    await see("photo screen", page.getByRole("heading", { name: /צלמו את המקום|בחרו תמונה של המקום/ }), 30000);
    await page.getByRole("button", { name: /מקום לדוגמה/ }).click();
  }
  // UX 27.12 night: no guests screen; the chat opens by itself on its page. These tests are about the waits, so the count is
  // set to 31 here and the chat is told not to ask it (flow.mjs answers the count question in the chat).
  await see("conversation page", page.getByRole("heading", { name: "ספרו לנו על האירוע" }), 30000);
  await page.evaluate(() => { S.guests = 31; S.guestsAsk = false; });
  await chatOf(page).waitFor({ state: "visible", timeout: 8000 }).catch(() => {});
  if (!(await chatOf(page).isVisible().catch(() => false))) await page.getByRole("button", { name: /להמשיך לשאלות על האירוע|להמשיך בשיחה/ }).click();
  await see("chat opens", chatOf(page).getByText(first));
}
// tap the first ready answer until the chat is done; returns how many answers it took
async function finishChat(page, how, until = 90000) {
  const goOn = chatOf(page).getByRole("button", { name: "לראות את האירוע" }), bar = page.locator("#scr .cartbar");
  let n = 0;
  for (const end = Date.now() + until; Date.now() < end;) {
    if (await goOn.isVisible().catch(() => false)) { await goOn.click(); return n; }
    if (await bar.first().isVisible().catch(() => false)) return n; // the chat can end on the list by itself
    const chip = chipsOf(page).first();
    if (await chip.isVisible().catch(() => false)) { await chip.click().catch(() => {}); n++; await sleep(300); } else await sleep(250);
  }
  await fail(page, `${how}: the chat did not finish (${n} answers)`);
}
// the list is for the 31 guests the customer chose before the wait
async function kept(page, see, how) {
  await see("the list, still for 31 guests", page.locator("#scr").getByRole("button", { name: /^31 אורחים/ }), 30000); // the guests chip on the event screen
}

// 1. The chat: the AI server is slow (12 s, past the page's 11 s wait since 27.12; 40 s), fails once, fails twice, or the phone goes offline before it answers.
// Every case falls back to the short fixed questions with one calm line, the answers so far kept, and the chat ends on the list.
// Since 26.12 one failed turn is not the end: "fail-once" gets the fixed seating question meanwhile, then the AI's own question,
// with no line about the AI at all (the other cases still fail again and fall back).
async function chat(browser, mode) {
  const how = "chat-" + mode, turns = [];
  const fake = async (u, req, r) => {
    const b0 = base(u, req, r); if (b0) return b0;
    if (/\/functions\/v1\/visualize$/.test(u)) return json(r, { error: "not found" }, 404);
    if (/\/functions\/v1\/advise$/.test(u) && req.method() === "POST") {
      const b = bodyOf(req);
      if (b.size) return json(r, { seated: 0 });
      turns.push(b);
      const n = turns.length;
      if (mode === "slow-12") await sleep(12000);
      if (mode === "slow-40") await sleep(40000);
      if ((mode === "fail-once" && n === 1) || mode === "fail-twice") return json(r, { error: "server" }, 500);
      if (n === 1 || (mode === "fail-once" && n === 2)) return json(r, { ok: true, ask: "יש רחבת ריקודים?", options: ["כן", "לא"] }); // fail-once: the turn after the failed one asks
      return json(r, { done: true, chair: "ch-byron", table: "tb-oak", extras: [], cloth: false, layout: "", style: "כפרי", wish: "", profile: {}, reason: "r" });
    }
    return false;
  };
  const { ctx, page, see } = await open(browser, how, fake);
  await toChat(page, see, BASE + "/index.html?live=1&chat=ai"); // the model-led chat, behind ?chat=ai since 28.12
  if (mode === "offline") await ctx.setOffline(true);
  // the fixed opening questions are on the phone; the first answer after them goes to the AI server
  const back = mode === "fail-once", line = back ? "יש רחבת ריקודים?" : mode === "offline" ? FELL_OFF : FELL, said = chatOf(page).getByText(line);
  for (const end = Date.now() + 40000; Date.now() < end && !(await said.isVisible().catch(() => false));) {
    const chip = chipsOf(page).first();
    if (await chip.isVisible().catch(() => false)) { await chip.click().catch(() => {}); await sleep(300); } else await sleep(250);
  }
  await see(back ? `the AI is back with its own question: "${line}"` : `one calm line: "${line.split(".")[0]}"`, said, 2000);
  if (back && await chatOf(page).getByText(FELL).isVisible().catch(() => false)) await fail(page, `${how}: a line about the AI after one failed turn`);
  if (mode === "offline") await ctx.setOffline(false);
  if (!(await chipsOf(page).count())) await fail(page, `${how}: after the line there is no answer to tap`);
  step(`${how}: the short questions go on with ready answers`);
  const n = await finishChat(page, how);
  step(`${how}: the chat ended after ${n} more answers`);
  await kept(page, see, how);
  await ctx.close();
}

// 2. The picture: fails once (one "try again"), fails twice ("go on without a picture" first, "try again" beside it),
// the connection drops when it is asked for (said at once, not after a minute of looking), then a 10 s picture arrives.
// A second run: a 40 s picture shows the wait box moving on to its later stage, and arrives.
// A third run (viz 28.12): a slow phone connection, like a garden at the edge of 3G. The page's own files load through
// Chromium's network throttling (400 ms, 500 kbit/s each way), and since the fake server answers inside the browser, each
// request to it also waits for its upload at that speed (its body size over 62.5 KB/s) before a 25 s picture.
// The wait box must come within 10 s of the list, no failure box may show, and the picture arrives.
const SLOW = { latency: 400, downloadThroughput: 62500, uploadThroughput: 62500, offline: false };
const upload = (req) => sleep(400 + ((req.postData() || "").length / SLOW.uploadThroughput) * 1000);
async function picture(browser, mode) {
  const how = "picture-" + mode, made = new Set(), sizes = [];
  let asks = 0;
  const fake = async (u, req, r) => {
    const b0 = base(u, req, r); if (b0) return b0;
    if (/\/functions\/v1\/advise$/.test(u)) return json(r, { error: "not found" }, 404);
    if (/\/functions\/v1\/visualize$/.test(u)) {
      if (req.method() === "GET") return json(r, { provider: "gemini" });
      const b = bodyOf(req);
      if (mode.startsWith("slow-net")) { sizes.push(`${b.clear ? "emptying" : b.fetch ? "pick-up" : "picture"} ${Math.round((req.postData() || "").length / 1024)} KB`); await upload(req); }
      if (b.fetch) return made.has(b.fetch) ? json(r, { image: PIC, mime: "image/png", id: b.fetch }) : json(r, { error: "not found" }, 404);
      if (b.clear) return json(r, { error: "not found" }, 404);
      asks++;
      if (mode === "fails" && asks <= 2) return json(r, { error: "server" }, 500);
      await sleep(mode === "slow-40" ? 40000 : mode.startsWith("slow-net") ? 25000 : 10000);
      made.add(b.job);
      return json(r, { image: PIC, mime: "image/png", id: b.job, provider: "gemini" });
    }
    return false;
  };
  const { ctx, page, see } = await open(browser, how, fake);
  if (mode.startsWith("slow-net")) { const cdp = await ctx.newCDPSession(page); await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", SLOW); }
  await toChat(page, see, BASE + "/index.html?live=1&chat=script", undefined, mode === "slow-net-new");
  await finishChat(page, how);
  await kept(page, see, how);
  const tList = Date.now();
  const scr = page.locator("#scr"), img = scr.locator('img[alt="הדמיה של המקום ערוך לאירוע עם הציוד שנבחר"]');
  const again = scr.getByRole("button", { name: "לנסות שוב" }), without = scr.getByRole("button", { name: "להמשיך בלי הדמיה" });
  if (mode === "fails") {
    await see("first failure: one way on, try again", again, 30000);
    if (await without.count()) await fail(page, `${how}: after one failure "go on without" already comes first`);
    await again.click();
    await see("second failure: go on without a picture", without, 30000);
    await see("…and try again beside it", again);
    await kept(page, see, how);
    // the phone loses its connection, and the customer tries again
    await ctx.setOffline(true);
    const t0 = Date.now();
    await again.click();
    // either the page's own offline bar ("אין חיבור כרגע. כל מה שבחרתם שמור…") or the picture's line says it
    await see("no connection, said at once", page.getByText(/אין חיבור (?:לאינטרנט )?כרגע/).first(), 8000);
    if (Date.now() - t0 > 8000) await fail(page, `${how}: the no-connection line took ${Date.now() - t0} ms`);
    await ctx.setOffline(false);
    await page.waitForTimeout(1500); // the page may go on by itself once the connection is back
    if (await again.isVisible().catch(() => false)) await again.click();
  }
  await see("the wait box while the picture is made", scr.locator(".vwait"), 10000);
  if (mode.startsWith("slow-net")) {
    step(`${how}: wait box ${Math.round((Date.now() - tList) / 1000)} s after the list`);
    const failed = scr.getByText(/ההדמיה לא נוצרה|אין חיבור/);
    for (const end = Date.now() + 60000; Date.now() < end && !(await img.isVisible().catch(() => false));) {
      if (await failed.first().isVisible().catch(() => false)) await fail(page, `${how}: a failure line showed on a slow connection`);
      await sleep(500);
    }
    step(`${how}: the picture came ${Math.round((Date.now() - tList) / 1000)} s after the list; requests ${sizes.join(", ")}`);
  }
  if (mode === "slow-40") await see("the wait box moves on to its later stage", scr.locator(".vwait").getByText("בודקים שהמקום נשאר כמו בתמונה שלכם"), 40000);
  await see("the picture arrives", img, 60000);
  await kept(page, see, how);
  await ctx.close();
}

// 3. The send, on one spec screen: the server fails (twice), the phone is offline (said as "we couldn't confirm"),
// then a server that takes 40 s on the first try: the slow note, the retry note, and the spec arrives once.
// The address and the date stay in their fields all along, and every try carries the same order key.
async function send(browser) {
  const how = "send", keys = [];
  let tries = 0, off = false; // the page's routes still answer while the context is offline, so an offline try is cut here
  const fake = async (u, req, r) => {
    const b0 = base(u, req, r); if (b0) return b0;
    if (/\/functions\/v1\/(visualize|advise)$/.test(u)) return json(r, { error: "not found" }, 404);
    if (/\/functions\/v1\/api$/.test(u) && req.method() === "POST") {
      const b = bodyOf(req);
      if (b.action === "order") {
        keys.push(b.order_key);
        if (off) return r.abort("internetdisconnected").then(() => true, () => true);
        tries++;
        if (tries <= 2) return json(r, { error: "server" }, 500);
        if (tries === 3) { await sleep(40000); return json(r, { error: "late" }, 504); } // the page has given up on this one by now
        return json(r, { ok: true, no: "K-E2E1", delivered: true, mailed: true });
      }
    }
    return false;
  };
  const { ctx, page, see } = await open(browser, how, fake);
  await toChat(page, see, BASE + "/index.html?live=1&chat=script");
  await finishChat(page, how);
  await kept(page, see, how);
  const scr = page.locator("#scr");
  await scr.locator(".cartbar").click();
  await see("spec screen", page.getByRole("heading", { name: "סיום ההזמנה" }));
  const addr = "הרצל 1, תל אביב", date = inDays(40);
  await page.locator("#addr").fill(addr);
  await page.locator("#date").fill(date); if (await page.locator("#dok").isVisible().catch(() => false)) await page.locator("#dok").click(); /* Noam 29.12: the date counts after "זה התאריך" */
  const slide = async () => { await page.locator("#knob").click(); await sleep(400); await page.locator("#knob").click(); };
  const still = async (when) => {
    const [a, d] = await Promise.all([page.locator("#addr").inputValue(), page.locator("#date").inputValue()]);
    if (a !== addr || d !== date) await fail(page, `${how}: ${when}: the address or the date was lost (${a} / ${d})`);
  };
  for (const n of [1, 2]) {
    await slide();
    await see(`server error ${n}: "not sent yet", everything kept`, page.locator("#senderr").getByText("המפרט עוד לא נשלח"), 20000);
    await still(`after error ${n}`);
  }
  await ctx.setOffline(true); off = true;
  await slide();
  // since #858 (26.12) a send with no network waits for it, up to 90 s across all its tries, before it says so
  await see("offline: we couldn't confirm it arrived, and it won't go twice", page.locator("#senderr").getByText("לא הצלחנו לוודא שהמפרט הגיע"), 120000);
  await still("offline");
  await ctx.setOffline(false); off = false;
  // the retry note shows only for a moment before the sent screen, so the page keeps a record of every note it showed
  const RETRY = "החיבור איטי. מנסים שוב, המפרט לא יישלח פעמיים.";
  await page.evaluate((t) => { window.__notes = []; new MutationObserver(() => { const x = document.body.innerText; if (x.includes(t) && !window.__notes.length) window.__notes.push(t); }).observe(document.body, { subtree: true, childList: true, characterData: true }); }, RETRY);
  const t0 = Date.now();
  await slide();
  await see("a slow send says it is still on its way", page.getByText("עוד רגע, המפרט בדרך…"), 20000);
  await see("sent screen", scr.getByText("K-E2E1"), 60000);
  if (!(await page.evaluate(() => window.__notes.length))) await fail(page, `${how}: the retry note ("${RETRY}") never showed`);
  step(`${how}: the retry note showed: trying again, it won't go twice`);
  step(`${how}: the slow send arrived after ${Math.round((Date.now() - t0) / 1000)} s`);
  if (new Set(keys.filter((k) => k)).size !== 1) await fail(page, `${how}: the tries carried ${new Set(keys).size} order keys, so a second spec could be made (${keys.join(", ")})`);
  step(`${how}: all ${keys.length} tries carried one order key`);
  await ctx.close();
}

const browser = await chromium.launch();
try {
  for (const m of ["slow-12", "slow-40", "fail-once", "fail-twice", "offline"]) await chat(browser, m);
  await picture(browser, "fails");
  await picture(browser, "slow-40");
  await picture(browser, "slow-net");
  await picture(browser, "slow-net-new"); // release 11's order: a new customer, sign-up first, their own photo (the emptying step uploads it too)
  await send(browser);
} finally { await browser.close(); }
if (serverCalls.length) { console.error("FAIL a request went to the server that this test does not answer itself:\n" + serverCalls.join("\n")); process.exit(1); }
if (errors.length) { console.error("FAIL script errors on the page:\n" + errors.join("\n")); process.exit(1); }
console.log("e2e waits: on a 390 px phone the chat, the picture and the send each say what is happening when the server is slow, fails once or twice, or the connection drops, keep what the customer entered, and leave one clear way on");
