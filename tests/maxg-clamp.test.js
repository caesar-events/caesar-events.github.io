// Run: node tests/maxg-clamp.test.js   (no dependencies)
// ?maxg= is a test aid for the guest ceiling. Any value outside 10-600, or not a number, falls back to 100 (code review 14.12).
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = html.match(/const VAT=[^;]*MAXG=[^\n]*?\);/);
assert.ok(m, 'MAXG line not found in index.html');
const maxg = q => new Function('location', 'URLSearchParams', m[0] + 'return MAXG;')({ search: q }, URLSearchParams);
const cases = [['', 100], ['?maxg=250', 250], ['?maxg=600', 600], ['?maxg=10', 10], ['?maxg=601', 100], ['?maxg=9', 100],
  ['?maxg=-5', 100], ['?maxg=abc', 100], ['?maxg=1e9', 100], ['?maxg=Infinity', 100], ['?maxg=150.6', 151]];
for (const [q, want] of cases) assert.equal(maxg(q), want, q || '(none)');
console.log(`${cases.length} maxg cases passed`);
