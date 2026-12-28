// The done screen ("המפרט ששלחתם") shows the same list as the spec screen before sending: tableware as one line.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
const spec = require("../spec/spec.js");
const i = html.indexOf("המפרט ששלחתם");
assert.ok(i > 0, "done screen list found");
const near = html.slice(i, i + 1200); // design 29.12: the list sits in the fold "המפרט ששלחתם", after when, where and what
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
assert.match(row, /סט כיבוד קל לסועד/); // plate, fork, napkin and no knife: the light set, named as on the event screen
assert.match(row, /32 סטים/);
for (const ids of [["plate","fork","knife"],["plate","cutlery-set"],["plate","fork"],["cup","napkin"]]) assert.equal(spec.setName(ids.map((id) => ({ id }))), { "plate,fork,knife": "סט כלים לסועד", "plate,cutlery-set": "סט כלים לסועד", "plate,fork": "סט כיבוד קל לסועד", "cup,napkin": "כוסות ומפיות לסועד" }[ids.join()], "the app names the set as the server mail does");
console.log("done-list: the done screen groups tableware like the spec screen");
