// The retention migration (supabase/migrations/20261213_retention.sql): periods, what it must never touch, who may run it.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sql = fs.readFileSync(path.join(__dirname, "../supabase/migrations/20261213_retention.sql"), "utf8");
const body = sql.split("-- ---- part 1")[1];
assert.ok(body, "part 1 marker");
const code = body.replace(/--[^\n]*/g, "");
assert.match(code, /delete from public\.email_codes where sent_at < now\(\) - interval '1 day'/);
assert.match(code, /delete from public\.spec_deliveries where at < now\(\) - interval '90 days'/);
assert.match(code, /delete from public\.visualizations where at < now\(\) - interval '13 months'/);
assert.match(code, /e\.name in \('order', 'order_next'\)[\s\S]*exists \(select 1 from public\.orders/);
for (const t of ["orders", "profiles", "brief_log", "storage.objects", "auth.users", "products", "admins"])
  assert.ok(!new RegExp("delete from (public\\.)?" + t.replace(".", "\\."), "i").test(code), "must not delete from " + t);
assert.ok(!/\b(drop table|truncate)\b/i.test(code));
assert.match(code, /security definer\s+set search_path = public, pg_temp/);
assert.match(code, /revoke all on function public\.retention_sweep\(\) from public, anon, authenticated/);
assert.match(sql, /NOT RUN YET[^\n]*Noam's yes/);
console.log("retention-sql: 1 file checked");
