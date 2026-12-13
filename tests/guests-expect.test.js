// First-time walk: the guests screen tells a customer who hasn't signed up that email and phone come before the questions,
// because needJoin() sends them to the sign-up form first. A signed-up customer goes straight to the questions.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
const m = html.match(/<p class="gwhy">\$\{signedUp\(\)\?'([^']*)':'([^']*)'\} כמה שאלות קצרות, פחות מדקה:/);
assert.ok(m, "the guests line depends on signedUp()");
assert.equal(m[1], "עכשיו", "signed up: straight to the questions");
assert.ok(m[2].includes("מייל וטלפון"), "not signed up: says email and phone come first");
assert.ok(/id="gochat" onclick="needJoin\('chat'\)\|\|openChat\(\)"/.test(html), "the button still goes through the sign-up check");
console.log("guests-expect ok");
