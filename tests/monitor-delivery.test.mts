// Run: node --experimental-strip-types tests/monitor-delivery.test.mts
// The launch-day monitor (tools/monitor.mjs) on delivery, against a local stand-in for the functions (nothing leaves
// this machine): it alerts on a spec that never arrived, the mail plan's daily limit and a rep mailbox that bounced,
// and stays quiet about failed tries that a later try delivered.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';

let report: Record<string, unknown> = {};
let sweep: Record<string, unknown> = { ok: true, stuck: 0, sent: 0 }, sweeps = 0;
const server = createServer((req, res) => {
  const name = String(req.url).split('?')[0].split('/').pop()!.replace(/-next$/, '');
  res.setHeader('content-type', 'application/json');
  if (req.method === 'GET') return res.end(JSON.stringify({ ok: true, fn: name + '-next', db: true, ms: 3, missing: [], keys: {} }));
  if (req.headers['x-admin-code'] !== 'test-code') { res.statusCode = 401; return res.end('{}'); }
  if (name === 'api') { sweeps++; return res.end(JSON.stringify(sweep)); }
  res.end(JSON.stringify({ ok: true, test: true, hours: 1, specs: 3, last_spec_at: null, client_errors: { count: 0, top: [] }, server_errors: { count: 0, busy: 0, top: [] },
    usage: { pictures: 0, top_customer_pictures: 0, chat_calls: 0, codes_sent: 0, signups: 0, admin_fails: 0, all_events: 0 }, ...report }));
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
const env: Record<string, string> = { PATH: process.env.PATH || '', MONITOR_FUNCTIONS: `http://127.0.0.1:${port}`, ADMIN_CODE: 'test-code' };
const run = () => new Promise<{ code: number; out: string }>((done) =>
  execFile(process.execPath, ['tools/monitor.mjs', 'next'], { cwd: new URL('..', import.meta.url).pathname, env }, (e, out) => done({ code: e ? Number((e as { code?: number }).code) : 0, out: String(out) })));

try {
  // failed tries that the stuck sweep delivered later: no alert, one line
  report = { failed_deliveries: { count: 2, by_channel: { rep_mail: 2 } }, undelivered: { count: 0, by_channel: {}, quota: 0 }, rep_mail_bounces: { checked: 3, bounced: 0, delayed: 0, unknown: 0 } };
  let r = await run();
  assert.equal(r.code, 0, r.out); assert.match(r.out, /2 failed tries, all sent later/); assert.match(r.out, /all healthy/);
  // a spec that never reached the rep, the daily limit, a bounce
  report = { failed_deliveries: { count: 3, by_channel: { rep_mail: 3 } }, undelivered: { count: 1, by_channel: { rep_mail: 1 }, quota: 2 }, rep_mail_bounces: { checked: 5, bounced: 1, delayed: 1, unknown: 0 } };
  r = await run();
  assert.equal(r.code, 1, 'the scheduled run fails, so the alert mail goes out');
  assert.match(r.out, /FAIL specs that never arrived: rep_mail 1/);
  assert.match(r.out, /FAIL the mail plan's sending limit was reached 2x/);
  assert.match(r.out, /FAIL 1 of the last 5 rep mails bounced/);
  assert.match(r.out, /1 rep mail\(s\) delayed/);
  // (24.12) a spec saved but never tried: the run fails and says what to do
  report = { failed_deliveries: { count: 0, by_channel: {} }, undelivered: { count: 0, by_channel: {}, quota: 0 }, never_tried: { count: 2 } };
  r = await run();
  assert.equal(r.code, 1, r.out); assert.match(r.out, /FAIL 2 spec\(s\) saved but never sent to the rep/);
  // an admin from before this change (no undelivered): every failed try still alerts, as before
  report = { failed_deliveries: { count: 1, by_channel: { crm: 1 } } };
  r = await run();
  assert.equal(r.code, 1); assert.match(r.out, /FAIL specs that didn't arrive: crm 1/);
  // Resend down for the bounce lookups: not an alert on its own
  report = { failed_deliveries: { count: 0, by_channel: {} }, undelivered: { count: 0, by_channel: {}, quota: 0 }, rep_mail_bounces: { checked: 0, bounced: 0, delayed: 0, unknown: 5 } };
  r = await run();
  assert.equal(r.code, 0, r.out); assert.match(r.out, /5 rep mail\(s\) not checked for bounces/, 'a check that never ran is named, not shown as clean');
  // the sweep: off unless MONITOR_SWEEP=on; when on, it runs before the report and its result is shown
  assert.equal(sweeps, 0, 'no sweep without MONITOR_SWEEP=on');
  env.MONITOR_SWEEP = 'on'; sweep = { ok: true, stuck: 4, sent: 3 };
  r = await run();
  assert.equal(sweeps, 1); assert.equal(r.code, 0, r.out); assert.match(r.out, /stuck-spec sweep: 3 of 4 stuck spec\(s\) re-sent to the rep \(3 a run\)/);
  sweep = { ok: true, stuck: 0, sent: 0, skipped: 'mail plan limit' };
  r = await run();
  assert.match(r.out, /stuck-spec sweep skipped: mail plan limit/);
  sweep = { error: 'server' };
  r = await run();
  assert.equal(r.code, 1); assert.match(r.out, /FAIL stuck-spec sweep/);
  env.MONITOR_SWEEP = ''; // the code-mail cases below run without the sweep
  // sign-up code mails (api codemail.ts): ours alert, a customer's typo is only shown
  const fine = { failed_deliveries: { count: 0, by_channel: {} }, undelivered: { count: 0, by_channel: {}, quota: 0 } };
  report = { ...fine, code_mail: { count: 4, by_why: { quota: 2, busy: 1, address: 1 } } };
  r = await run();
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL sign-up code mails hit the mail plan's limit 2x/);
  assert.match(r.out, /FAIL sign-up code mails failed 1x after a retry/);
  report = { ...fine, code_mail: { count: 2, by_why: { address: 2 } } };
  r = await run();
  assert.equal(r.code, 0, r.out); assert.match(r.out, /2 sign-up code mail\(s\) refused for the address/);
} finally { server.close(); }
console.log('monitor delivery alerts: 8 cases');
