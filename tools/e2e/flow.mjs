// End-to-end check of the app in a real (headless) browser, run in CI on every pull request. Nothing here reaches a server.
// 1. Customer flow, demo mode, on three phone widths (360, 390 and 414 px): home → photo → guests → sign-up → chat → list
//    → spec → sent. Once with the sample place, once with an uploaded photo; the 390 sample run answers the chat's
//    "when" question with the date chip and checks that the date reaches the spec. Every screen must fit the width.
// 2. Coming back (resume flow): the hosted app (?live=1) with every server function answered here by fake replies.
//    A chat left midway comes back after a reload on the same question, with the chat's short "טוב שחזרתם."; after the tab is
//    closed, the home screen offers "להמשיך באירוע שלכם" and the chat goes on from the same question.
// 3. The rep page (admin.html) with sample specs: a wrong code, sign in, the spec from the email link opens, change its
//    status, save the follow-up, and the catalog, costs and overview tabs draw.
// 5. Live send: the hosted app to "sent", where the order the page builds goes to the REAL api function and the rep desk
//    (tools/e2e/real-server.mts, offline), so a page/server mismatch on a customer's spec fails here.
// Every request that leaves the local server is either answered by a fake reply in this file or blocked, so no run can
// reach the server functions, Google or a mail service, cost money or use up a daily limit.
// It fails on: a step that doesn't appear, a screen wider than the phone, a script error on the page, or any request to
// the Supabase server that this file does not answer itself.
// Run:  python3 -m http.server 8080 &   then   node tools/e2e/flow.mjs http://localhost:8080
// Needs the playwright package and its Chromium (CI installs both; see .github/workflows/tests.yml).
import { chromium, devices } from "playwright";
import { spawnSync } from "node:child_process";

const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
const errors = [], serverCalls = [], notes = [];
const step = (n) => console.log("ok   " + n);
const fail = async (page, m) => {
  console.error("FAIL " + m);
  // what the page said at that moment, and any script errors so far, so a red run can be read from the log alone
  try { console.error("page text: " + (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 900)); } catch {}
  if (errors.length) console.error("script errors so far:\n" + errors.join("\n"));
  try { await page.screenshot({ path: "e2e-failure.png", fullPage: true }); console.error("screenshot: e2e-failure.png"); } catch {}
  throw new Error(m);
};
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, OPTIONS" };
const json = (r, body, status = 200) => r.fulfill({ status, contentType: "application/json", headers: CORS, body: JSON.stringify(body) }).then(() => true);
const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

// a phone of the given width: the iPhone 13 profile (touch, mobile, user agent) with its width changed
const phone = (w) => ({ ...devices["iPhone 13"], viewport: { width: w, height: 780 }, screen: { width: w, height: 780 }, locale: "he-IL", timezoneId: "Asia/Jerusalem" });

// fake(url, request, route) answers a Supabase request itself and returns true, or returns false to leave it blocked
async function open(browser, how, opts, fake) {
  const ctx = await browser.newContext(opts);
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.startsWith(BASE)) return r.continue();
    if (/supabase\.co/.test(u)) {
      if (fake && r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
      if (fake && await fake(u, r.request(), r)) return;
      serverCalls.push(`${how}: ${r.request().method()} ${u.split("?")[0]}`);
    }
    return r.abort();
  });
  const page = await ctx.newPage();
  watch(page, how);
  return { ctx, page };
}
function watch(page, how) {
  page.on("pageerror", (e) => errors.push(`${how}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) errors.push(`${how}: console: ${m.text()}`); });
}
const seer = (page, how) => async (what, loc, t = 15000) => {
  // any visible match counts (a page can also hold hidden copies of the same words, as the rep page's desk view does)
  try { await loc.and(page.locator("*:visible")).first().waitFor({ state: "visible", timeout: t }); } catch { await fail(page, `${how}: ${what} did not appear`); }
  step(`${how}: ${what}`);
};
// nothing on the screen is wider than the phone (a sideways scroll on a phone means something is cut off)
async function fits(page, how, where) {
  const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  if (sw > w + 1) await fail(page, `${how}: the ${where} is ${sw}px wide on a ${w}px phone`);
  // no prices anywhere for now (Noam, 22.12: not for customers and not for Caesar's staff). The costs tab is the app's own AI spend, not a price.
  if (where !== "costs tab") {
    const money = await page.evaluate(() => (document.body.innerText.match(/[^\n]{0,40}(?:₪|ש["״]ח|\bNIS\b)[^\n]{0,20}/) || [""])[0]);
    if (money) await fail(page, `${how}: the ${where} shows a price: "${money.trim()}"`);
    // and no price words either (22.12): price/quote in the app's four languages
    const word = await page.evaluate(() => (document.body.innerText.match(/[^\n]{0,40}(?:מחיר|(?:^|[^a-z.])(?:prices?|pricing|quotes?|quotation)(?![a-z])|(?:^|[^а-яё])(?:цен(?:а|ы|у|е|ой)?(?![а-яё])|стоимост)|سعر|أسعار)[^\n]{0,20}/i) || [""])[0]);
    if (word) await fail(page, `${how}: the ${where} talks about a price: "${word.trim()}"`);
  }
}
const chatOf = (page) => page.getByRole("dialog", { name: /^(קיסר סטודיו|Caesar Studio|قيصر ستوديو)$/ });
const SEND_NAME = /^(שליחה|Send|Отправить|إرسال)$/; // the send button follows the chat language
const chipsOf = (page) => chatOf(page).getByRole("group", { name: /^(תשובות מוכנות|Ready answers|Готовые ответы|إجابات جاهزة)$/ }).getByRole("button");
// the chat: tap the first ready answer until it is done (or after stopAfter answers); at the "when" question the date
// chip can answer instead
async function answerChat(page, how, { dateChip = "", stopAfter = 0, idea = false } = {}) {
  const chat = chatOf(page), bar = page.locator("#scr .cartbar");
  const goOn = chat.getByRole("button", { name: "לראות את האירוע" });
  let answers = 0, usedDate = false, tappedIdea = "";
  for (const until = Date.now() + 90000; Date.now() < until;) {
    if (stopAfter && answers >= stopAfter) break;
    if (await goOn.isVisible() || await bar.first().isVisible() || await joinOf(page).isVisible()) break;
    const dateField = chat.locator("#chctl:not(.wait) #cdt");
    if (dateChip && !usedDate && await dateField.isVisible().catch(() => false)) {
      // Noam 28.12: the when question is an open date field marked approximate, then "מתי ביום?" with morning, noon, evening
      if (!/תאריך משוער/.test((await chat.locator("#chctl .dpick").textContent()) || "")) await fail(page, `${how}: the date field is not marked approximate`);
      // with no date chosen yet nothing is sent, and a short line says why
      await chat.getByRole("button", { name: "זה התאריך", exact: true }).click();
      if (!/בחרו תאריך/.test((await chat.locator("#cdmsg").textContent()) || "")) await fail(page, `${how}: the date field did not say a date is missing`);
      await dateField.fill(dateChip);
      if (await dateField.isVisible().catch(() => false)) await chat.getByRole("button", { name: "זה התאריך", exact: true }).click().catch(() => {});
      await seer(page, how)("the time step", chat.getByText("מתי ביום?", { exact: false }));
      await chipsOf(page).filter({ hasText: /^ערב$/ }).first().click();
      usedDate = true; answers += 2; step(`${how}: date ${dateChip}, then evening`);
      await page.waitForTimeout(300); continue;
    }
    // quick replies (13.12): with idea, the last question is answered by tapping an idea chip and sending it
    // night 28.12: the last step is the summary, every line a button to change it; with idea a wish is typed there and sent
    const sum = chat.getByRole("group", { name: "מה שהבנתי" });
    if (idea && !tappedIdea && await sum.isVisible().catch(() => false)) {
      if ((await sum.getByRole("button").count()) < 5) await fail(page, `${how}: the summary has too few lines`);
      const typed = "פינת ישיבה ליד הבר";
      await chat.getByRole("textbox", { name: "בקשה במילים שלכם" }).fill(typed);
      await chat.getByRole("button", { name: SEND_NAME }).click();
      tappedIdea = typed; answers++; await page.waitForTimeout(300); continue;
    }
    const chip = chipsOf(page).first();
    if (await chip.isVisible().catch(() => false)) { await chip.click(); answers++; await page.waitForTimeout(300); }
    else await page.waitForTimeout(250);
  }
  if (dateChip && !usedDate) await fail(page, `${how}: the chat never offered the date field`);
  if (idea && !stopAfter && !tappedIdea) await fail(page, `${how}: no summary to write a wish at`);
  return { goOn, bar, answers, tappedIdea };
}
// release 11 (Noam 28.12): the brown button opens sign-up first. Release 17 (Noam 29.12): every time; a customer already signed up on
// this phone sees "הפרטים שלכם" with mail and phone filled in, and goes on with "להמשיך" (no code for the same mail and phone)
const firstJoinOf = (page) => page.getByRole("heading", { name: "נרשמים ומתחילים" });
const knownJoinOf = (page) => page.getByRole("heading", { name: "הפרטים שלכם" });
async function toGuests(page, see, upload = false) {
  await page.getByRole("button", { name: "להתחיל מתמונה" }).click();
  const photoH = page.getByRole("heading", { name: /צלמו את המקום|בחרו תמונה של המקום/ });
  await photoH.or(firstJoinOf(page)).or(knownJoinOf(page)).first().waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
  if (await knownJoinOf(page).isVisible()) {
    if ((await page.getByRole("textbox", { name: "מייל" }).inputValue()) !== "") await fail(page, "a known customer's details came filled in (Noam 30.12)"); await page.getByRole("textbox", { name: "מייל" }).fill("test@example.com"); await page.getByRole("textbox", { name: "טלפון" }).fill("050-0000000");
    await page.getByRole("button", { name: "להמשיך" }).click();
  } else if (await firstJoinOf(page).isVisible()) {
    await page.getByRole("textbox", { name: "מייל" }).fill("test@example.com");
    await page.getByRole("textbox", { name: "טלפון" }).fill("050-0000000");
    await page.getByRole("button", { name: /^(להמשיך|לשלוח לי קוד)$/ }).click();
  }
  // a phone says "צלמו את המקום", a computer "בחרו תמונה של המקום"
  await see("photo screen", page.getByRole("heading", { name: /צלמו את המקום|בחרו תמונה של המקום/ }));
  // on a phone the gallery link (#fgal) is how a saved photo comes in; a computer has only #fcam
  if (upload) await page.locator((await page.locator("#fgal").count()) ? "#fgal" : "#fcam").setInputFiles("assets/venue.jpg");
  else await page.getByRole("button", { name: /מקום לדוגמה/ }).click();
  await see("conversation page", page.getByRole("heading", { name: "ספרו לנו על האירוע" }), 30000); // UX 27.12 night: no guests screen; the count is asked in the chat
}
// release 11: sign-up comes once, at the start; nothing after the questions asks for mail or phone again (noLateSignUp)
async function signUp(page, see) { // the chat opens by itself on its page; the questions button is the way back into it
  await chatOf(page).waitFor({ state: "visible", timeout: 8000 }).catch(() => {});
  if (!(await chatOf(page).isVisible().catch(() => false))) await page.getByRole("button", { name: /להמשיך לשאלות על האירוע|להמשיך בשיחה/ }).click();
}
const joinOf = (page) => page.getByRole("heading", { name: "רגע לפני ההדמיה" });
async function noLateSignUp(page, how) {
  await page.waitForTimeout(600);
  if (await joinOf(page).isVisible() || await page.getByRole("textbox", { name: "טלפון" }).isVisible()) await fail(page, `${how}: mail and phone were asked again after the questions`);
}
// a returning customer, signed up on this phone before: the AI chat runs with their ticket and no sign-up shows
const returning = (page) => page.addInitScript(() => { try { localStorage.setItem("ks_me", JSON.stringify({ u: "test@example.com", p: "050-0000000", n: "", t: "e2e-ticket" })); } catch {} });

async function customer(browser, how, w, { upload = false, dateChip = false } = {}) {
  const { ctx, page } = await open(browser, how, phone(w));
  const scr = page.locator("#scr"), see = seer(page, how);

  await page.goto(BASE + "/index.html");
  await see("home screen", page.getByRole("button", { name: "להתחיל מתמונה" }));
  await fits(page, how, "home screen");
  await toGuests(page, see, upload);
  await fits(page, how, "conversation page");

  await signUp(page, see);
  await see("chat opens", chatOf(page).getByText("ספרו לי על האירוע שלכם"));
  await fits(page, how, "chat");
  const date = inDays(40);
  // after the last answer the chat either shows "לראות את האירוע" or goes straight on to the event screen by itself
  const { goOn, bar, answers, tappedIdea } = await answerChat(page, how, { dateChip: dateChip ? date : "", idea: upload });
  if (!(await goOn.isVisible()) && !(await bar.first().isVisible()) && !(await joinOf(page).isVisible())) await fail(page, `${how}: the chat did not finish after ${answers} answers`);
  step(`${how}: chat answered (${answers} answers${tappedIdea ? `, wish at the summary: ${tappedIdea}` : ""})`);
  if (await goOn.isVisible()) await goOn.click();
  await noLateSignUp(page, how);

  await see("event screen with the list", scr.locator(".cartbar"), 30000);
  await fits(page, how, "event screen");
  const items = Number(((await scr.locator(".cartbar").getAttribute("aria-label")) || "").match(/\d+/)?.[0] || 0);
  if (items < 3) await fail(page, `${how}: the list has only ${items} items`);
  step(`${how}: list has ${items} items`);
  await scr.locator(".cartbar").click();

  await see("spec screen", page.getByRole("heading", { name: "סיום ההזמנה" }));
  await fits(page, how, "spec screen");
  if (!(await scr.locator(".row").count())) await fail(page, `${how}: the spec has no rows`);
  await page.locator("#addr").fill("הרצל 1, תל אביב");
  if (dateChip) {
    // the date chosen in the chat fills the spec's date by itself
    let got = "";
    for (const until = Date.now() + 5000; Date.now() < until;) { got = await page.locator("#date").inputValue(); if (got === date) break; await page.waitForTimeout(200); }
    if (got !== date) await fail(page, `${how}: the date from the chat (${date}) did not reach the spec (it shows "${got}")`);
    step(`${how}: the chat's date is on the spec`);
  } else await page.locator("#date").fill(date); if (await page.locator("#dok").isVisible().catch(() => false)) await page.locator("#dok").click(); /* Noam 29.12: the date counts after "זה התאריך" */
  // a tap arms the send button and a second tap sends (a swipe or the keyboard sends at once)
  await page.locator("#knob").click();
  await page.waitForTimeout(400);
  await page.locator("#knob").click();
  await see("sent screen (demo)", scr.getByText("דמו: ככה נראה המסך אחרי השליחה"));
  await fits(page, how, "sent screen");
  await ctx.close();
}

// The hosted app with fake server replies: a sign-up gets a ticket at once, the catalog keeps the app's own list, a
// ticket check says the ticket works, and the screen's own reports are taken quietly. Anything else stays blocked.
// a customer who comes back mid-chat reads one short "טוב שחזרתם." before the next question, and no question is asked twice
async function backLine(page, how) {
  const r = await page.evaluate(() => { const t = [...document.querySelectorAll("#chat .cb:not(.me):not(.dots)")].map((b) => b.textContent.replace(/^\S+:\s*/, "").trim());
    return { back: t.filter((x) => x.startsWith("טוב שחזרתם.")), asks: t.filter((x) => x.includes("?")).map((x) => x.replace(/^טוב שחזרתם\.\s*/, "")) }; });
  // UX 28.12 night: one short warm line, in the same bubble as the next question; the answers stay in the chat above, not listed again
  if (r.back.length !== 1 || /·/.test(r.back[0])) await fail(page, `${how}: no single "טוב שחזרתם." line before the next question (${JSON.stringify(r.back)})`);
  const twice = r.asks.filter((x, i) => r.asks.indexOf(x) !== i);
  if (twice.length) await fail(page, `${how}: a question was asked again after coming back (${twice[0]})`);
  step(`${how}: "${r.back[0]}", and no question asked twice`);
}
async function resume(browser) {
  const how = "resume", asked = [];
  const fake = (u, req, r) => {
    if (/\/rest\/v1\/products/.test(u)) return json(r, []);
    if (/\/functions\/v1\/visualize$/.test(u)) return json(r, { error: "not found" }, 404);
    if (/\/functions\/v1\/api$/.test(u) && req.method() === "POST") {
      let a = ""; try { a = JSON.parse(req.postData() || "{}").action; } catch {}
      asked.push(a);
      if (a === "join") return json(r, { ticket: "e2e-ticket" });
      if (a === "event") return json(r, { ok: true });
      if (a === "catalog") return json(r, { ok: true, v: 0, overlay: null }); // release 17: no staff file, so the repo list
    }
    return false;
  };
  const { ctx, page } = await open(browser, how, phone(390), fake);
  const see = seer(page, how);
  // ?chat=script: the fixed questions, so the chat needs no AI server
  const URL0 = BASE + "/index.html?live=1&chat=script";
  await page.goto(URL0);
  await see("home screen (hosted)", page.getByRole("button", { name: "להתחיל מתמונה" }));
  await toGuests(page, see);
  await signUp(page, see);
  await see("chat opens", chatOf(page).getByText("ספרו לי על האירוע שלכם"));
  if (!asked.includes("join")) await fail(page, `${how}: sign-up did not come first, right after the brown button`);

  const { answers } = await answerChat(page, how, { stopAfter: 2 });
  if (answers < 2) await fail(page, `${how}: the chat took only ${answers} answers`);
  await chipsOf(page).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => fail(page, `${how}: no next question after ${answers} answers`));
  const at = (await chipsOf(page).allTextContents()).join("|"), g0 = await page.evaluate(() => S.guests);
  step(`${how}: chat left after ${answers} answers (${g0} guests)`);
  await page.waitForTimeout(600);

  // the phone reloads the tab (app switch, low memory)
  await page.reload();
  // no toast here: the chat itself says "טוב שחזרתם." (backLine below), so the reload toast is skipped (#501)
  await chipsOf(page).first().waitFor({ state: "visible", timeout: 15000 }).catch(() => fail(page, `${how}: the chat did not open again after the reload`));
  const back = (await chipsOf(page).allTextContents()).join("|");
  if (back !== at) await fail(page, `${how}: after the reload the chat asks another question ("${back}" instead of "${at}")`);
  step(`${how}: after a reload the chat is back on the same question`);
  await backLine(page, how);
  await page.waitForTimeout(600);

  // release 11: the customer signed up before the questions, so a new tab on the same phone offers to go on with the event
  // (code 27.12 night kept an event in its own tab only before sign-up; now there is no event before sign-up)
  const other = how + "-other-tab", pageO = await ctx.newPage();
  watch(pageO, other);
  await pageO.goto(URL0);
  await seer(pageO, other)("home in a new tab offers the event", pageO.getByRole("button", { name: /^להמשיך(:| באירוע שלכם)/ }));
  await pageO.close();
  step(`${other}: signed up first, so a new tab offers to go on with the event`);
  // once signed up, the event is kept on the phone (stash() on the next redraw moves it)
  await page.evaluate(() => { TICKET = "e2e-ticket"; render(); });
  await page.waitForTimeout(300);

  // the tab is closed and opened again later: the event is kept on this phone; on the sample place it goes on at once
  const later = how + "-later", page2 = await ctx.newPage();
  watch(page2, later);
  await page.close();
  const see2 = seer(page2, later);
  await page2.goto(URL0);
  await see2("home offers to go on with the event", page2.getByRole("button", { name: /^להמשיך(:| באירוע שלכם)/ }));
  if (!(await page2.getByText(new RegExp(g0 + " אורחים")).count())) await fail(page2, `${later}: the home screen does not say the kept event is for ${g0} guests`);
  await page2.getByRole("button", { name: /^להמשיך(:| באירוע שלכם)/ }).click();
  // Noam 29.12: going on with a saved event asks mail and phone first, filled in; the same two go on without a code
  await see2("details before the kept event", knownJoinOf(page2));
  if ((await page2.getByRole("textbox", { name: "מייל" }).inputValue()) !== "") await fail(page2, `${later}: the details came filled in (Noam 30.12: customers fill in their own)`); await page2.getByRole("textbox", { name: "מייל" }).fill("test@example.com"); await page2.getByRole("textbox", { name: "טלפון" }).fill("050-0000000");
  await page2.getByRole("button", { name: "להמשיך", exact: true }).click();
  // the event was on the sample place, and that is kept with it: no photo step, straight back to the event (UX 28.12, #1037)
  await see2("conversation page", page2.getByRole("heading", { name: "ספרו לנו על האירוע" }), 30000);
  if (await page2.getByRole("heading", { name: /צלמו את המקום|בחרו תמונה של המקום/ }).count()) await fail(page2, `${later}: the sample place asked for a photo again`);
  if ((await page2.evaluate(() => S.guests)) !== g0) await fail(page2, `${later}: the guest count was not kept`);
  // the kept chat opens by itself on the same question
  await chipsOf(page2).first().waitFor({ state: "visible", timeout: 15000 }).catch(() => fail(page2, `${later}: the chat did not open`));
  const again = (await chipsOf(page2).allTextContents()).join("|");
  if (again !== at) await fail(page2, `${later}: the chat asks another question ("${again}" instead of "${at}")`);
  step(`${later}: the chat goes on from the same question`);
  await backLine(page2, later);
  await ctx.close();
}

// The rep page with sample specs (the same sample data as tools/preview/admin-states.html and a11y-audit.html).
async function admin(browser) {
  const how = "admin", today = inDays(0), day = (n) => inDays(-n);
  const ORDERS = [
    { id: "o1", no: "K-1A2B3C", name: "דנה לוי", created_at: new Date(Date.now() - 2 * 36e5).toISOString(), status: "new", picture: "assets/venue.jpg",
      kind: "חתונה", holiday: "", event_date: inDays(9), guests: 120, style: "כפרי, עץ טבעי", address: "מושב בית יצחק, חצר פרטית", area: "sharon",
      details: "האירוע בחצר עם דשא.", note: "אפשר מפות בצבע חול?", email: "dana@example.com", phone: "050-1234567",
      track: { handler: "", follow_up: "", callback_on: today, rep_note: "" },
      lines: [
        { name: "שולחן עגול 180", q: 12, origin: "auto", reason: "שולחן לכל 10 סועדים: 120 אורחים הם 12 שולחנות" },
        { name: "כיסא נייטיב עץ", q: 120, origin: "picked", reason: "כיסא לכל אורח: 120 אורחים" },
        { name: "מפה עגולה", color: "sand", q: 12, origin: "auto", reason: "מפה לכל שולחן" },
        { name: "צוות הקמה", q: 1, origin: "auto", reason: "צוות שמסדר את הציוד במקום, לפי גודל האירוע" }] },
    { id: "o2", no: "K-4D5E6F", name: "", created_at: new Date(Date.now() - 30 * 36e5).toISOString(), status: "confirmed", picture: "",
      kind: "יום הולדת", holiday: "", event_date: inDays(30), guests: 40, style: "", address: "תל אביב, גג בניין", area: "center",
      details: "", note: "", email: "someone@example.com", phone: "+44 7700 900123", track: { handler: "יוסי", follow_up: "in_talk", callback_on: inDays(-1), rep_note: "" },
      lines: [{ name: "שולחן בר גבוה", q: 4, origin: "auto", reason: "אירוע קליל: שולחן בר לכל 10 אורחים" }] },
    { id: "o3", no: "K-7A8B9C", name: "רון כהן", created_at: new Date(Date.now() - 50 * 36e5).toISOString(), status: "new", picture: "",
      kind: "בר מצווה", holiday: "", event_date: inDays(3), guests: 60, style: "", address: "רעננה, אולם", area: "sharon",
      details: "", note: "", email: "ron@example.com", phone: "052-7654321", track: { handler: "", follow_up: "", callback_on: "", rep_note: "" },
      lines: [{ name: "שולחן עגול 180", q: 6, origin: "auto", reason: "שולחן לכל 10 סועדים" }] }];
  const ANSWERS = {
    stats: { stats: { days: 30, sessions: 120, joins: 40, orders: 12, realistic: 9, funnel: { home: 120, photo: 90, guests: 70, join: 40, result: 35, checkout: 14, done: 12 }, top: [{ id: "p1", n: 6 }], by_day: [0, 1, 2, 3, 4, 5, 6].map((n) => ({ d: day(n), n: n % 3 })) } },
    products: { products: [
      { id: "p1", name: "כיסא ביירון מושב שמנת", kind: "chair", description: "עץ כהה, גב קלוע", width_m: 0.5, depth_m: 0.55, height_m: 0.9, image_url: "assets/venue.jpg", active: true },
      { id: "p2", name: "שולחן עץ אלון ענק", kind: "table", description: "עד 10 סועדים", width_m: 2.4, depth_m: 1, height_m: 0.76, image_url: "assets/venue.jpg", active: true }] },
    orders: { orders: ORDERS, tracking: true, today },
    orders_new: { orders: [], today },
    admin_deliveries: { setup: { mail: true, rep: true, crm: false }, deliveries: { o1: { rep_mail: { ok: true }, customer_mail: { ok: true } } } },
    order_status: { ok: true },
    order_track: { track: { handler: "", follow_up: "", callback_on: today, rep_note: "" } },
    costs: { costs: { days: 30, image_ils: 0.41, chat_ils: 0.03, total_ils: 9.7, images: 20, chats: 50, customers: 40, specs: 12, by_day: [0, 1, 2, 3, 4, 5, 6].map((n) => ({ d: day(n), ils: (n % 4) * 0.8, images: n % 4, chats: n })), by_customer: [{ who: "דנה לוי", images: 3, chats: 6, ils: 1.41 }] } } };
  const asked = [];
  const fake = (u, req, r) => {
    // the rep page asks the admin function, and the app's api function for the delivery state (admin_deliveries)
    if (!/\/functions\/v1\/(admin|api)$/.test(u) || req.method() !== "POST") return false;
    let b = {}; try { b = JSON.parse(req.postData() || "{}"); } catch {}
    if (req.headers()["x-admin-code"] !== "e2e-sample") return json(r, { error: "code" }, 401);
    asked.push(b);
    return json(r, ANSWERS[b.action] || { ok: true });
  };
  const { ctx, page } = await open(browser, how, phone(390), fake);
  const see = seer(page, how);
  const did = async (what, test) => {
    for (const until = Date.now() + 5000; Date.now() < until;) { if (asked.some(test)) return step(`${how}: ${what}`); await page.waitForTimeout(150); }
    await fail(page, `${how}: ${what} was not asked of the server`);
  };

  // the rep's email links to the spec by its number: after the code it opens by itself
  await page.goto(BASE + "/admin.html#K-1A2B3C");
  const code = page.getByLabel("קוד ניהול");
  await see("sign-in", code);
  await code.fill("wrong");
  await page.getByRole("button", { name: "כניסה" }).click();
  await see("a wrong code says so", page.locator("#gmsg").getByText("הקוד שגוי."));
  await code.fill("e2e-sample");
  await page.getByRole("button", { name: "כניסה" }).click();
  await see("specs tab with the spec from the link", page.locator("#orders").getByText("דנה לוי"));
  await fits(page, how, "specs tab");
  await see("the spec's lines", page.locator("#orders").getByText("שולחן עגול 180"));

  // find a spec (ux-rep-efficiency.md item 1): the last digits of the phone find only that customer; nothing found says what to try
  const hidden = async (what, sel) => { if (await page.locator(sel).isVisible()) await fail(page, `${how}: ${what} still shows`); step(`${how}: ${what} is hidden`); };
  const search = page.getByRole("searchbox", { name: "חיפוש לפי שם, טלפון או מספר בקשה" }).and(page.locator(":visible")).first();
  await search.fill("4567");
  await see("search by the phone's last digits", page.locator("#o-K-1A2B3C"));
  await hidden("a spec the search doesn't match", "#o-K-7A8B9C");
  await search.fill("0599");
  await see("no search match says what to try", page.getByText("לא מצאנו מפרט כזה"));
  await search.fill("");
  await see("an empty search shows them all again", page.locator("#o-K-7A8B9C"));
  // urgent (item 2): an event in 3 days that waits for a quote, with nobody talked to yet, is tagged and has its own filter
  await see("the urgent tag", page.locator("#o-K-7A8B9C").getByText("האירוע בעוד 3 ימים ועוד לא דיברו"));
  await page.locator("#ofl").selectOption("urgent");
  await see("the urgent filter keeps the urgent spec", page.locator("#o-K-7A8B9C"));
  await hidden("a spec that isn't urgent", "#o-K-1A2B3C");
  await page.locator("#ofl").selectOption("");

  // a status change stays on the card (design 27.12); "למפרט הבא" in the message moves on to the next spec in the list (item 3), and
  // "למפרט הקודם" comes back to the one just handled; the count line above the list drops at once (item 5)
  const countCl = page.locator("#orders .ocount .cl");
  await see("the count line before", countCl.getByText("2 מפרטים מחכים לטיפול."));
  await page.getByRole("combobox", { name: "מצב מפרט K-1A2B3C" }).selectOption("confirmed");
  await did("status change", (b) => b.action === "order_status" && b.id === "o1" && b.status === "confirmed");
  await see("status saved line", page.locator("#msg").getByText("המצב עודכן."));
  await see("the card stays open after a status change", page.locator("#o-K-1A2B3C.open"));
  await page.locator("#msg").getByRole("button", { name: "למפרט הבא" }).click();
  await see("the next spec opens", page.locator("#o-K-4D5E6F.open"));
  await see("the count line drops without a reload", countCl.getByText("מפרט אחד מחכה לטיפול."));
  await page.locator("#msg").getByRole("button", { name: "למפרט הקודם" }).click();
  await see("back to the spec just handled", page.locator("#o-K-1A2B3C.open").getByText("שולחן עגול 180"));

  // the follow-up form (who handles it, when to call back) is sent as the rep's save button sends it
  await page.getByRole("form", { name: "מעקב הנציגים על K-1A2B3C" }).evaluate((f) => f.requestSubmit());
  await did("follow-up saved", (b) => b.action === "order_track" && b.id === "o1");
  await see("follow-up saved sign", page.getByRole("form", { name: "מעקב הנציגים על K-1A2B3C" }).getByRole("status").getByText("נשמר"));
  // writing down the call is one step (UX rep-friction cut 4): picking how the call went saves by itself, with "נשמר" beside the fields
  await page.getByRole("form", { name: "מעקב הנציגים על K-1A2B3C" }).getByRole("combobox", { name: "מה קרה בשיחה" }).selectOption("in_talk");
  await did("follow-up saved on change", (b) => b.action === "order_track" && b.id === "o1" && b.fields && b.fields.follow_up === "in_talk");
  await see("saved sign beside the fields", page.getByRole("form", { name: "מעקב הנציגים על K-1A2B3C" }).getByRole("status").getByText("נשמר"));

  // the costs tab is hidden for now (22.12: no shekel amounts in front of Caesar's staff), so it isn't walked
  if (await page.locator(".tabs").getByRole("button", { name: "עלויות" }).isVisible()) await fail(page, `${how}: the costs tab shows (it should be hidden)`);
  // tabs 29.12 (design, the coordinator's decision): פניות, פריטים, and for the manager only נתונים and עלויות
  for (const [tab, what, sel, text] of [["פריטים", "catalog tab", "#catalog", "פריט חדש"], ["נתונים", "overview tab", "#stats", /\d/]]) {
    const btn = page.locator(".tabs").getByRole("button", { name: tab });
    if (tab === "נתונים" && !(await btn.isVisible())) continue; // the staff code has no overview
    await btn.click();
    await see(what, page.locator(sel).getByText(text));
    await fits(page, how, what);
  }
  await did("catalog read", (b) => b.action === "catalog_list");
  await did("delivery state read", (b) => b.action === "admin_deliveries");
  await ctx.close();
}


// 4. The chat on a phone (13.12): the keyboard never hides the field, the send button or the last answer; the chat stays
// at its end on new lines but not while the customer reads back; Hebrew, English and phone numbers read the right way round;
// a long word stays inside the screen; the log is polite and only new lines are added. Android resizes the page with the
// keyboard (the viewport's interactive-widget), so a shorter window stands in for it; iOS keeps the page and shrinks the
// visible part, so a stand-in visualViewport is shrunk instead. Both run at 360, 390 and 414 px.
async function phoneChat(browser, w, ios) {
  const how = `chat-${ios ? "ios" : "android"}-${w}`;
  const opts = phone(w);
  const { ctx, page } = await open(browser, how, opts);
  if (ios) await page.addInitScript(() => {
    const fns = { resize: [], scroll: [] }, vv = { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1,
      addEventListener: (k, f) => (fns[k] || (fns[k] = [])).push(f), removeEventListener() {} };
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
    window.__kb = (h) => { vv.height = h || innerHeight; (fns.resize || []).forEach((f) => f({ type: "resize" })); };
  });
  const see = seer(page, how), chat = chatOf(page), log = page.locator("#chat");
  await page.goto(BASE + "/index.html");
  await see("home screen", page.getByRole("button", { name: "להתחיל מתמונה" }));
  await toGuests(page, see);
  await signUp(page, see);
  await see("chat opens", chat.getByText("ספרו לי על האירוע שלכם"));
  // the log is polite and gets only additions; the first line is the same element after an answer
  if ((await log.getAttribute("role")) !== "log" || (await log.getAttribute("aria-live")) !== "polite") await fail(page, `${how}: the chat is not a polite log`);
  await page.evaluate(() => { window.__first = document.querySelector("#chat").firstElementChild; });
  await chipsOf(page).first().click();
  // since the guests screen went into the chat (UX 28.12 night, #966): the count comes second, then the date
  await see("second question (the count)", chat.getByText("כמה אורחים בערך?", { exact: false }));
  await chipsOf(page).first().click();
  await see("third question", chat.getByText("מתי האירוע, בערך?", { exact: false }));
  if (!(await page.evaluate(() => document.querySelector("#chat").firstElementChild === window.__first))) await fail(page, `${how}: the chat log was redrawn, so a screen reader would read it all again`);
  step(`${how}: polite log, only new lines added`);
  // an English answer in a Hebrew chat, with a phone number: the customer's words run left to right, the number in one piece
  const box = chat.getByRole("textbox", { name: "תשובה במילים שלכם" });
  await box.click(); await box.fill("In August, call me at +972 50-123-4567?");
  const kbH = 430;
  if (ios) await page.evaluate((h) => window.__kb(h), kbH); else await page.setViewportSize({ width: w, height: kbH });
  await page.waitForTimeout(400);
  const vis = async (what) => {
    const r = await page.evaluate((h) => {
      const top = window.visualViewport ? window.visualViewport.offsetTop : 0, bottom = top + h;
      const box = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { t: b.top, b: b.bottom, l: b.left, r: b.right }; };
      const hit = (el) => { if (!el) return false; const b = el.getBoundingClientRect(), x = (b.left + b.right) / 2, y = (b.top + b.bottom) / 2; const e = document.elementFromPoint(x, y); return !!e && (e === el || el.contains(e)); };
      const c = document.querySelector("#chat"), me = [...document.querySelectorAll("#chat .cb")].pop(), snd = document.querySelector("#chctl .snd"), cti = document.querySelector("#cti");
      return { top, bottom, cti: box(cti), snd: box(snd), me: box(me), ctiHit: hit(cti), sndHit: hit(snd), end: c ? c.scrollHeight - c.scrollTop - c.clientHeight : 99, focus: document.activeElement && document.activeElement.id };
    }, kbH);
    const inView = (b) => b && b.t >= r.top - 1 && b.b <= r.bottom + 1;
    if (!inView(r.cti) || !r.ctiHit) await fail(page, `${how}: ${what}: the field is hidden (${JSON.stringify(r)})`);
    if (!inView(r.snd) || !r.sndHit) await fail(page, `${how}: ${what}: the send button is hidden (${JSON.stringify(r)})`);
    if (r.me && !(r.me.b <= r.bottom + 1 && r.me.b > r.top + 8)) await fail(page, `${how}: ${what}: the last line of the chat is hidden (${JSON.stringify(r)})`);
    if (r.end > 4) await fail(page, `${how}: ${what}: the chat is not at its end (${r.end}px left)`);
    return r;
  };
  await vis("keyboard open");
  step(`${how}: keyboard open: field, send button and last line in view`);
  await chat.getByRole("button", { name: SEND_NAME }).click();
  await page.waitForTimeout(300);
  const dir = await page.evaluate(() => { const b = [...document.querySelectorAll("#chat .cb.me > bdi")].pop(); const ph = b && b.querySelector('bdi[dir="ltr"]');
    return { ltr: !!b && b.matches(":dir(ltr)"), phone: ph ? ph.textContent : "", left: b ? getComputedStyle(b).textAlign : "" }; });
  if (!dir.ltr) await fail(page, `${how}: an English answer in a Hebrew chat is drawn right to left`);
  if (dir.phone !== "+972 50-123-4567") await fail(page, `${how}: the phone number is not kept left to right in one piece (${dir.phone})`);
  step(`${how}: English answer left to right, phone number in one piece`);
  // while the studio "types" the next line, the field stays (empty and focused), so a phone keeps its keyboard and the chat does not jump
  const typing = await page.evaluate(() => ({ focus: document.activeElement && document.activeElement.id, value: (document.querySelector("#cti") || {}).value, chips: document.querySelectorAll("#chctl .chipb:not(.snd)").length }));
  if (typing.focus !== "cti" || typing.value !== "") await fail(page, `${how}: while the studio types, the field lost the keyboard or kept the sent words (${JSON.stringify(typing)})`);
  await page.locator("#chctl.wait").waitFor({ state: "detached", timeout: chatWait + 3000 });
  await page.waitForTimeout(200);
  const after = await vis("after sending with the keyboard open");
  if (after.focus !== "cti") await fail(page, `${how}: the next question took the keyboard away (focus ${after.focus})`);
  step(`${how}: the keyboard stays open from one answer to the next`);
  // a long word or link wraps inside the screen
  const box2 = chat.getByRole("textbox");
  await box2.first().fill("https://example.com/" + "a".repeat(180));
  await chat.getByRole("button", { name: SEND_NAME }).click();
  await page.waitForTimeout(400);
  const wide = await page.evaluate(() => { const c = document.querySelector("#chat"); return [...c.querySelectorAll(".cb")].some((b) => b.getBoundingClientRect().right > c.getBoundingClientRect().right + 1 || b.getBoundingClientRect().left < c.getBoundingClientRect().left - 1); });
  if (wide) await fail(page, `${how}: a long word ran out of its bubble`);
  await fits(page, how, "chat with a long word");
  step(`${how}: a long word wraps inside the screen`);
  // reading back: new lines do not pull the chat down; the customer's own answer brings it back to the end
  await page.evaluate(() => { const c = document.querySelector("#chat"); c.scrollTop = 0; c.dispatchEvent(new Event("scroll")); });
  await page.evaluate(() => { const c = document.querySelector("#chat"); c.insertAdjacentHTML("beforeend", '<p class="cb">x</p>'.repeat(3)); if (typeof drawChat === "function") drawChat(); });
  await page.waitForTimeout(200);
  if (await page.evaluate(() => document.querySelector("#chat").scrollTop) > 10) await fail(page, `${how}: the chat jumped to the end while the customer was reading back`);
  const chip = chipsOf(page).first();
  if (await chip.isVisible().catch(() => false)) { await chip.click(); await page.waitForTimeout(chatWait); if (await page.evaluate(() => { const c = document.querySelector("#chat"); return c.scrollHeight - c.scrollTop - c.clientHeight; }) > 4) await fail(page, `${how}: the customer's answer did not bring the chat back to its end`); }
  step(`${how}: reading back stays put; an answer brings the end back`);
  // keyboard closed again: everything back to the full screen
  if (ios) await page.evaluate(() => window.__kb(0)); else await page.setViewportSize({ width: w, height: 780 });
  await page.waitForTimeout(300);
  if (ios && await page.evaluate(() => document.getElementById("sheet").classList.contains("kb"))) await fail(page, `${how}: the sheet stayed small after the keyboard closed`);
  await fits(page, how, "chat after the keyboard");
  await ctx.close();
}

// 5. The AI-led chat on an Android phone (viz on #486): typed answers keep the keyboard through the studio's typing and the
// server's wait, Enter during a wait keeps the words with one short line, and the AI's own question takes a typed answer.
async function aiChat(browser) {
  const how = "chat-ai-android-390", turns = [];
  const fake = async (u, req, r) => {
    if (/\/rest\/v1\/products/.test(u)) return json(r, []);
    if (/\/functions\/v1\/visualize$/.test(u)) return json(r, { error: "not found" }, 404);
    if (/\/functions\/v1\/api$/.test(u) && req.method() === "POST") {
      let a = ""; try { a = JSON.parse(req.postData() || "{}").action; } catch {}
      if (a === "join") return json(r, { ticket: "e2e-ticket" });
      return json(r, { ok: true });
    }
    if (/\/functions\/v1\/advise$/.test(u) && req.method() === "POST") {
      let b = {}; try { b = JSON.parse(req.postData() || "{}"); } catch {}
      if (b.size) return json(r, { seated: 0 });
      turns.push(b);
      await new Promise((ok) => setTimeout(ok, 1500)); // a server that takes a moment
      if (turns.length === 1) return json(r, { ok: true, ask: "יש רחבת ריקודים?", options: ["כן", "לא"] });
      return json(r, { done: true, chair: "ch-byron", table: "tb-oak", extras: [], cloth: false, layout: "", style: "כפרי", wish: "", profile: {}, reason: "r" });
    }
    return false;
  };
  const { ctx, page } = await open(browser, how, phone(390), fake);
  const see = seer(page, how), chat = chatOf(page);
  await returning(page);
  await page.goto(BASE + "/index.html?live=1&chat=ai"); // the model-led chat (behind ?chat=ai since 28.12): its fixed questions, then the server's
  await see("home screen (hosted)", page.getByRole("button", { name: "להתחיל מתמונה" }));
  await toGuests(page, see);
  await signUp(page, see);
  await see("chat opens", chat.getByText("ספרו לי על האירוע שלכם"));
  await chipsOf(page).first().click();
  await page.setViewportSize({ width: 390, height: 430 }); // the keyboard
  const box = page.locator("#cti"), focusOk = async (what, value) => {
    const r = await page.evaluate(() => ({ focus: document.activeElement && document.activeElement.id, value: (document.querySelector("#cti") || {}).value }));
    if (r.focus !== "cti" || (value !== undefined && r.value !== value)) await fail(page, `${how}: ${what}: the field lost the keyboard or its words (${JSON.stringify(r)})`);
  };
  const ready = () => page.locator("#chctl.wait").waitFor({ state: "detached", timeout: 15000 });
  await ready();
  // the fixed opening questions, all typed and sent with Enter
  for (const t of ["באוגוסט בערב", "בחוץ, בחצר", "בופה"]) { // no style question since 21.12
    await box.click(); await box.fill(t); await box.press("Enter");
    await page.waitForTimeout(200);
    await focusOk(`after sending "${t}"`, "");
    if (t === "בופה") break; // the last fixed answer goes to the (slow) server
    await ready(); await focusOk(`the next question after "${t}"`);
  }
  // Enter while the server thinks: the words stay, and one short line asks for a moment
  await box.fill("יש רחבה"); await box.press("Enter");
  await see("the wait line", page.locator("#toast").getByText("רגע, עוד שנייה ואפשר לענות."));
  await focusOk("Enter during the wait", "יש רחבה");
  await see("the AI's question", chat.getByText("יש רחבת ריקודים?"), 15000);
  await ready(); await focusOk("the AI's question is up", "יש רחבה");
  if (turns.length !== 1) await fail(page, `${how}: words sent during the wait reached the server (${turns.length} turns)`);
  step(`${how}: the keyboard stays through the fixed questions and the server's wait; Enter during a wait keeps the words`);
  await box.press("Enter");
  await page.waitForTimeout(300); await focusOk("after answering the AI's question", "");
  for (let i = 0; i < 40 && turns.length < 2; i++) await page.waitForTimeout(250);
  const last = turns[1] && (turns[1].turns || []).map((t) => t.a).pop();
  if (last !== "יש רחבה") await fail(page, `${how}: the typed answer to the AI's question did not reach it (${last})`);
  step(`${how}: the AI's question takes a typed answer`);
  await ctx.close();
}

// 5. Live send (20.12): the hosted app (?live=1) all the way to "sent", where the order the page really builds is handed to
// the REAL api function (tools/e2e/real-server.mts, offline: in-memory database, mail answered there), and the rep desk
// is asked for it. A change on either side that breaks a real customer's spec (a field the server refuses, a body too big,
// a spec that never reaches the rep or the desk) fails here, while the demo runs above and the server tests alone pass.
async function liveSend(browser) {
  const how = "live-send";
  let bridge = null;
  const fake = (u, req, r) => {
    if (/\/rest\/v1\/products/.test(u)) return json(r, []);
    if (/\/functions\/v1\/(visualize|pano)$/.test(u)) return json(r, { error: "not found" }, 404);
    if (/\/functions\/v1\/advise$/.test(u)) return json(r, { error: "not found" }, 404); // the chat's last pick falls back to the page's own rules
    if (/\/functions\/v1\/api$/.test(u) && req.method() === "POST") {
      let b = {}; try { b = JSON.parse(req.postData() || "{}"); } catch {}
      if (b.action === "join") return json(r, { ticket: "e2e-ticket" });
      if (b.action === "event") return json(r, { ok: true });
      if (b.action === "catalog") return json(r, { ok: true, v: 0, overlay: null }); // release 17: no staff file, so the repo list
      if (b.action === "order") {
        const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "tools/e2e/real-server.mts"], { input: JSON.stringify({ order: b, email: "test@example.com", phone: "0500000000" }), encoding: "utf8", timeout: 60000 });
        try { bridge = JSON.parse((run.stdout || "").trim().split("\n").pop()); } catch { bridge = { status: 500, body: { error: "server" }, problems: ["the real api could not run: " + (run.stderr || run.stdout || "").slice(0, 400)] }; }
        return json(r, bridge.body, bridge.status);
      }
    }
    return false;
  };
  const { ctx, page } = await open(browser, how, phone(390), fake);
  const scr = page.locator("#scr"), see = seer(page, how);
  await page.goto(BASE + "/index.html?live=1&chat=script");
  await see("home screen (hosted)", page.getByRole("button", { name: "להתחיל מתמונה" }));
  await toGuests(page, see);
  await signUp(page, see);
  await see("chat opens", chatOf(page).getByText("ספרו לי על האירוע שלכם"));
  const { goOn, bar, answers } = await answerChat(page, how);
  if (!(await goOn.isVisible()) && !(await bar.first().isVisible()) && !(await joinOf(page).isVisible())) await fail(page, `${how}: the chat did not finish after ${answers} answers`);
  if (await goOn.isVisible()) await goOn.click();
  await noLateSignUp(page, how);
  await see("event screen with the list", scr.locator(".cartbar"), 30000);
  await scr.locator(".cartbar").click();
  await see("spec screen", page.getByRole("heading", { name: "סיום ההזמנה" }));
  await page.locator("#addr").fill("הרצל 1, תל אביב");
  await page.locator("#date").fill(inDays(40)); if (await page.locator("#dok").isVisible().catch(() => false)) await page.locator("#dok").click(); /* Noam 29.12: the date counts after "זה התאריך" */
  await page.locator("#knob").click();
  await page.waitForTimeout(400);
  await page.locator("#knob").click();
  for (const until = Date.now() + 70000; !bridge && Date.now() < until;) await page.waitForTimeout(300);
  if (!bridge) await fail(page, `${how}: the page never sent the order`);
  if (bridge.problems.length) await fail(page, `${how}: the real server: ${bridge.problems.join("; ")}`);
  step(`${how}: the real api took the page's order (${bridge.body.no}), the rep got it and the desk lists it`);
  await see("sent screen (real number)", scr.getByText(String(bridge.body.no)), 20000);
  await see("sent screen says the rep has it", scr.getByText("המפרט הגיע לנציג של קיסר אירועים."));
  await ctx.close();
}

// the preview with made-up customers (admin.html?demo, admin/demo.js) in a browser with nothing stored, on a phone and a
// computer: each tab shows its first row (coordinator 29.12: at 54333ef1 it stayed on "טוענים…" for good, from a script that
// failed to load). Nothing reaches a server: demo.js answers every call itself.
async function demoWalk(browser, how, opts) {
  const { ctx, page } = await open(browser, how, opts);
  const see = seer(page, how);
  await page.goto(BASE + "/admin.html?demo");
  await see("the leads tab's first row", page.locator("#leads tr[data-s]"), 20000);
  await page.locator(`.tabs [onclick^="show('catalog'"]`).click();
  await see("the items tab's first row", page.locator("#catalog .irow"), 20000);
  const costs = page.locator(`.tabs [onclick^="show('costs'"]`);
  if (await costs.isVisible()) { await costs.click(); await see("the costs tab", page.locator("#costs .kpi").first(), 20000); }
  if (await page.locator(".ld").and(page.locator("*:visible")).count()) await fail(page, `${how}: a tab still shows its loading cards`);
  if (errors.some((e) => e.startsWith(how))) await fail(page, `${how}: script errors`);
  await ctx.close();
}

const chatWait = 2500; // the studio "types" before a new question
const browser = await chromium.launch();
try {
  await customer(browser, "sample-390", 390, { dateChip: true });
  await customer(browser, "upload-390", 390, { upload: true });
  await customer(browser, "sample-360", 360);
  await customer(browser, "sample-414", 414);
  for (const w of [360, 390, 414]) for (const ios of [false, true]) await phoneChat(browser, w, ios);
  await aiChat(browser);
  await resume(browser);
  await liveSend(browser);
  await admin(browser);
  await demoWalk(browser, "admin demo 390", phone(390));
  await demoWalk(browser, "admin demo 1280", { viewport: { width: 1280, height: 800 }, locale: "he-IL", timezoneId: "Asia/Jerusalem" });
} finally { await browser.close(); }
for (const n of notes) console.log("note " + n);
if (serverCalls.length) { console.error("FAIL a request went to the server that this test does not answer itself:\n" + serverCalls.join("\n")); process.exit(1); }
if (errors.length) { console.error("FAIL script errors on the page:\n" + errors.join("\n")); process.exit(1); }
console.log("e2e: the customer flow works on 360, 390 and 414 px phones (sample place, uploaded photo, date chip), the chat keeps its field, send button and last answer above the keyboard (Android and iOS) with clean RTL/LTR and long words, a chat left midway comes back after a reload and after the tab is closed, and the rep page's main actions work; nothing reached the server");
