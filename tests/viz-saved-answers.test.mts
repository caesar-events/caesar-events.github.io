// Run: node --experimental-strip-types tests/viz-saved-answers.test.mts   (no network, nothing paid)
// The picture checks read the model's own answers, so a change to how the server reads them can quietly turn a good photo away
// or let a picture of another place through. tools/viz-saved-answers.json keeps the real answers from the paid checks of
// 25-26.12 (text only: no photo or picture). Here they are read again by today's code, and must come out as they did then:
// - the photo check (floor.ts): each of the 13 photos gives the same answer for the same guest count (a selfie and a page
//   are turned away, a small garage is too small for 60, the venues go on);
// - the same-place check (samePlace, by fixed landmarks): the invented venue is "another place" in every run, and the
//   pictures of the real venue are not, apart from the one picture drawn much bigger than the place (24 tables for 12);
// - the seat check's counts (with only the new tables counted) start a second try only where a person sees too few tables.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
await import('../tools/fake-supabase.mts'); // maps the server's jsr: imports to the tests' fake database
(globalThis as any).Deno = { env: { get: () => undefined }, serve: () => {} };
const { readFloor, tooSmall } = await import('../supabase/functions/visualize/floor.ts');
const { samePlace } = await import('../supabase/functions/visualize/index.ts');
const saved = JSON.parse(readFileSync(new URL('../tools/viz-saved-answers.json', import.meta.url), 'utf8'));
let n = 0; const t = (name: string, f: () => void) => { f(); n++; console.log('ok', name); };

t('the photo check reads all 13 saved answers as it did on 25.12', () => {
  assert.equal(saved.photos.length, 13);
  for (const p of saved.photos) {
    const plan = readFloor(JSON.parse(p.answer));
    for (const c of p.cases) {
      const got = !plan ? 'no answer' : tooSmall(plan.size, c.guests) ? 'small' : plan.usable ? '' : plan.why; // as index.ts decides
      assert.equal(got || 'goes on', c.got, `${p.photo} at ${c.guests} guests`);
      assert.ok(c.ok, `${p.photo} at ${c.guests} guests was as hoped`);
    }
  }
});

const verdict = (a: any) => { const v = samePlace(a); return v === true ? 'same' : v === false ? 'other' : v === 'unsure' ? 'unsure' : 'no answer'; };
t('the same-place check reads the 18 saved answers as it did, and catches the invented venue every time', () => {
  for (const s of saved.same_place) assert.equal(verdict(s.answer), s.verdict, `${s.picture} (${s.run})`);
  const invented = saved.same_place.filter((s: any) => s.by_eye === 'other');
  assert.ok(invented.length >= 2 && invented.every((s: any) => verdict(s.answer) === 'other'), 'the picture of a new venue (another pergola, a sculpture) is another place');
  const wrong = saved.same_place.filter((s: any) => verdict(s.answer) !== s.by_eye).map((s: any) => s.picture + ' ' + s.run);
  assert.deepEqual(wrong, ['P3-pro 25.12 landmark check'], 'the one miss: a picture of the venue drawn much bigger (24 tables for 12), which is fair to call another place');
  assert.ok(!saved.same_place.some((s: any) => verdict(s.answer) === 'unsure'), 'no answer was unsure, so no customer paid a second try for one');
});

t('with only the new tables counted, a second try starts only where a person sees too few tables', () => {
  const few = (seen: number, ordered: number) => ordered >= 4 && seen <= ordered - 2 && seen < ordered * 0.8; // index.ts, fewTables
  const counts = saved.same_place.filter((s: any) => s.run === '26.12 with SEAT_NEW' && typeof s.tables === 'number');
  const retry = counts.filter((s: any) => few(s.tables, saved.ordered[s.picture.slice(0, 2)].tables)).map((s: any) => s.picture).sort();
  assert.deepEqual(retry, ['P3-after', 'P4-after'], "P4-after: 2 of 4 round tables, the venue's own furniture kept (a person sees it too); P3-after: 8 of 12, fewer than ordered");
  assert.ok(!retry.includes('P4-rerun') && !retry.includes('P3-rerun'), 'the good pictures of the recheck start no second try');
});
console.log(`viz saved answers: ${n} checks passed`);
