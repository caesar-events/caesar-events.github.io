// Leftover-Hebrew sweep (14.12), run in CI next to flow.mjs. Nothing here reaches a server (demo mode, every outside
// request blocked). Ten mock customers in each of English, Russian and Arabic go the whole way after the chat starts:
// chat (their first answer typed in their language, then ready answers, varied per customer) → the event screen with its
// list → an item's sheet → an add-on toggled → the picture area → the spec screen and its
// questions → send → the sent screen. At every stop the page is read the way the customer sees and hears it: every
// visible text and every aria-label, alt, title and placeholder.
// The rule: a non-Hebrew customer sees Hebrew only inside an element marked lang="he" (the page itself doesn't count).
// That covers the Hebrew name under each product, the contact texts and the privacy notice link, which stay Hebrew on
// purpose, and it tells a screen reader to switch voice for them. Anything else in Hebrew is a leftover, listed with
// where it was seen, and the run fails. Release 11 (28.12): sign-up comes first, right after the brown button, so each
// customer picks their language on the opening screen, as Noam's customers do, and the sign-up and photo screens are read
// in it. (A customer who never picks one sees them in Hebrew: the app learns the language from the chat.) The mailed copy is checked in tests/deliver-lang.test.mts.
// Run:  python3 -m http.server 8080 &   then   node tools/e2e/lang-sweep.mjs http://localhost:8080
import { chromium, devices } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
const ONLY = process.argv[3] || ""; // e.g. "ru" to run one language
const PER = Number(process.env.SWEEP_PER || 10), PAR = Number(process.env.SWEEP_PAR || 6);
const errors = [], found = new Map();
const step = (n) => console.log("ok   " + n);
// the first answer, typed: a different event and wording for each customer, so the chat takes different paths
const OPENERS = {
  en: ["We're planning a birthday party in our garden", "A company event for our whole team", "A wedding reception outdoors by the pool",
    "My son's bar mitzvah, a family celebration", "A small family dinner on the balcony", "An engagement party for my daughter",
    "Our office end of year party", "A baby shower in the living room", "A graduation party for the class", "A product launch evening for clients"],
  ru: ["Мы планируем день рождения в нашем саду", "Корпоратив для всей нашей команды", "Свадебный банкет на улице у бассейна",
    "Бар-мицва сына, семейный праздник", "Небольшой семейный ужин на балконе", "Помолвка нашей дочери",
    "Новогодняя вечеринка в офисе", "Праздник в честь рождения ребёнка дома", "Выпускной вечер для всего класса", "Презентация продукта для клиентов вечером"],
  ar: ["نخطط لحفلة عيد ميلاد في حديقتنا", "مناسبة للشركة لكل فريق العمل", "حفل زفاف في الهواء الطلق بجانب المسبح",
    "بار متسفا لابني، احتفال عائلي", "عشاء عائلي صغير على الشرفة", "حفلة خطوبة لابنتي",
    "حفلة نهاية السنة في المكتب", "حفلة استقبال مولود في البيت", "حفلة تخرج للصف كله", "أمسية إطلاق منتج للعملاء"],
};
const LOCALE = { en: "en-US", ru: "ru-RU", ar: "ar-EG" };
const NATIVE = { en: "English", ru: "Русский", ar: "العربية" }; // the language buttons at the bottom of the opening screen
const TELL = { en: "Tell us about the event", ru: "Расскажите нам о мероприятии", ar: "أخبرونا عن المناسبة" }; // the conversation page's title
const GUESTS = [12, 20, 30, 45, 60, 80, 100, 25, 70, 35];
const phone = (w, lang) => ({ ...devices["iPhone 13"], viewport: { width: w, height: 780 }, screen: { width: w, height: 780 }, locale: LOCALE[lang], timezoneId: "Asia/Jerusalem" });

// what the customer sees and hears now that is Hebrew and not inside lang="he"
function scan() {
  const HE = /[֐-׿]/, out = [];
  const shown = (el) => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.display === "none" || s.visibility === "hidden" || s.opacity === "0") return false;
    }
    return el.getClientRects().length > 0;
  };
  const marked = (el) => { const l = el.closest("[lang]"); return !!l && l !== document.documentElement && /^he\b/i.test(l.getAttribute("lang") || ""); };
  const where = (el) => { const p = []; for (let e = el, i = 0; e && e !== document.body && i < 4; e = e.parentElement, i++) p.unshift(e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (e.classList && e.classList.length ? "." + [...e.classList].slice(0, 2).join(".") : "")); return p.join(" > "); };
  // With a dialog open (a sheet: the chat, an item, the questions) the customer reads only the
  // dialog and the toast: the screen behind it is covered or inert, and before the first answer the chat can't know the
  // language yet. So only those are scanned then.
  const modal = document.querySelector("#planv") || document.querySelector("#sheet.open");
  const roots = modal ? [modal, document.querySelector("#toast")].filter(Boolean) : [document.body];
  for (const root of roots) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const t = n.nodeValue, el = n.parentElement;
    if (!HE.test(t) || !el || el.closest("script,style,template,[inert]") || marked(el) || !shown(el)) continue;
    out.push({ kind: "text", text: t.replace(/\s+/g, " ").trim().slice(0, 140), at: where(el) });
  }
  for (const el of [root, ...root.querySelectorAll("[aria-label],[alt],[title],[placeholder],[aria-description]")]) {
    if (!el.getAttribute || marked(el) || el.closest("[inert]") || !shown(el)) continue;
    for (const a of ["aria-label", "alt", "title", "placeholder", "aria-description"]) {
      const v = el.getAttribute(a);
      if (v && HE.test(v)) out.push({ kind: a, text: v.slice(0, 140), at: where(el) });
    }
  }
  }
  return out;
}

async function look(page, lang, who, stop) {
  let got = [];
  try { got = await page.evaluate(scan); } catch (e) { errors.push(`${who} ${stop}: could not read the page: ${e.message}`); }
  for (const g of got) {
    const k = `${g.kind}\u0000${g.text}`;
    const f = found.get(k) || { ...g, langs: new Set(), stops: new Set(), n: 0 };
    f.langs.add(lang); f.stops.add(stop); f.n++; found.set(k, f);
  }
}
const vis = async (loc) => loc.first().isVisible().catch(() => false);
const until = async (page, f, ms, what) => {
  for (const end = Date.now() + ms; Date.now() < end;) { if (await f()) return true; await page.waitForTimeout(250); }
  throw new Error(what + " did not happen");
};

async function customer(browser, lang, i) {
  const who = `${lang}#${i + 1}`;
  const ctx = await browser.newContext(phone([360, 390, 414][i % 3], lang));
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
  try {
    // before the chat: Hebrew by design
    await page.goto(BASE + "/index.html");
    // the language is picked on the opening screen, then the brown button (release 11: sign-up first, then the photo)
    await page.getByRole("button", { name: NATIVE[lang], exact: true }).click();
    await page.locator("html[lang='" + lang + "']").waitFor({ timeout: 30000 });
    await page.locator("#scr .cta").click();
    const em = page.locator("#scr .jn #em");
    await em.waitFor({ timeout: 30000 });
    await page.waitForTimeout(600); await look(page, lang, who, "sign-up (first step)");
    await em.fill(`sweep${i}@example.com`); await page.locator("#scr .jn #ph").fill("050-0000000");
    await page.locator("#scr .jn .v2-dock button").click();
    const sample = page.locator("#scr button[onclick='useSample()']");
    await sample.waitFor({ timeout: 30000 });
    await page.waitForTimeout(400); await look(page, lang, who, "photo");
    await sample.click();
    // UX 27.12 night: no guests screen; the chat opens by itself. Nothing after the questions asks for mail or phone again (failed below).
    // The sweep sets its own count so the lists differ (the chat then doesn't ask it).
    await page.getByRole("heading", { name: TELL[lang] }).waitFor({ timeout: 30000 });
    await page.evaluate((g) => { S.guests = g; S.guestsAsk = false; }, GUESTS[i]);
    if (!(await page.locator("#cti").isVisible().catch(() => false))) { await page.waitForTimeout(1500); if (!(await page.locator("#cti").isVisible().catch(() => false))) await page.locator("#gochat").click(); }

    // the chat: the first answer typed in their language, then ready answers
    const cti = page.locator("#cti");
    await cti.waitFor({ timeout: 30000 });
    await cti.fill(OPENERS[lang][i]);
    // sent while the studio still types, the words stay in the field (holdCue), and the chat would go on in Hebrew chips alone:
    // send again until the field is empty (two English customers saw the whole page in Hebrew this way, #1036, 28.12)
    for (let k = 0; k < 8; k++) { await cti.press("Enter"); await page.waitForTimeout(1200); if (!(await cti.inputValue().catch(() => ""))) break; }
    if (await cti.inputValue().catch(() => "")) throw new Error("the first answer was never taken: it stayed in the field");
    await look(page, lang, who, "chat, first answer");
    const bar = page.locator("#scr .cartbar"), goOn = page.locator("#chctl .cgo button");
    let answers = 0, joined = false;
    const join = page.locator("#scr .jn #em");
    for (const end = Date.now() + 120000; Date.now() < end;) {
      if (!joined && await vis(join)) throw new Error("mail and phone were asked again after the questions (release 11: sign-up is at the start)");
      if (await vis(goOn)) { await look(page, lang, who, "chat, done"); await goOn.first().click({ timeout: 4000 }).catch(() => {}); continue; }
      if (await vis(bar)) break;
      if (await vis(page.locator("#chctl:not(.wait) #cdt"))) { // the date step's open field (Noam 28.12; not while the studio types: it then stays faded and inactive). A date is sent only by the button or Enter (Noam 29.12)
        await page.locator("#cdt").fill(new Date(Date.now() + (30 + i) * 864e5).toISOString().slice(0, 10));
        await page.waitForTimeout(300);
        if (await vis(page.locator("#chctl:not(.wait) #cdt"))) await page.locator("#cdrow button").last().click({ timeout: 5000 }).catch(() => {});
        answers++; await page.waitForTimeout(400); continue;
      }
      const chips = page.locator("#chctl:not(.wait) .styc:not(.ideas):not(.pickfor) .chipb:visible"); // only live, shown chips: not the faded ones while the studio types, nor the closed date picker's ביום/בערב
      const k = await chips.count().catch(() => 0);
      if (k && await vis(chips)) {
        await look(page, lang, who, `chat, question ${answers + 1}`);
        // the chips can be drawn again between the count and the click (a new question comes in), so a chip that is gone is
        // looked for again rather than waited on for 30 s (en#8 on #1019, ru#6 on #1017, 28.12)
        if (await chips.nth((i + answers) % 2 && k > 1 ? 1 : 0).click({ timeout: 4000 }).then(() => true, () => false)) answers++;
        await page.waitForTimeout(400);
      } else await page.waitForTimeout(250);
    }
    await bar.first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(1500); // lang.js and the redraw in their language
    await look(page, lang, who, "event screen");
    // an item's sheet
    const item = page.locator("#scr .itm").first();
    if (await vis(item)) { await item.click(); await page.waitForTimeout(500); await look(page, lang, who, "item sheet"); await page.evaluate(() => typeof closeSheet === "function" && closeSheet()); }
    // an add-on on and off: the list changes and says so
    const addon = page.locator("#scr .addon").nth(i % 3);
    if (await vis(addon)) { await addon.click(); await page.waitForTimeout(600); await look(page, lang, who, "add-on changed"); }
    // the spec screen and its questions
    await bar.first().click();
    await until(page, () => page.evaluate(() => S.scr === "checkout"), 15000, "the spec screen");
    await page.waitForTimeout(600);
    await look(page, lang, who, "spec screen");
    if (await page.evaluate(() => typeof openFaq === "function")) { await page.evaluate(() => openFaq()); await page.waitForTimeout(400); await look(page, lang, who, "questions sheet"); await page.evaluate(() => closeSheet()); }
    await page.locator("#addr").fill("1 Herzl St, Tel Aviv");
    if (!(await page.locator("#date").inputValue())) await page.locator("#date").fill(new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10)); if (await page.locator("#dok").isVisible().catch(() => false)) await page.locator("#dok").click(); /* Noam 29.12: the date counts after "זה התאריך" */
    await page.locator("#knob").click(); await page.waitForTimeout(400);
    await look(page, lang, who, "send armed");
    await page.locator("#knob").click();
    await until(page, () => page.evaluate(() => S.scr === "done"), 20000, "the sent screen");
    await page.waitForTimeout(600);
    await look(page, lang, who, "sent screen");
    step(`${who}: whole flow, ${answers} ready answers, ${GUESTS[i]} guests`);
  } catch (e) {
    errors.push(`${who}: ${e.message.split("\n")[0]}`);
    try { await look(page, lang, who, "where it stopped"); await page.screenshot({ path: `sweep-${lang}-${i + 1}.png`, fullPage: true }); } catch {}
  }
  await ctx.close();
}

const browser = await chromium.launch();
const jobs = [];
for (const lang of Object.keys(OPENERS)) if (!ONLY || ONLY === lang) for (let i = 0; i < PER; i++) jobs.push([lang, i]);
const running = new Set();
for (const [lang, i] of jobs) {
  const p = customer(browser, lang, i).finally(() => running.delete(p));
  running.add(p);
  if (running.size >= PAR) await Promise.race(running);
}
await Promise.all(running);
await browser.close();

const list = [...found.values()].sort((a, b) => b.n - a.n);
for (const f of list) console.log(`HEBREW [${[...f.langs].join(",")}] ${f.kind}: "${f.text}"  at ${f.at}  (seen ${f.n}x: ${[...f.stops].slice(0, 4).join("; ")})`);
if (errors.length) console.log("RUN ERRORS:\n" + errors.join("\n"));
console.log(`${jobs.length} customers, ${list.length} Hebrew leftovers, ${errors.length} run errors`);
if (list.length || errors.length) process.exit(1);
