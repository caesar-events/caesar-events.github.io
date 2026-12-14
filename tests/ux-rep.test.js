// UX 13.12 (rep-side friction audit, caesar/ux-rep-friction-13-12.md): what a busy rep needs before calling.
const fs = require('fs'), path = require('path'), assert = require('assert');
const admin = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
// The original venue photo is not kept (privacy map), so the only picture on the card is the AI's drawing. The rep is told so,
// so no one promises a customer what the drawing shows.
assert.ok(admin.includes('<small class="oc">ההדמיה שהלקוח ראה. להמחשה בלבד, לא תמונה של המקום.</small>'), 'the desk picture says it is an illustration');
assert.ok(/\.oi \.oc\{display:block/.test(admin), 'the caption sits under the picture');
console.log('ok ux-rep');
