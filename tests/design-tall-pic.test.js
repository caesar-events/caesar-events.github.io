// Design night 27.12: on a phone held upright, a portrait picture of the event gets most of the screen.
const fs = require('fs'), path = require('path'), assert = require('assert');
const css = fs.readFileSync(path.join(__dirname, '..', 'ui/ui.css'), 'utf8'), app = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
ok(css.includes('@media (max-width:639px) and (orientation:portrait){.shot.vz.tall img{max-height:68cqh}}'), 'portrait picture up to 68% on a phone held upright');
ok(/b\.classList\.toggle\('tall',t\.naturalWidth<t\.naturalHeight\*\.9\)/.test(app), 'tall still means a portrait picture');
ok(/\.shot\.vz img\{position:static;display:block;width:auto;max-width:100%;height:auto;max-height:56cqh\}/.test(app), 'a landscape picture keeps 56%');
ok(/@media \(orientation:landscape\) and \(max-height:500px\)/.test(css), 'a phone held sideways keeps its own 300px rule, which the portrait-only rule cannot reach');
console.log(`design-tall-pic: ${n} checks passed`);
