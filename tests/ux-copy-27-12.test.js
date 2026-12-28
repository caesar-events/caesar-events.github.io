// Run: node tests/ux-copy-27-12.test.js   (no dependencies)
// UX night 27.12, after release 5: the spec title names the month the customer said ("יום הולדת · נובמבר · ערב", not
// "חורף" above a hint that says November), and the result screen's note lowercases Russian names mid-sentence.
const fs = require('fs'), assert = require('assert/strict');
const H = require('../spec/spec.js').headline;
assert.equal(H({ eventType: 'יום הולדת', whenText: 'בחורף, בערב', time: 'evening', month: 11 }), 'יום הולדת · נובמבר · ערב');
assert.equal(H({ eventType: 'יום הולדת', whenText: 'בחורף, בערב', time: 'evening' }), 'יום הולדת · חורף · ערב', 'no month: the season, as before');
assert.equal(H({ eventType: 'יום הולדת', date: '2027-11-04', time: 'evening', month: 11 }), 'יום הולדת · 4 בנובמבר · ערב', 'a picked day wins');
assert.equal(H({ eventType: 'יום הולדת', whenText: 'באביב', month: 3 }), 'יום הולדת · מרץ', 'March takes its first spelling');
const lang = fs.readFileSync(__dirname + '/../chat/lang.js', 'utf8');
assert.ok(lang.includes("'נובמבר':['November','ноябрь','تشرين الثاني']"), 'the month noun is translated');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
assert.ok(html.includes("month:typeof monthOfEvent==='function'&&S.event?monthOfEvent((S.event.answers||[]).map(x=>x&&x.a),S.event.season):0,"), 'the screens pass the month that fits the season (28.12)');
assert.ok(html.includes("esc(UID()==='ru'?t.charAt(0).toLowerCase()+t.slice(1):t)"), 'Russian names are lowercased mid-sentence');
console.log('ux-copy-27-12: passed');
