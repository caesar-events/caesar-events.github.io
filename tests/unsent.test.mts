// Run: node --experimental-strip-types tests/unsent.test.mts
// (24.12) A spec saved but never tried (the run stopped before any delivery was logged) is counted in the problems
// report (admin/deliveries.ts neverTried) and the monitor alerts on it, so no order is lost without anyone knowing.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { neverTried } from '../supabase/functions/admin/deliveries.ts';
const now = Date.parse('2026-12-24T12:00:00Z'), ago = (m: number) => new Date(now - m * 60e3).toISOString();
const specs = [
  { id: 'a', created_at: ago(30) },     // saved half an hour ago, nothing logged: never tried
  { id: 'b', created_at: ago(30) },     // has a failed row: "undelivered" covers it
  { id: 'c', created_at: ago(3) },      // 3 minutes old: may still be on its way
  { id: 'e', created_at: ago(90) },     // never tried
  { id: 'f', created_at: 'not a date' },
];
assert.deepEqual(neverTried(specs, [{ order_id: 'b' }], now), { count: 2 });
assert.deepEqual(neverTried(specs, [{ order_id: 'b' }], now, 60 * 60e3), { count: 1 }, 'a longer age leaves the younger one');
assert.deepEqual(neverTried(specs, specs.map((s) => ({ order_id: s.id })), now), { count: 0 });
// the wiring: the problems report returns the count and the monitor alerts on it; the stuck sweep is left as it was
const admin = readFileSync(new URL('../supabase/functions/admin/index.ts', import.meta.url), 'utf8');
assert.match(admin, /never = neverTried\(specs/); assert.match(admin, /never_tried: never,/);
const mon = readFileSync(new URL('../tools/monitor.mjs', import.meta.url), 'utf8');
assert.match(mon, /if \(d\.never_tried && d\.never_tried\.count\) fail\(/);
console.log('unsent: 5 checks passed');
