// UX accessibility pass 20.12: a rep using VoiceOver or TalkBack jumps from spec to spec by heading (the rotor / headings
// navigation), so each card's first line ("K-… · name") is a heading. role=heading keeps the card's look as it is.
const fs = require('fs'), assert = require('assert');
const html = fs.readFileSync(__dirname + '/../admin.html', 'utf8');
assert.ok(html.includes(`<header><div><b role="heading" aria-level="2">\${esc(o.no)}\${o.name?' · '+esc(o.name):''}</b>`), 'each spec card starts with a heading');
console.log('ux-a11y-desk: ok');
// the customer app's mouse arrows sit inside a rail's heading; the heading keeps its own name ("כיסאות, בוחרים אחד"),
// so a screen reader doesn't read "כיסאות: הקודמים כיסאות: עוד אפשרויות" as part of it
const app = fs.readFileSync(__dirname + '/../index.html', 'utf8');
assert.ok(app.includes("const sm=h.querySelector('small')?.textContent||'';h.setAttribute('aria-label',n+(sm?', '+sm:''));"), 'rail heading keeps its own name');
assert.ok(app.indexOf("h.setAttribute('aria-label',n+") < app.indexOf("nav.className='rnav'"), 'named before the arrows go in');
console.log('ux-a11y-rail: ok');
// polish pass 20.12: the checkout's "who we'll call" line words it like the mail and the done screen ("במייל … או בטלפון …")
assert.ok(app.includes('<p class="cap who">${whoLine(`<bdi dir="ltr">${esc(S.user)}</bdi>`,`<bdi dir="ltr">${esc(S.phone||\'\')}</bdi>`)}') && app.includes('`הנציג יחזור אליכם במייל ${ml} או בטלפון ${ph}.`'), 'checkout contact line (whoLine, in the chat\'s language)');
console.log('ux-polish-words: ok');
