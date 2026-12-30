// (30.12) The CEO's ratios as they were before Noam's "לפי מה שצריך ולא אוטומטי": a drinks bar on every event the bar ratio covers and
// one buffet at light food, without the customer asking. rules.json now offers both instead (ratios.bar.ask_only,
// ratios.buffet.light_offer); the tests that pin the ratios' numbers run with this copy, and tests/bars-asked.test.js checks the rule that is on.
// (30.12) and the CEO's table sizes before Noam's "10 בשולחן תמיד" (rules per_table_all, per_table all 10): the tests that pin the CEO's
// kits and the drawing's seats run with those; tests/ten-a-table.test.mts checks the rule that is on.
const CEO_PER_TABLE = { 'tb-oak': 10, 'tb-knight': 10, 'tb-x': 12, 'tb-oval': 10, 'tb-round': 8, 'tb-louis-160': 8, 'tb-louis-120': 6 };
module.exports = (R, more) => Object.assign({}, R, { per_table: Object.assign({}, R.per_table, CEO_PER_TABLE), per_table_all: undefined, no_model: undefined }, more || {}, {
  ratios: Object.assign({}, R.ratios, {
    bar: Object.assign({}, R.ratios.bar, { ask_only: false }),
    buffet: Object.assign({}, R.ratios.buffet, { light_offer: false }),
  }),
});
