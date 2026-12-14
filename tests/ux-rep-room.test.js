// UX 13.12 (rep-side friction audit, caesar/ux-rep-friction-13-12.md): a piece the phone found no clear floor for (line.room,
// set by the api from app_notes.tight) carries a tag on its own row on the rep desk, as in the rep email (ROOM_TAG).
const fs = require('fs'), path = require('path'), assert = require('assert');
const admin = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const deliver = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'api', 'deliver.ts'), 'utf8');
const tag = (deliver.match(/export const ROOM_TAG = "([^"]+)"/) || [])[1];
assert.ok(tag, 'deliver.ts names the tag');
assert.ok(admin.includes(`\${l.room?' <i class="dv-auto dv-room">${tag}</i>':''}`), 'the desk row shows the same words as the email');
assert.ok(/\.dv-room\{background:#F8E9E5;color:var\(--c-warn\)\}/.test(admin), 'in the warn colours, like a failed delivery');
console.log('ok ux-rep-room');
