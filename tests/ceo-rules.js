// (30.12) The CEO's ratios as they were before Noam's "לפי מה שצריך ולא אוטומטי": a drinks bar on every event the bar ratio covers and
// one buffet at light food, without the customer asking. rules.json now offers both instead (ratios.bar.ask_only,
// ratios.buffet.light_offer); the tests that pin the ratios' numbers run with this copy, and tests/bars-asked.test.js checks the rule that is on.
module.exports = (R, more) => Object.assign({}, R, more || {}, {
  ratios: Object.assign({}, R.ratios, {
    bar: Object.assign({}, R.ratios.bar, { ask_only: false }),
    buffet: Object.assign({}, R.ratios.buffet, { light_offer: false }),
  }),
});
