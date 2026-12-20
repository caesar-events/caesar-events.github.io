// The full-screen chat keeps its lines at the bottom by scrolling, not by pushing them down (ui/ui.css, 14.12),
// so a new line or the answer buttons never move the lines already shown (layout shift in tools/perf/steps.mjs).
// node tests/chat-no-shift.test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'ui/ui.css'), 'utf8');
assert.ok(/\.full \.chat::before\{content:"";flex:none;height:100vh;height:100dvh\}/.test(css), 'ui.css: an empty block one screen tall sits above the first line, a fixed size so the lines stay put when the chat changes height');
assert.ok(/\.full \.chat\{justify-content:flex-start\}/.test(css), 'ui.css: the lines flow from the top, so what overflows is below and can be scrolled to (flex-end put it above, out of reach)');
const chat = fs.readFileSync(path.join(root, 'chat/chat.js'), 'utf8');
assert.ok(/function chatPin\(c\)\{[^]*?c\.scrollTop=c\.scrollHeight/.test(chat), 'chat.js: chatPin keeps the chat at its end');
assert.ok(/new ResizeObserver\(\(\)=>\{if\(CH\.pin!==false\)c\.scrollTop=c\.scrollHeight\}\)/.test(chat), 'chat.js: the chat stays at its end when it gets shorter (answer buttons appear)');
assert.ok(/<div class="chat" id="chat" role="log"[^>]*tabindex="0"/.test(chat), 'chat.js: the chat always scrolls, so the keyboard can reach it (axe: scrollable-region-focusable)');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.ok(/\.full \.chat\{flex:1;max-height:none/.test(html), 'index.html: the full-screen chat takes the free height, so 100% has a size');
console.log('chat-no-shift: the chat scrolls to its end instead of pushing its lines');
