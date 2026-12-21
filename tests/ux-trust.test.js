// UX 13.12 trust pass (caesar/ux-trust-13-12.md): a first-time customer from an ad or a WhatsApp link learns who we are, that sending costs nothing,
// why we ask for the photo, email and phone, and that nothing is paid before they approve the quote
const assert = require("node:assert/strict");
const html = require("node:fs").readFileSync(require("node:path").join(__dirname, "../index.html"), "utf8");
assert.ok(html.includes('<title>קיסר סטודיו · קיסר אירועים</title>'), "the tab names the company people know");
assert.ok(html.includes('<meta property="og:title" content="קיסר אירועים · האירוע שלכם, מתמונה אחת">'), "a shared link's preview leads with the company");
assert.ok(/<p class="fine">בלי עלות ובלי התחייבות\. /.test(html) && /ROUTE_FINE=\{ad:'בלי עלות ובלי התחייבות\.'/.test(html), "both home screens (before and after the script) say it's free and binds nothing (the route-aware landing, #561, sets the words)");
assert.ok(html.includes("תמונה אחת מספיקה כדי לראות את הציוד אצלכם במקום."), "the photo screen says why the photo");
assert.ok(html.includes("במייל תקבלו את המפרט, ובטלפון נציג של קיסר אירועים יחזור אליכם עם הצעת מחיר."), "sign-up says what each detail is for");
assert.ok(html.includes("<b>${tu('נציג של קיסר מכין הצעת מחיר')}</b>"), "the done screen says whose rep");
assert.ok(html.includes("ורק אז ההזמנה נסגרת. עד אז לא משלמים כלום."), "and that nothing is paid before approving (safe whatever Caesar answers to Q32)");
const done = html.slice(html.indexOf("done:()=>"), html.indexOf("done:()=>") + 3000);
assert.ok(done.includes("CONTACT.reply?") && !/תוך (יום|שעה|\d)/.test(done), "the reply time comes only from CONTACT.reply, never typed in, until Caesar answers Q21");
console.log("ok ux-trust");
