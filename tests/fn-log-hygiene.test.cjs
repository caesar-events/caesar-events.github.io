// The server functions' own logs (Supabase keeps them, and anyone with dashboard access reads them) carry no raw
// error text: an error can hold a customer's address, a phone number or a link. Every console line passes its error
// through cleanErr (health.ts), which blanks emails, long numbers and web addresses (code team, function audit 13.12).
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', 'supabase', 'functions');
let n = 0;
for (const fn of fs.readdirSync(dir)) {
  const f = path.join(dir, fn, 'index.ts');
  if (!fs.existsSync(f)) continue;
  const src = fs.readFileSync(f, 'utf8');
  for (const [i, line] of src.split('\n').entries()) {
    for (const m of line.matchAll(/console\.(?:error|log|warn)\(([^;]*)/g)) {
      assert.ok(!/String\(e\)/.test(m[1]), `${fn}/index.ts:${i + 1}: raw String(e) in a log line; use cleanErr(e)`);
      assert.ok(!/(?<!cleanErr\()\b\w+\.error\??\.message\b/.test(m[1]), `${fn}/index.ts:${i + 1}: raw .error.message in a log line; use cleanErr(...)`);
      n++;
    }
  }
}
assert.ok(n > 20, 'found the log lines');
console.log(`ok fn-log-hygiene: ${n} log lines checked`);
