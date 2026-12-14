// The full-screen chat keeps its lines at the bottom by scrolling, not by pushing them down (ui/ui.css, 14.12),
// so a new line or the answer buttons never move the lines already shown (layout shift in tools/perf/steps.mjs).
// node tests/chat-no-shift.test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'ui/ui.css'), 'utf8');
assert.ok(/\.full \.chat::before\{content:"";flex:0 0 100%\}/.test(css), 'ui.css: an empty block as tall as the chat sits above the first line');
const chat = fs.readFileSync(path.join(root, 'chat/chat.js'), 'utf8');
assert.ok(/function chatPin\(c\)\{[^]*?c\.scrollTop=c\.scrollHeight/.test(chat), 'chat.js: chatPin keeps the chat at its end');
assert.ok(/new ResizeObserver\(\(\)=>\{if\(CH\.pin!==false\)c\.scrollTop=c\.scrollHeight\}\)/.test(chat), 'chat.js: the chat stays at its end when it gets shorter (answer buttons appear)');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.ok(/\.full \.chat\{flex:1;max-height:none/.test(html), 'index.html: the full-screen chat takes the free height, so 100% has a size');
console.log('chat-no-shift: the chat scrolls to its end instead of pushing its lines');
