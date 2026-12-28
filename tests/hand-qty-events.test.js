// Counts the customer set with − and + (S.hq, release 10) belong to one event (viz, 28.12): a new event or "מהתחלה" starts
// with none, and a reload or a return to a saved event brings that event's own counts back with it.
const assert = require('assert'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const reset = (html.match(/function resetAll\(\)\{[\s\S]*?go\('home'\)\}/) || [''])[0];
assert.ok(/hq:\{\}/.test(reset), 'resetAll clears the hand-set counts, so a second event never gets the first one\'s');
assert.ok(/var KEEP=\[[^\]]*'hq'/.test(html), 'a reload keeps this event\'s hand-set counts');
assert.ok(/EV_KEEP=\[[^\]]*'hq'/.test(html), 'a saved event keeps its own hand-set counts');
console.log('hand-qty-events: 3 checks');
