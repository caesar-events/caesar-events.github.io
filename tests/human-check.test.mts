// Run: node --experimental-strip-types tests/human-check.test.mts
// The human check on sign-up (security/README.md): the server side (supabase/functions/api/human.ts) and the tool that
// switches the page on and off (tools/human-check-on.mjs). The join path itself is in tests/api-handler.test.mts.
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { humanCheck, SITEVERIFY } from '../supabase/functions/api/human.ts';
import { CF, switchHuman } from '../tools/human-check-on.mjs';

let n = 0;
const t = async (name: string, f: () => Promise<void> | void) => { await f(); n++; };
const origError = console.error; let logged: string[] = [];
console.error = (...a: unknown[]) => { logged.push(a.join(' ')); };
type Call = { url: string; body: any };
const fake = (answer: unknown, status = 200, calls: Call[] = []) => (async (url: string, init: any) => {
  calls.push({ url, body: JSON.parse(init.body) });
  if (answer instanceof Error) throw answer;
  return new Response(JSON.stringify(answer), { status });
}) as unknown as typeof fetch;

await t('off with no secret: no call to Cloudflare, sign-up goes on', async () => {
  const calls: Call[] = [];
  assert.equal(await humanCheck('', undefined, '1.2.3.4', fake({ success: false }, 200, calls)), 'ok');
  assert.equal(calls.length, 0);
});
await t('on: no token, or a silly one, is refused without asking Cloudflare', async () => {
  const calls: Call[] = [];
  for (const tok of [undefined, '', 42, 'x'.repeat(3000)]) assert.equal(await humanCheck('s3cret', tok, '1.2.3.4', fake({ success: true }, 200, calls)), 'no');
  assert.equal(calls.length, 0);
});
await t('on: a solved token passes; the secret, token and caller go to siteverify', async () => {
  const calls: Call[] = [];
  assert.equal(await humanCheck('s3cret', 'tok', '1.2.3.4', fake({ success: true, action: 'join' }, 200, calls)), 'ok');
  assert.equal(calls[0].url, SITEVERIFY);
  assert.deepEqual(calls[0].body, { secret: 's3cret', response: 'tok', remoteip: '1.2.3.4' });
  const c2: Call[] = [];
  await humanCheck('s3cret', 'tok', 'unknown', fake({ success: true }, 200, c2));
  assert.equal('remoteip' in c2[0].body, false, 'no made-up address is sent');
});
await t('on: a failed, reused or expired token is refused, and so is one made for another action', async () => {
  assert.equal(await humanCheck('s', 'tok', '', fake({ success: false, 'error-codes': ['invalid-input-response'] })), 'no');
  assert.equal(await humanCheck('s', 'tok', '', fake({ success: false, 'error-codes': ['timeout-or-duplicate'] })), 'no');
  assert.equal(await humanCheck('s', 'tok', '', fake({ success: true, action: 'login' })), 'no');
});
await t('a fault on our side or Cloudflare\'s lets sign-ups through, and says so in the log', async () => {
  logged = [];
  assert.equal(await humanCheck('s', 'tok', '', fake({ success: false, 'error-codes': ['invalid-input-secret'] })), 'ok');
  assert.equal(await humanCheck('s', 'tok', '', fake({}, 500)), 'ok');
  assert.equal(await humanCheck('s', 'tok', '', fake(new Error('network'))), 'ok');
  assert.equal(logged.length, 3);
  assert.ok(!logged.join(' ').includes('tok') && !logged.join(' ').includes('"s"'), 'no token or secret in the log');
});

const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'hc-')); mkdirSync(join(d, 'security'));
  cpSync('index.html', join(d, 'index.html')); cpSync('security/human-check.js', join(d, 'security/human-check.js')); return d;
};
const csp = (d: string) => {
  const m = readFileSync(join(d, 'index.html'), 'utf8').match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)!;
  return Object.fromEntries(m[1].split(';').map((p) => p.trim().split(/\s+/)).filter((p) => p[0]).map(([k, ...v]) => [k, v]));
};
await t('in git the check is off: no key, and the page allows nothing from Cloudflare', () => {
  assert.match(readFileSync('security/human-check.js', 'utf8'), /var KEYS = \{ live: '', next: '' \};/);
  const d = csp('.');
  assert.ok(!d['script-src'].includes(CF)); assert.deepEqual(d['frame-src'], ["'none'"]);
});
await t('the switch puts the key in and opens script-src and frame-src to Cloudflare only; --off puts both files back exactly', () => {
  const d = tmp(), before = [readFileSync(join(d, 'index.html'), 'utf8'), readFileSync(join(d, 'security/human-check.js'), 'utf8')];
  switchHuman(d, 'live', '0x4AAAAAAAtestKey_live');
  let p = csp(d);
  assert.deepEqual(p['script-src'], ["'self'", "'unsafe-inline'", CF]); assert.deepEqual(p['frame-src'], [CF]);
  assert.match(readFileSync(join(d, 'security/human-check.js'), 'utf8'), /live: '0x4AAAAAAAtestKey_live', next: ''/);
  switchHuman(d, 'next', '0x4AAAAAAAtestKey_next');
  switchHuman(d, 'live', '0x4AAAAAAAtestKey_live'); // twice: Cloudflare is listed once
  p = csp(d);
  assert.equal(p['script-src'].filter((x: string) => x === CF).length, 1);
  assert.match(readFileSync(join(d, 'security/human-check.js'), 'utf8'), /live: '0x4AAAAAAAtestKey_live', next: '0x4AAAAAAAtestKey_next'/);
  switchHuman(d, 'off');
  assert.equal(readFileSync(join(d, 'index.html'), 'utf8'), before[0]);
  assert.equal(readFileSync(join(d, 'security/human-check.js'), 'utf8'), before[1]);
});
await t('the switch refuses something that is not a site key (a quote would break the page)', () => {
  const d = tmp();
  for (const bad of ['', "x'; alert(1)//", 'short']) assert.throws(() => switchHuman(d, 'live', bad));
});
console.error = origError;
console.log(`human check: ${n} passed`);
