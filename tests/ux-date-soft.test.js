// UX 13.12 (design's walkthrough notes): a rough day says so on the done screen, and the season hint leaves once a day is picked
const assert = require("node:assert/strict");
const html = require("node:fs").readFileSync(require("node:path").join(__dirname, "../index.html"), "utf8");
assert.ok(html.includes("dateText:`${+d}.${+m}.${y}`,soft:!!S.dateSoft,"), "the order remembers the day was rough");
assert.ok(html.includes("<span>מתי</span><b>${esc(o.dateText)}${o.soft?' (משוער)':''}</b>"), "recap marks a rough day");
assert.ok(html.includes("<li><b>${esc(o.dateText)}${o.soft?' (משוער)':''}</b>האירוע שלכם</li>"), "the timeline marks it too");
assert.ok(html.includes('<small class="hint" id="dhint">'), "the season hint has an id");
assert.ok(html.includes("if($('dhint'))$('dhint').hidden=!!this.value;"), "and hides when a day is typed");
console.log("ok ux-date-soft");
