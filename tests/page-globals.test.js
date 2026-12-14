// The page's scripts share one global scope: a name declared twice (say "let BACK" in index.html and "const BACK" in
// chat/chat.js) stops the second file from loading at all, and the chat never opens (e2e on #430, 13.12).
// Each script is declared in one shared context in the page's order, then stopped before it runs (a leading throw):
// the declarations are still made, so a clash shows up as "has already been declared", with nothing on the page run.
// Run: node tests/page-globals.test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [];
for (const m of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
  const attrs = m[1] || '', src = (attrs.match(/\bsrc="([^"]+)"/) || [])[1];
  if (/type="(?:module|application\/(?:ld\+)?json)"/.test(attrs) || (src && /^https?:/.test(src))) continue;
  scripts.push(src ? [src, fs.readFileSync(path.join(root, src), 'utf8')] : ['index.html inline script', m[2]]);
}
// the chat loads after the page (index.html CHAT_FILES), into the same scope
const later = (html.match(/CHAT_FILES=\[([^\]]+)\]/) || [])[1];
assert.ok(later, 'index.html still lists CHAT_FILES');
for (const f of later.match(/'[^']+'/g).map((s) => s.slice(1, -1))) scripts.push([f, fs.readFileSync(path.join(root, f), 'utf8')]);
// chat/lang.js loads last, only for a chat in another language (chat.js loadLang)
scripts.push(['chat/lang.js', fs.readFileSync(path.join(root, 'chat/lang.js'), 'utf8')]);
assert.ok(scripts.some(([n]) => n === 'chat/chat.js') && scripts.some(([n]) => n === 'chat/words.js'), 'the chat files are checked');
const ctx = vm.createContext({});
for (const [name, code] of scripts) {
  try { vm.runInContext('throw "stop";\n' + code, ctx, { filename: name }); } catch (e) {
    if (e === 'stop') continue;
    assert.fail(`${name}: ${e && e.message}`);
  }
}
console.log(`ok page globals: ${scripts.length} scripts share one scope without a name declared twice`);
