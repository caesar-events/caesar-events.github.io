// The app turns live mode on by itself only on the real site. A preview mirror (htmlpreview.github.io, any other
// github.io page) must stay a demo unless the link says ?live=1&api=api-next, or it would call the live servers.
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const found = [...html.matchAll(/if\((\/[^\n]*?\/)\.test\(location\.hostname\)|LIVE=(\/[^\n]*?\/)\.test\(location\.hostname\)/g)].map(m => m[1] || m[2]);
if (found.length !== 2) throw new Error('expected 2 host checks in index.html, found ' + found.length);
if (found[0] !== found[1]) throw new Error('the two host checks differ: ' + found.join(' vs '));
const re = eval(found[0]);
const live = ['caesar-events.github.io', 'caesarevents.co.il', 'app.caesarevents.co.il'];
const demo = ['htmlpreview.github.io', 'raw.githack.com', 'noamhomri251211.github.io', 'evil-caesar-events.github.io', 'caesarevents.co.il.example.com', 'keisar.evil.example', 'keisar-studio.netlify.app', 'localhost'];
for (const h of live) if (!re.test(h)) throw new Error('should be live: ' + h);
for (const h of demo) if (re.test(h)) throw new Error('should not be live: ' + h);
console.log(`ok live host check (${live.length} live, ${demo.length} not)`);
