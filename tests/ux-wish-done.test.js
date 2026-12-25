// Run: node tests/ux-wish-done.test.js — at the last question ("רוצים להוסיף משהו במילים שלכם?") a customer who ticks an idea
// ("פינת ישיבה ליד הבר") or types words and then taps "זה הכול, אפשר להמשיך" keeps what is in the field. The phone walk of 21.12
// found the ticked idea dropped: the chip showed ✓, the chat answered "זה הכול", and the lounge never reached the list.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const chat = fs.readFileSync('chat/chat.js', 'utf8');
const ans = chat.slice(chat.indexOf('async function answer(v){'));
const fix = ans.indexOf("if(v===NOSKIP&&q&&q[2]==='wish'&&t)v=t");
assert.ok(fix > 0, 'answer(): "זה הכול" at the wish question takes the words still in the field');
assert.ok(/f=typeof \$==='function'&&\$\('cti'\),t=f&&String\(f\.value\|\|''\)\.trim\(\)/.test(ans.slice(0, fix + 60)), 'the words come from the chat field (#cti), trimmed');
assert.ok(fix < ans.indexOf('ideaGloss(v)'), 'the swap happens before the idea gloss, so an idea in EN/RU/AR still gets its Hebrew words');
assert.ok(fix < ans.indexOf('if(CH.ai)return answerAI(v)'), 'and before the AI path, so both paths get the words');
// an empty field still means "nothing more"
assert.ok(/<button class="chipb\$\{pic\?' stc':''\}\$\{o===NOSKIP\?' go':''\}" data-v="\$\{esc\(o\)\}" onclick="answer\(this\.dataset\.v\)">/.test(chat), 'the done chip still sends NOSKIP itself, so with an empty field nothing changes');
console.log('ux-wish-done: ok');
