// The back office's scripts share one page: a name declared twice (const, let, class) stops the second script with a SyntaxError
// and the page hangs on "טוענים…" (29.12, design's leads.js and catalog.js both had thumbOf). Each script is loaded into one
// context in the page's order, after the page's own inline scripts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('admin.html scripts declare no name twice', () => {
  const html = fs.readFileSync('admin.html', 'utf8');
  const ctx = vm.createContext({});
  const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const files = [...html.matchAll(/<script[^>]*\bsrc="(admin\/[^"]+\.js)"/g)].map(m => m[1]).filter(f => f !== 'admin/demo.js');
  const names = [];
  for (const code of [...inline, ...files.map(f => fs.readFileSync(f, 'utf8'))]) {
    // declare only: top-level const/let/class names, so nothing runs
    for (const m of code.matchAll(/^(?:const|let|class)\s+([^;=(]+?)(?:=|;|\s*\{)/gm)) names.push(...m[1].split(',').map(s => s.trim()).filter(s => /^[A-Za-z_$][\w$]*$/.test(s)));
  }
  const seen = new Set(), dup = [];
  for (const n of names) { if (seen.has(n)) dup.push(n); seen.add(n); }
  assert.deepEqual(dup, [], 'declared twice: ' + dup.join(', '));
  assert.ok(ctx);
});
