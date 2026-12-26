// Run: node tests/desk-room.test.cjs
// (25.12, the desk check after admin-next v7) a piece marked "לבדוק מקום" is said once on the desk card: in the pictures'
// "לבדוק את המקום" note, not again in "לשאול כשמתקשרים ללקוח"; and with no photo the note names the sample place, not "the photo".
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert/strict');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const pick = (n) => html.match(new RegExp('function ' + n + '\\([^)]*\\)\\{.*\\n'))[0];
const pics = html.slice(html.indexOf('function pics('), html.indexOf('function briefBlock('));
const ctx = { esc: (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])) };
vm.createContext(ctx); vm.runInContext(html.match(/const nj=.*\n/)[0] + pick('noteParts') + pick('askLines') + pics, ctx);
const lines = [{ name: 'שולחן', q: 6 }, { name: 'ספה', q: 1, room: true }];
const o = { guests: 150, note: '', lines, app: null };
assert.ok(!ctx.askLines(o).includes('לבדוק מקום'), 'the ask block does not repeat the room mark');
assert.ok(ctx.pics(o).includes('לפי התמונה של המקום, ייתכן'), 'with a photo: the photo');
const s = ctx.pics({ ...o, app: { sample: true, tight: [], nofit: [], big: 0, more: 0 } });
assert.ok(s.includes('לפי המקום לדוגמה (הלקוח לא צילם את המקום שלו), ייתכן') && !s.includes('לפי התמונה של המקום'), 'no photo: the sample place');
console.log('ok desk-room');
