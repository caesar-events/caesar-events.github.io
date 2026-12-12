// The done screen ("המפרט ששלחתם") shows the same list as the spec screen before sending: tableware as one line.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
const spec = require("../spec/spec.js");
const i = html.indexOf("המפרט ששלחתם");
assert.ok(i > 0, "done screen list found");
const near = html.slice(i, i + 400);
assert.match(near, /CaesarSpec\.forCustomerLines\(o\.spec\.lines\)\.map\(l=>CaesarSpec\.rowHTML\(/);
const lines = [
  { id: "plate", name: "צלחת לבנה", q: 96, group: "tableware", origin: "auto" },
  { id: "fork", name: "מזלג", q: 64, group: "tableware", origin: "auto" },
  { id: "napkin", name: "מפית כותנה", q: 32, group: "tableware", origin: "auto" },
  { id: "table", name: "שולחן", q: 4, group: "tables", origin: "picked" },
];
const out = spec.forCustomerLines(lines);
assert.equal(out.length, 2);
assert.equal(out.filter((l) => l.id === "tableware").length, 1);
assert.equal(spec.qtyText(out.find((l) => l.id === "tableware")), "32 סטים");
const row = spec.rowHTML(out.find((l) => l.id === "tableware"), "");
assert.match(row, /כלי אוכל לאורחים/);
assert.match(row, /32 סטים/);
console.log("done-list: the done screen groups tableware like the spec screen");
