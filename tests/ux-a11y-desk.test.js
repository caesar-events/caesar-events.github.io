// UX accessibility pass 20.12: a rep using VoiceOver or TalkBack jumps from spec to spec by heading (the rotor / headings
// navigation), so each card's first line ("K-… · name") is a heading. role=heading keeps the card's look as it is.
const fs = require('fs'), assert = require('assert');
const html = fs.readFileSync(__dirname + '/../admin.html', 'utf8');
assert.ok(html.includes(`<header><div><b role="heading" aria-level="2">\${esc(o.no)}\${o.name?' · '+esc(o.name):''}</b>`), 'each spec card starts with a heading');
console.log('ux-a11y-desk: ok');
