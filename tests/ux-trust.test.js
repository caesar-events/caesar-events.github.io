// UX 13.12 trust pass (caesar/ux-trust-13-12.md): a first-time customer from an ad or a WhatsApp link learns who we are, that sending binds them to nothing,
// why we ask for the photo, email and phone, and that the order is final only after they confirm it with the rep (no prices anywhere, Noam 22.12)
const assert = require("node:assert/strict");
const html = (require("node:fs").readFileSync(require("node:path").join(__dirname, "../index.html"), "utf8") + '\n' + require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'join.js'), 'utf8') /* the sign-up screen moved to ui/join.js (UX 28.12) */);
assert.ok(html.includes('<title>קיסר סטודיו · קיסר אירועים</title>'), "the tab names the company people know");
assert.ok(html.includes('<meta property="og:title" content="קיסר אירועים · האירוע שלכם, מתמונה אחת">'), "a shared link's preview leads with the company");
assert.ok(/<p class="fine">בלי התחייבות\. /.test(html) && /ROUTE_FINE=\{ad:'בלי התחייבות\.'/.test(html), "both home screens (before and after the script) say it binds nothing (the route-aware landing, #561, sets the words)");
assert.ok(html.includes("תמונה אחת מספיקה כדי לראות את הציוד אצלכם במקום."), "the photo screen says why the photo");
assert.ok(html.includes("המפרט יגיע למייל, ונציג של קיסר אירועים יחזור אליכם בטלפון רק לגבי האירוע הזה."), "sign-up says what each detail is for");
assert.ok(html.includes("<b>${tu('נציג של קיסר עובר על הרשימה')}</b>"), "the done screen says whose rep");
assert.ok(html.includes("ורק אז ההזמנה נסגרת."), "and that the order is final only after confirming with the rep");
const done = html.slice(html.indexOf("done:()=>"), html.indexOf("done:()=>") + 3000);
assert.ok(done.includes("CONTACT.reply?") && !/תוך (יום|שעה|\d)/.test(done), "the reply time comes only from CONTACT.reply, never typed in, until Caesar answers Q21");
console.log("ok ux-trust");
