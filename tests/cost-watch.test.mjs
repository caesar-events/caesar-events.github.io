// Run: node tests/cost-watch.test.mjs — the cost watch in the monitor (tools/cost-watch.mjs): which 24-hour counts are over
// the alert lines, and when they are judged (hourly in launch week, once a day after).
import assert from 'node:assert/strict';
import { costDue, costProblems, costLine, LINES } from '../tools/cost-watch.mjs';
let n = 0; const t = (name, f) => { f(); n++; };
const quiet = { pictures: 20, top_customer_pictures: 5, chat_calls: 80, codes_sent: 6, signups: 4, admin_fails: 0, all_events: 300 };

t('a normal day has no problems', () => assert.deepEqual(costProblems(quiet), []));
t('each line alerts just above its default, not at it', () => {
  for (const [k, , d] of LINES) {
    assert.deepEqual(costProblems({ ...quiet, signups: 1000, [k]: d }), [], k + ' at the line');
    const p = costProblems({ ...quiet, signups: 1000, [k]: d + 1 });
    assert.equal(p.length, 1, k); assert.ok(p[0].startsWith(String(d + 1)), p[0]);
  }
});
t('codes to people who never sign up', () => {
  assert.equal(costProblems({ ...quiet, codes_sent: 31, signups: 10 }).length, 1);
  assert.deepEqual(costProblems({ ...quiet, codes_sent: 9, signups: 0 }), [], 'too few to judge');
});
t('env lines override the defaults; an empty or junk value keeps the default', () => {
  assert.equal(costProblems({ ...quiet, pictures: 60 }, { MONITOR_MAX_PICTURES: '50' }).length, 1);
  assert.deepEqual(costProblems({ ...quiet, pictures: 60 }, { MONITOR_MAX_PICTURES: '' }), []);
  assert.deepEqual(costProblems({ ...quiet, pictures: 60 }, { MONITOR_MAX_PICTURES: 'abc' }), []);
});
t('a count that could not be read, or no usage at all, is a problem (the watch is blind)', () => {
  assert.equal(costProblems({ ...quiet, chat_calls: null }).length, 1);
  assert.equal(costProblems(undefined).length, 1);
  assert.match(costLine(undefined), /no usage/); assert.match(costLine(quiet), /20 pictures/);
});
t('due: hourly by default, in the first 15 minutes of the hour only', () => {
  assert.equal(costDue({}, new Date('2027-01-02T10:05:00Z')), true);
  assert.equal(costDue({}, new Date('2027-01-02T10:20:00Z')), false, 'later runs in the same hour do not alert again');
  assert.equal(costDue({ MONITOR_COST_NOW: '1' }, new Date('2027-01-02T10:40:00Z')), true, 'a manual run checks now');
});
t('due: once a day at 18:00 UTC (20:00 Israel) with MONITOR_COST_EVERY_HOURS=24', () => {
  const env = { MONITOR_COST_EVERY_HOURS: '24' };
  assert.equal(costDue(env, new Date('2027-01-08T18:10:00Z')), true);
  for (const h of [0, 6, 12, 17, 19, 23]) assert.equal(costDue(env, new Date(`2027-01-08T${String(h).padStart(2, '0')}:05:00Z`)), false, 'hour ' + h);
  assert.equal(costDue({ MONITOR_COST_EVERY_HOURS: 'x' }, new Date('2027-01-08T03:05:00Z')), true, 'junk falls back to hourly');
});
console.log(`cost-watch: ${n} tests passed`);
