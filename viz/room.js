// Is the list big for the room? (coordinator 26.12, Noam's 35 m² living room.) The page loads this file, with engine's
// engine/floor-sizes.json, only once the server's photo check has measured the free floor, so the first load stays light.
// When the list's furniture, with room to sit and walk around it, would take about all of that floor, the customer reads a line under the picture
// (a quiet line, it blocks nothing), the tables and chairs carry the room note, and the rep gets both rough numbers
// (app_notes.room, supabase/functions/api/lines.ts). The list itself stays by guest count, as the CEO wrote.
(function (root) {
  'use strict';
  // Rough floor the list takes, in m². sizes: {id: {w, d, m2, round?}}, each piece's own top. A dining table gets 60 cm all
  // round for its chairs and the people on them, a high bar table 50 cm for its stools, other big pieces 30 cm to walk past;
  // chairs, stools, cloths and tableware are inside those. A piece the file doesn't have takes a rough size for its kind.
  // An estimate for one quiet line and the rep's note, never a limit on the list.
  const ROUGH = { tables: 7, lounge: 3, bar: 3, buffet: 2, service: 0.3, comfort: 0.3 };
  function footprint(out, sizes) {
    let m2 = 0;
    for (const l of (out && out.lines) || []) {
      const q = +l.qty || 0, rule = String(l.rule || '');
      if (q <= 0 || rule === 'spare_pct' || rule === 'cloth' || /^bar_table\.stools|^tableware/.test(rule) || l.group === 'tableware' || l.group === 'textile') continue;
      const z = sizes && sizes[l.id], dining = /^per_table\./.test(rule), pad = dining ? 1.2 : rule === 'bar_table' ? 1 : 0.6;
      if (z && z.w > 0 && z.d > 0) m2 += q * (z.m2 < 0.3 ? z.m2 : (z.w + pad) * (z.d + pad));
      else if (dining) m2 += q * ROUGH.tables;
      else if (rule === 'bar_table') m2 += q * 2.5;
      else if (l.id === 'umb') continue; // stands over a table or the lounge
      else m2 += q * (l.id === 'coffee' || l.id === 'pouf' ? 0.5 : ROUGH[l.group] || 0);
    }
    return Math.round(m2);
  }
  // footprint already holds the room to sit and walk around each piece, so the list is big for the floor when it needs about all
  // of it (FULL). Half, the first rule, double-counted that room: a wedding of 150 in a 300 m² hall needs about 190 m² and was
  // flagged (viz round 4, 26.12, ten hard rooms: viz/README.md). Noam's 35 m² living room needs about 55 and stays flagged.
  const FULL = 0.9;
  const crowded = (out, floorM2, sizes) => +floorM2 > 0 && footprint(out, sizes) > floorM2 * FULL;
  // for the page: engine's sizes, fetched once (rough sizes until they come, or if they don't), and the m² the list takes when
  // it is big for the floor, else 0
  let SIZES = null;
  const load = () => fetch('engine/floor-sizes.json').then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && typeof j === 'object') SIZES = j; }, () => {});
  const need = (out, floorM2) => (crowded(out, floorM2, SIZES) ? footprint(out, SIZES) : 0);
  const api = { footprint, crowded, load, need, FULL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CaesarRoom = api;
})(typeof window !== 'undefined' ? window : globalThis);
