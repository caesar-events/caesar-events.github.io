// Run: node tests/ux-more-line.test.js   (no dependencies)
// UX night 27.12 (engine and spec found it): the result screen's line under the list names the extra items "we added by the
// kind of event". The engine adds the reception desk to every event, so when the chat matched no kind of event the line
// says "by the number of guests" instead, the same as for a customer who skipped the questions.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const m = html.match(/why=(S\.event[^;]*);/); assert.ok(m, 'the why= choice for the more line not found');
const why = new Function('S', 'return ' + m[1]);
assert.equal(why({ event: null }), 'מספר האורחים', 'skipped the questions');
assert.equal(why({ event: { kind: 'other', kind_name: '' } }), 'מספר האורחים', 'the chat matched no kind of event');
assert.equal(why({ event: { kind: 'birthday', kind_name: 'יום הולדת' } }), 'סוג האירוע', 'a birthday');
assert.equal(why({ event: { kind: 'other', kind_name: 'חג אחר' } }), 'סוג האירוע', 'another holiday is still a kind the customer picked');
console.log('ux-more-line: 4 passed');
