// Run: node tests/ux-night-crosscheck.test.js   (no dependencies)
// UX night 27.12, from chat's cross-check of UX's part: the quick pick follows a count the chat changed, the date hint
// names the month the customer said, and a link that names a language follows a tap on another language.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8'), chat = fs.readFileSync(__dirname + '/../chat/chat.js', 'utf8'), lang = fs.readFileSync(__dirname + '/../chat/lang.js', 'utf8');
const words = fs.readFileSync(__dirname + '/../chat/words.js', 'utf8');
assert.ok(/\.gq \.chipb'\)\.forEach\(b=>b\.setAttribute\('aria-pressed',String\(\+b\.textContent===S\.guests\)\)\)/.test(chat), 'the chat updates the quick pick with the count');
// the date hint
const src = html.match(/const saidMonth=.*;\n/)[0] + html.match(/const dateHint=\(\)=>\{.*?\};/)[0]; // the month said last (spec 28.12)
const MONTHS = eval(words.match(/const MONTHS=(\[[^\]]+\])/)[1]);
const monthIn = t => { const i = MONTHS.findIndex(m => new RegExp(m.replace('|', '|')).test(String(t || ''))); return i + 1; };
const hint = (e) => new Function('S', 'eventFacts', 'monthIn', 'MONTHS', src + '\nreturn dateHint();')({ event: e }, () => ({ whenText: 'בחורף, בערב' }), monthIn, MONTHS);
assert.equal(hint({ season: 'winter', answers: [{ a: 'בתחילת נובמבר' }] }), 'בשיחה אמרתם שהאירוע בנובמבר. בחרו את היום, כדי שהנציג יבדוק שהציוד פנוי.');
assert.equal(hint({ season: 'winter', answers: [{ a: 'בחורף' }] }), 'בשיחה אמרתם שהאירוע בחורף. בחרו את היום, כדי שהנציג יבדוק שהציוד פנוי.');
assert.ok(lang.includes("'בנובמבר':['in November','в ноябре','في تشرين الثاني']"), 'the month line is translated');
assert.ok(lang.includes("'במרץ':['in March'"), 'March takes its first spelling');
// the language follows the tap
const set = html.match(/function setLang\(k\)\{[^\n]*\n[^\n]*/)[0];
assert.ok(set.includes("q.set('lang',L||'he');history.replaceState("), 'a language in the address follows the tap');
console.log('ux-night-crosscheck: passed');
