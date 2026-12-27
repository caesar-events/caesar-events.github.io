// First-time walk: the guests screen tells a customer who hasn't signed up that email and phone come before the questions,
// because needJoin() sends them to the sign-up form first. A signed-up customer goes straight to the questions.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
const line = (html.match(/\nconst gwhyText=.*\n/) || [''])[0], chatTxt = (html.match(/\nconst goChatText=.*\n/) || [''])[0];
assert.ok(line && chatTxt, "the guests line comes from gwhyText()");
assert.ok(html.includes('<p class="gwhy" id="gwhy">${gwhyText()}</p>'), "the guests screen shows it");
const say = (signed, CH) => new Function('signedUp', 'CH', chatTxt + line + 'return gwhyText();')(() => signed, CH);
assert.equal(say(true), "כמה שאלות קצרות, פחות מדקה, יתאימו את רשימת הציוד לאירוע שלכם.", "signed up: what the questions give");
assert.equal(say(false), "בכל מקרה צריך מייל וטלפון, גם כדי לראות רשימה כללית. כמה שאלות קצרות, פחות מדקה, יתאימו את רשימת הציוד לאירוע שלכם.", "not signed up: sign-up is needed either way (UX 27.12), and what the questions give");
// UX path walk 24.12: a chat closed midway says the answers wait, and the line changes as the sheet closes, in the chosen language
assert.equal(say(true, { a: [1], fin: 0, done: 0 }), "התשובות שלכם שמורות. ממשיכים בשיחה מהשאלה שעצרתם בה.");
assert.ok(say(true, { a: [1], fin: 1, done: 0 }).startsWith("כמה שאלות קצרות"), "a finished chat is not 'midway'");
assert.ok(html.includes("if(gc)gc.textContent=tu(goChatText());if(gw)gw.textContent=tu(gwhyText())"), "closing the chat updates both, translated");
const lang = fs.readFileSync(path.join(__dirname, "../chat/lang.js"), "utf8");
for (const k of ["התשובות שלכם שמורות. ממשיכים בשיחה מהשאלה שעצרתם בה.", "כמה שאלות קצרות, פחות מדקה, יתאימו את רשימת הציוד לאירוע שלכם.", "בכל מקרה צריך מייל וטלפון, גם כדי לראות רשימה כללית. כמה שאלות קצרות, פחות מדקה, יתאימו את רשימת הציוד לאירוע שלכם."])
  assert.ok(lang.includes("\n'" + k + "':['"), "en/ru/ar for: " + k);
assert.ok(/id="gochat" onclick="stopSeen\(\);needJoin\('chat'\)\|\|openChat\(\)"/.test(html), "the button still goes through the sign-up check");
console.log("guests-expect ok");
