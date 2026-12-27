// UX 13.12: where a customer finds the privacy notice and the accessibility statement.
// The home screen (first paint, the resume screen, the fresh one) carries both, side by side.
// Sign-up and the spec screen keep their own privacy link; the accessibility statement is also linked from inside the privacy notice (#414).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const html = (fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8') + '\n' + require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'join.js'), 'utf8') /* the sign-up screen moved to ui/join.js (UX 28.12) */);
const pair = 'onclick="openPrivacy()">פרטיות</button> · <a class="lnk inl" href="accessibility.html">נגישות</a>';
assert.equal(html.split(pair).length - 1, 3, 'all three home footers link privacy and accessibility');
assert.ok(html.includes('onclick="openPrivacy()">מה אנחנו שומרים ולמה</button>'), 'sign-up links the privacy notice');
console.log('ok legal links');
