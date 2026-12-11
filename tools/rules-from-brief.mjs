// Refresh rules.json from the CEO's questionnaire answers (the `answers` JSON of the brief row labelled "ceo").
// Usage: node tools/rules-from-brief.mjs answers.json [engine/rules.json]
// Only numbers the CEO actually wrote are taken; everything he left empty keeps its current value.
// Prints every change so a person can check it before committing.
import fs from 'node:fs';

const [, , answersPath, rulesPath = new URL('../engine/rules.json', import.meta.url).pathname] = process.argv;
if (!answersPath) { console.error('usage: node tools/rules-from-brief.mjs answers.json [engine/rules.json]'); process.exit(1); }
const A = JSON.parse(fs.readFileSync(answersPath, 'utf8'));
const R = JSON.parse(fs.readFileSync(rulesPath, 'utf8'));
const changes = [];
const kept = R.kit_overrides || {};
const set = (obj, key, val, label) => { if (val == null || Number.isNaN(val)) return; if (label in kept) { if (val !== kept[label]) changes.push(`${label}: kept ${kept[label]} (CEO kits), questionnaire says ${val}`); return; } if (obj[key] !== val) { changes.push(`${label}: ${obj[key]} -> ${val}`); obj[key] = val; } };

// "1 לכל 10 איש" -> 10 ; "1 לכל אירוע" -> 'event' ; "8-10" -> 8 (the lower number, as in his kits: 4 round 1.6 tables for 30) ; "10" -> 10
const perOf = s => { s = String(s || ''); if (/לכל\s*אירוע/.test(s)) return 'event'; const m = s.match(/לכל\s*([\d.]+)/); return m ? +m[1] : null; };
const numOf = s => { const m = String(s || '').match(/(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?/); return m ? +m[1] : null; };

// Questionnaire rows (brief.html, section k, question "ratio")
const ratioRows = { 0: 'buffet', 1: 'bar', 2: 'bin', 7: 'umb', 9: 'reception' };
const kr = A.k_ratio || {};
for (const [i, id] of Object.entries(ratioRows)) {
  const p = perOf(kr[i]); if (p == null) continue;
  if (p === 'event') { set(R.ratios[id], 'per_event', 1, `ratios.${id}.per_event`); delete R.ratios[id].per; }
  else set(R.ratios[id], 'per', p, `ratios.${id}.per`);
}
{ const p = perOf(kr[8]); if (typeof p === 'number') { set(R.ratios.heater, 'per', p, 'ratios.heater.per'); set(R.ratios.fan, 'per', p, 'ratios.fan.per'); } }
{ const p = perOf(kr[4]); if (typeof p === 'number') set(R.bar_table, 'per', p, 'bar_table.per'); }
{ const p = perOf(kr[5]); if (typeof p === 'number') set(R.bar_table, 'stools_per', p, 'bar_table.stools_per'); }
{ const p = perOf(kr[6]); if (typeof p === 'number') set(R.lounge_corner, 'per', p, 'lounge_corner.per'); }
{ const p = perOf(kr[11]); if (typeof p === 'number') set(R.tableware, 'napkin', 1 / p >= 1 ? Math.round(1 / p) : 1, 'tableware.napkin'); }
{ // "2 צלחות לכל סועד 2 מזלגות לכל סועד 1 סכין לכל סועד 2 כוסות לכל סועד"
  const s = String(kr[10] || ''), grab = w => { const m = s.match(new RegExp('(\\d+)\\s*' + w)); return m ? +m[1] : null; };
  // d_dishset lists each plate on its own line (first, main, dessert): take the larger of the two answers
  const setPlates = (String(A.d_dishset || '').match(/צלחת/g) || []).length;
  set(R.tableware, 'plate', Math.max(grab('צלח') || 0, setPlates) || null, 'tableware.plate'); set(R.tableware, 'fork', grab('מזלג'), 'tableware.fork');
  set(R.tableware, 'knife', grab('סכי'), 'tableware.knife'); set(R.tableware, 'cup', grab('כוס'), 'tableware.cup');
}
// Seat % (section b, question "seatpct")
const pctRows = ['full', 'mitzvah', 'company', 'reception', 'home'];
pctRows.forEach((k, i) => set(R.seat_pct, k, numOf((A.b_seatpct || {})[i]), `seat_pct.${k}`));
// Diners per table (section b, question "seats"); rows: 0 round120, 1 round160, 2 round180, 3 rect200/80, 4 rect240/100, 5 giant oak, 6 wild oak, 7 oval
const seatRows = { 1: ['tb-round', 'tb-louis-160'], 0: ['tb-louis-120'], 4: ['tb-x'], 5: ['tb-oak'], 6: ['tb-knight'], 7: ['tb-oval'] };
for (const [i, ids] of Object.entries(seatRows)) { const v = numOf((A.b_seats || {})[i]); for (const id of ids) set(R.per_table, id, v, `per_table.${id}`); }
set(R, 'per_table_default', numOf((A.b_pertable || {})[0]), 'per_table_default');
// Spare
set(R, 'spare_pct', /לא/.test(A.b_spare || '') ? 0 : numOf(A.b_spare), 'spare_pct');

R.version = new Date().toISOString().slice(0, 10) + '-ceo' + (process.env.DONE ? '' : '-partial');
fs.writeFileSync(rulesPath, JSON.stringify(R, null, 2) + '\n');
console.log(changes.length ? changes.join('\n') : 'no number changed');
console.log('Not read automatically (needs a person): event kits (k_kit), tablecloth rules (e_*), what changes the list (k_depends), minimum order (g_min).');
