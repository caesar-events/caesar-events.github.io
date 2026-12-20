// UX 13.12 (rep-side friction audit, caesar/ux-rep-friction-13-12.md): what a busy rep needs before calling.
const fs = require('fs'), path = require('path'), assert = require('assert');
const admin = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
// The original venue photo is not kept (privacy map). The AI's drawing tells the rep it is one, so no one promises a customer
// what the drawing shows (14.12: the emptied photo of the place and the seating plan sit beside it, tests/rep-pictures.test.js).
assert.ok(admin.includes("'ההדמיה שהלקוח ראה. להמחשה בלבד, לא תמונה של המקום.'") && admin.includes('<small class="oc">${c}</small>'), 'the desk picture says it is an illustration');
assert.ok(/\.oi \.oc\{display:block/.test(admin), 'the caption sits under the picture');
console.log('ok ux-rep');
