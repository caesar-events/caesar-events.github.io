// UX copy pass 20.12: the same thing said the same way on every screen, and every error says what happens next.
const fs = require('fs'), assert = require('assert');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
// what the customer chose is "שמור" (a state), never "נשמר" in one place and "שמור" in another
assert.ok(!html.includes('כל מה שבחרתם נשמר'), 'one word for "your choices are kept"');
assert.ok((html.match(/כל מה שבחרתם שמור/g) || []).length >= 6);
// no connection: the next step is "when there's a network", not "in a moment" (a moment won't bring the network back)
for (const m of html.match(/אין חיבור לאינטרנט[^'`"<]*/g) || []) assert.ok(!m.includes('בעוד רגע'), m);
assert.ok(html.includes('אין חיבור לאינטרנט כרגע, אז השיחה לא נפתחה. נסו שוב כשיש רשת.'));
console.log('ux-copy-pass: ok');
