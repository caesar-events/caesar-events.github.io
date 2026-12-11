// Run: node --experimental-strip-types tests/verify.test.mts  — rules of the email code (supabase/functions/api/verify.ts).
import assert from 'node:assert/strict';
import { newCode, same, canResend, check, codeEmail, CODE_MINUTES, MAX_TRIES, RESEND_SECONDS } from '../supabase/functions/api/verify.ts';
let n = 0; const t = (name: string, f: () => void) => { f(); n++; console.log('ok', name); };
const now = Date.parse('2026-12-11T15:00:00Z');
const row = (o: any = {}) => ({ email: 'a@b.co', code_hash: 'h1', phone: '0501234567', sent_at: new Date(now - 60000).toISOString(), tries: 0, ...o });

t('codes are 6 digits, leading zeros kept', () => {
  for (let i = 0; i < 2000; i++) assert.match(newCode(), /^\d{6}$/);
  assert.equal(newCode((a) => { a[0] = 7; return a; }), '000007');
});
t('biased high values are drawn again', () => {
  let k = 0; const c = newCode((a) => { a[0] = k++ === 0 ? 0xffffffff : 123456; return a; });
  assert.equal(c, '123456'); assert.equal(k, 2);
});
t('same() compares whole strings only', () => {
  assert.ok(same('abc', 'abc')); assert.ok(!same('abc', 'abd')); assert.ok(!same('abc', 'ab')); assert.ok(!same('', 'a'));
});
t('right code within 10 minutes is ok', () => assert.equal(check(row(), 'h1', now), 'ok'));
t('wrong code counts as a try', () => assert.equal(check(row(), 'h2', now), 'wrong'));
t('after 5 wrong tries even the right code is locked', () => assert.equal(check(row({ tries: MAX_TRIES }), 'h1', now), 'locked'));
t('old code expires', () => assert.equal(check(row({ sent_at: new Date(now - (CODE_MINUTES * 60 + 1) * 1000).toISOString() }), 'h1', now), 'expired'));
t('no code sent = expired', () => assert.equal(check(null, 'h1', now), 'expired'));
t('a new code at most once a minute', () => {
  assert.ok(canResend(null, now));
  assert.ok(!canResend(row({ sent_at: new Date(now - 10000).toISOString() }), now));
  assert.ok(canResend(row({ sent_at: new Date(now - RESEND_SECONDS * 1000).toISOString() }), now));
});
t('code mail is Hebrew and carries the code', () => {
  const m = codeEmail('012345');
  assert.ok(m.subject.includes('012345') && m.html.includes('012345') && m.text.includes('012345'));
  assert.ok(m.html.includes('dir="rtl"'));
});
console.log(n + ' tests passed');
