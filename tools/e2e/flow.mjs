// End-to-end check of the customer flow in a real (headless) browser, run in CI on every pull request.
// It walks the demo the way a customer would on a phone: home → photo → guests → sign-up → chat → list → spec → sent.
// The demo sends and saves nothing, and this script also blocks every request that leaves the local server, so no
// run can reach the server functions, Google or a mail service, cost money or use up a daily limit.
// It fails on: a step that doesn't appear, a script error on the page, or any attempt to call the Supabase server.
// Run:  python3 -m http.server 8080 &   then   node tools/e2e/flow.mjs http://localhost:8080
// Needs the playwright package and its Chromium (CI installs both; see .github/workflows/tests.yml).
import { chromium, devices } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
const errors = [], serverCalls = [];
const step = (n) => console.log("ok   " + n);
const fail = async (page, m) => {
  console.error("FAIL " + m);
  try { await page.screenshot({ path: "e2e-failure.png", fullPage: true }); console.error("screenshot: e2e-failure.png"); } catch {}
  throw new Error(m);
};

async function run(browser, how) {
  const ctx = await browser.newContext({ ...devices["iPhone 13"], locale: "he-IL", timezoneId: "Asia/Jerusalem" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${how}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) errors.push(`${how}: console: ${m.text()}`); });
  await ctx.route("**/*", (r) => {
    const u = r.request().url();
    if (u.startsWith(BASE)) return r.continue();
    if (/supabase\.co/.test(u)) serverCalls.push(`${how}: ${r.request().method()} ${u.split("?")[0]}`);
    return r.abort();
  });
  const scr = page.locator("#scr");
  const see = async (what, loc, t = 15000) => { try { await loc.first().waitFor({ state: "visible", timeout: t }); } catch { await fail(page, `${how}: ${what} did not appear`); } step(`${how}: ${what}`); };

  await page.goto(BASE + "/index.html");
  await see("home screen", page.getByRole("button", { name: "בואו נתחיל" }));
  await page.getByRole("button", { name: "בואו נתחיל" }).click();
  // a phone says "צלמו את המקום", a computer "בחרו תמונה של המקום"
  await see("photo screen", page.getByRole("heading", { name: /צלמו את המקום|בחרו תמונה של המקום/ }));

  // on a phone the gallery link (#fgal) is how a saved photo comes in; a computer has only #fcam
  if (how === "upload") await page.locator((await page.locator("#fgal").count()) ? "#fgal" : "#fcam").setInputFiles("assets/venue.jpg");
  else await page.getByRole("button", { name: /מקום לדוגמה/ }).click();
  await see("guests screen", page.getByRole("heading", { name: "כמה אורחים?" }), 30000);
  await page.getByRole("button", { name: "אורח אחד יותר" }).click();
  if ((await page.getByRole("slider", { name: "מספר אורחים" }).inputValue()) !== "31") await fail(page, `${how}: the + button did not add a guest`);
  step(`${how}: + adds a guest`);

  await page.getByRole("button", { name: "להמשיך לשאלות על האירוע" }).click();
  await see("sign-up screen", page.getByRole("heading", { name: "רגע לפני שממשיכים" }));
  await page.getByRole("textbox", { name: "מייל" }).fill("test@example.com");
  await page.getByRole("textbox", { name: "טלפון" }).fill("050-0000000");
  await page.getByRole("button", { name: "להמשיך", exact: true }).click();

  const chat = page.getByRole("dialog", { name: "קיסר סטודיו" });
  await see("chat opens", chat.getByText("איזה אירוע אתם מתכננים?"));
  const goOn = chat.getByRole("button", { name: "לראות את האירוע" });
  let answers = 0;
  let tappedIdea = "";
  // after the last answer the chat either shows "לראות את האירוע" or goes straight on to the event screen by itself
  const bar = scr.locator(".cartbar");
  for (const until = Date.now() + 90000; Date.now() < until;) {
    if (await goOn.isVisible() || await bar.first().isVisible()) break;
    // quick replies (13.12): on the uploaded-photo run, the last question is answered by tapping an idea chip and sending it
    const idea = chat.getByRole("group", { name: "רעיונות לבקשה" }).getByRole("button").first();
    if (how === "upload" && !tappedIdea && await idea.isVisible().catch(() => false)) {
      await idea.click();
      if ((await idea.getAttribute("aria-pressed")) !== "true") await fail(page, `${how}: the idea chip did not turn on`);
      const typed = await chat.getByRole("textbox", { name: "בקשה במילים שלכם" }).inputValue();
      if (!typed.trim()) await fail(page, `${how}: tapping an idea chip left the box empty`);
      await chat.getByRole("button", { name: "שליחה", exact: true }).click();
      tappedIdea = typed; answers++; await page.waitForTimeout(300); continue;
    }
    const chip = chat.getByRole("group", { name: "תשובות מוכנות" }).getByRole("button").first();
    if (await chip.isVisible().catch(() => false)) { await chip.click(); answers++; await page.waitForTimeout(300); }
    else await page.waitForTimeout(250);
  }
  if (!(await goOn.isVisible()) && !(await bar.first().isVisible())) await fail(page, `${how}: the chat did not finish after ${answers} answers`);
  if (how === "upload" && !tappedIdea) await fail(page, `${how}: no idea chips at the last question`);
  step(`${how}: chat answered (${answers} answers${tappedIdea ? `, idea chip: ${tappedIdea}` : ""})`);
  if (await goOn.isVisible()) await goOn.click();

  await see("event screen with the list", scr.locator(".cartbar"), 30000);
  const items = Number(((await scr.locator(".cartbar").getAttribute("aria-label")) || "").match(/\d+/)?.[0] || 0);
  if (items < 3) await fail(page, `${how}: the list has only ${items} items`);
  step(`${how}: list has ${items} items`);
  await scr.locator(".cartbar").click();

  await see("spec screen", page.getByRole("heading", { name: "המפרט שלכם" }));
  if (!(await scr.locator(".row").count())) await fail(page, `${how}: the spec has no rows`);
  await page.locator("#addr").fill("הרצל 1, תל אביב");
  const d = new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10);
  await page.locator("#date").fill(d);
  // a tap arms the send button and a second tap sends (a swipe or the keyboard sends at once)
  await page.locator("#knob").click();
  await page.waitForTimeout(400);
  await page.locator("#knob").click();
  await see("sent screen (demo)", scr.getByText("דמו: ככה נראה המסך אחרי השליחה"));
  await ctx.close();
}

const browser = await chromium.launch();
try {
  await run(browser, "sample");
  await run(browser, "upload");
} finally { await browser.close(); }
if (serverCalls.length) { console.error("FAIL the demo tried to reach the server:\n" + serverCalls.join("\n")); process.exit(1); }
if (errors.length) { console.error("FAIL script errors on the page:\n" + errors.join("\n")); process.exit(1); }
console.log("e2e: the customer flow works end to end (sample venue and uploaded photo), nothing reached the server");
