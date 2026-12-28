// Run: node tests/date-open-e2e.test.js   (no dependencies)
// Release 9 (code's check on #1024 with chat's #1019): a customer who answers "עוד לא יודעים" at the chat's date step reaches
// the rep as "התאריך עוד פתוח." (the order note's first sentence); the day the order screen still asks for only fills the date
// column. Once they mark the day as fixed (the order screen's softDate(false)), the note says nothing about the date.
const fs = require('fs'), assert = require('assert/strict'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const NOTE = html.match(/const NOTE_MAX=\d+;\nconst noteOut=[^\n]*/)[0], SOFT = html.match(/function softDate\(v\)\{[^\n]*/)[0];
const noteOut = (S) => new Function('S', 'SOFT_NOTE', 'OPEN_NOTE', NOTE + ';return noteOut()')(S, 'התאריך משוער, עוד לא סגרנו יום.', 'התאריך עוד פתוח.');
const softDate = (S, v) => new Function('S', 'v', 'stash', '$', SOFT + ';softDate(v)')(S, v, () => {}, () => null);
(async () => {
  let S;
  const harness = path.join(__dirname, '..', 'tools', 'chat-harness.js');
  const { drive, plain } = require(harness);
  const { h } = await drive(['open date', 'script', 40, '', 'יום הולדת ל-40 בחצר', { when: 'עוד לא יודעים', wish: 'בלי פרחים' }]);
  S = plain(h.ctx.S);
  const chatSetsIt = !!(S.dateOpen || (S.event && S.event.date_open));
  if (!chatSetsIt) { console.log('date-open e2e: the chat on this branch sets no open-date flag yet (chat #1019); only the order screen part is checked'); S = { ...S, dateOpen: true, dateSoft: true, event: { ...S.event, date_open: true } }; }
  S.date = '2027-06-12'; S.note = 'בלי פרחים'; // the order screen still asks for a day for the date column
  assert.equal(noteOut(S), 'התאריך עוד פתוח. בלי פרחים', '"עוד לא יודעים" reaches the rep as an open date');
  softDate(S, false); // the customer marks the day as fixed
  assert.equal(noteOut(S), 'בלי פרחים', 'a fixed day: no open-date sentence and no rough-date sentence');
  const S2 = { date: '2027-06-12', dateSoft: true, note: 'בלי פרחים', event: {} };
  assert.equal(noteOut(S2), 'התאריך משוער, עוד לא סגרנו יום. בלי פרחים', 'an approximate day stays approximate');
  console.log(`date-open e2e: passed${chatSetsIt ? ' (with the chat\'s own flag)' : ''}`);
})().catch((e) => { console.error(e); process.exit(1); });
