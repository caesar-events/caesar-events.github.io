// Run: node tests/ux-waits.test.js. UX waits pass 25.12: a picture asked for with no connection at all said so only after
// about a minute and a half of looking for it (recover, 22 tries). Now an offline phone hears it at once, and the next
// try still looks for that picture first (S.lost). The browser check is tools/e2e/waits.mjs (CI, e2e job).
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const i = html.indexOf('async function realistic('), body = html.slice(i, html.indexOf('\nconst FLOOR=', i));
assert.ok(/navigator\.onLine===false;if\(sent&&!off\)\{VZ\.busy=false;return recover\(job,key,22\)\}/.test(body), 'only a phone with a connection looks for the picture');
assert.ok(body.includes("if(sent){S.job='';S.lost={id:job,key};stash()}"), 'an offline ask is kept to look for first next time');
assert.ok(html.includes('if(!again&&l&&l.id&&l.key===vizKey()){await recover(l.id,l.key,2,'), 'the next try looks for the kept picture first');
const wf = fs.readFileSync(__dirname + '/../.github/workflows/tests.yml', 'utf8');
assert.ok(wf.includes('node tools/e2e/waits.mjs http://localhost:8080'), 'CI runs the waits check');
console.log('ux-waits: ok');
