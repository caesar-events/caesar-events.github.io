// Run: node --experimental-strip-types tests/verify.test.mts  — rules of the email code (supabase/functions/api/verify.ts).
import assert from 'node:assert/strict';
import { newCode, same, canResend, check, codeEmail, tryCode, codeCapOk, CODE_MINUTES, MAX_TRIES, RESEND_SECONDS, CODES_PER_EMAIL_HOUR, CODES_PER_DAY, CODES_PER_CALLER_HOUR, CODES_ALL_DAY, phoneAfterCode, mailbox } from '../supabase/functions/api/verify.ts';
let n = 0; const t = async (name: string, f: () => void | Promise<void>) => { await f(); n++; console.log('ok', name); };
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
t('code mail: the code opens the subject (a phone notification cuts the end) and the mail says what to do with it', () => {
  const m = codeEmail('012345');
  assert.ok(m.subject.startsWith('012345 '));
  assert.ok(m.html.includes('הקלידו אותו באפליקציה') && m.text.includes('הקלידו אותו באפליקציה'));
});

// A store that behaves like the database: reads and the conditional update each take a moment, and the update
// changes the row only while tries still equals the number read and is under MAX_TRIES.
const store = (r: any) => {
  const tick = () => new Promise((res) => setTimeout(res, Math.random() * 3));
  return { r, get: async () => { await tick(); return r ? { ...r } : null; },
    claim: async (_e: string, tries: number) => { await tick(); if (!r || r.tries !== tries || r.tries >= MAX_TRIES) return false; r.tries++; return true; } };
};
await t('10 wrong guesses sent at once get at most 5 compares and leave tries at 5', async () => {
  const st = store(row());
  let left = 10, compared = 0;
  while (left > 0) { // a guesser who resends every answer that was "busy"
    const out = await Promise.all(Array.from({ length: left }, () => tryCode(st, 'a@b.co', 'h2', now)));
    compared += out.filter((o) => o.v === 'wrong').length;
    left = out.filter((o) => o.v === 'busy').length;
  }
  assert.equal(st.r.tries, MAX_TRIES); assert.equal(compared, MAX_TRIES);
  assert.equal((await tryCode(st, 'a@b.co', 'h1', now)).v, 'locked');
});
await t('the right code after 2 wrong ones still works and gives the row back', async () => {
  const st = store(row());
  assert.equal((await tryCode(st, 'a@b.co', 'h2', now)).v, 'wrong');
  assert.equal((await tryCode(st, 'a@b.co', 'h2', now)).v, 'wrong');
  const ok = await tryCode(st, 'a@b.co', 'h1', now);
  assert.equal(ok.v, 'ok'); assert.equal(ok.row!.phone, '0501234567');
});
await t('no code or an old code is expired and claims nothing', async () => {
  assert.equal((await tryCode(store(null), 'a@b.co', 'h1', now)).v, 'expired');
  const st = store(row({ sent_at: new Date(now - (CODE_MINUTES * 60 + 1) * 1000).toISOString() }));
  assert.equal((await tryCode(st, 'a@b.co', 'h1', now)).v, 'expired'); assert.equal(st.r.tries, 0);
});
await t('code-send caps: 3 an hour and 6 a day per address, 10 an hour per caller, 400 a day for everyone', () => {
  const ok = { emailHour: 0, emailDay: 0, callerHour: 0, allDay: 0 };
  assert.deepEqual([CODES_PER_EMAIL_HOUR, CODES_PER_DAY, CODES_PER_CALLER_HOUR, CODES_ALL_DAY], [3, 6, 10, 400]);
  assert.equal(codeCapOk(ok), true);
  assert.equal(codeCapOk({ ...ok, emailHour: 2, emailDay: 5, callerHour: 9, allDay: 399 }), true);
  assert.equal(codeCapOk({ ...ok, emailHour: 3, emailDay: 3 }), false);
  assert.equal(codeCapOk({ ...ok, emailDay: 6 }), false);
  assert.equal(codeCapOk({ ...ok, callerHour: 10 }), false);
  assert.equal(codeCapOk({ ...ok, allDay: 400 }), false);
});
t('the phone after a right code: the one sent with the code, else the profile keeps its own (review item 5)', () => {
  assert.equal(phoneAfterCode('054-111 2222', '0529999999', '0503333333'), '0541112222');
  assert.equal(phoneAfterCode(undefined, '0529999999', '0503333333'), '0529999999', 'someone else asked for the code with their number');
  assert.equal(phoneAfterCode('', null, '0503333333'), '0503333333', 'a new profile takes the phone typed with the request');
  assert.equal(phoneAfterCode('12', '0529999999', ''), '0529999999');
  assert.equal(phoneAfterCode(undefined, undefined, undefined), '');
});
t('the per-address caps count one mailbox however it is written (review item 8)', () => {
  assert.equal(mailbox('Dana+1@Example.com'), 'dana@example.com');
  assert.equal(mailbox('dana+2@example.com'), 'dana@example.com');
  assert.equal(mailbox('d.a.n.a+x@gmail.com'), 'dana@gmail.com');
  assert.equal(mailbox('d.ana@googlemail.com'), 'dana@gmail.com');
  assert.equal(mailbox('d.ana@walla.co.il'), 'd.ana@walla.co.il', 'dots count outside Gmail');
  assert.equal(mailbox('+x@example.com'), '+x@example.com');
});
console.log(n + ' tests passed');
{ // 26.12: the code mail in the customer's language; Hebrew when the app sends none or an unknown one
  for (const [L, word, dir] of [['en', 'Your code', 'ltr'], ['ru', 'Ваш код', 'ltr'], ['ar', 'رمزكم', 'rtl']] as const) {
    const m = codeEmail('012345', L);
    assert.ok(m.subject.startsWith('012345'), L + ': the code comes first in the subject');
    assert.ok(m.html.includes(word) && m.text.includes(word) && m.text.includes('012345'), L + ': its own words and the code');
    assert.ok(!/[\u0590-\u05ff]/.test(m.html.replace(/<[^>]*>/g, '')) && !/[\u0590-\u05ff]/.test(m.subject), L + ': no Hebrew left in what the customer reads');
    assert.ok(m.html.includes(`lang="${L}"`) && (dir === 'rtl' ? !m.html.includes('direction:ltr') : m.html.includes('direction:ltr')), L + ': language and direction');
  }
  assert.equal(codeEmail('012345', 'xx').subject, codeEmail('012345').subject, 'an unknown language is Hebrew');
  assert.ok(codeEmail('012345', null).subject.includes('הקוד'), 'no language is Hebrew');
}
