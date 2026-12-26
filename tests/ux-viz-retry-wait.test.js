// Run: node tests/ux-viz-retry-wait.test.js
// UX 26.12: when both picture tries drew another place and the server gave the picture back (VZ.back), "לנסות שוב"
// starts a new picture. Its wait must say "מכינים את ההדמיה", not "בודקים אם ההדמיה כבר מוכנה… זה לוקח כמה שניות",
// which is the line for looking a finished picture up again and promises a few seconds.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8');
const rz = html.match(/async function realistic\(again\)\{[\s\S]*?\n\}\n/)[0];
const start = rz.indexOf('VZ.busy=true;');
assert.ok(start > 0, 'realistic() starts the wait');
assert.ok(rz.slice(start, start + 40).includes('VZ.back=false;'), 'a new picture clears the "looking it up again" flag');
assert.ok(rz.indexOf("VZ.back=!!d.back") > start, 'the flag the server sends with a place error is still kept for the notice');
console.log('ok ux-viz-retry-wait');
