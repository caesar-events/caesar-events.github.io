// Privacy item 3: on a shared phone the spec screen shows whose details the spec goes with, and "לא אתם?" forgets them.
const assert = require("node:assert/strict");
globalThis.picGet = globalThis.picGet || (async () => ''); globalThis.picSave = globalThis.picSave || (async () => {}); globalThis.picDrop = globalThis.picDrop || (() => {}); // the phone's picture store (Cache Storage), empty here
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
const pick = (re) => { const m = html.match(re); assert.ok(m, "found " + re); return m[0]; };
const code = [pick(/function dropTicket\(\)\{[^\n]*\}/), pick(/function dropEv\(\)\{[^\n]*\}/), pick(/function dropSent\(\)\{[^\n]*\}/), pick(/function notMe\(\)\{[^\n]*\}/)].join("\n");
const store = { ks_me: '{"u":"a@b.co","p":"050","t":"T"}', ks_ev: '{}', ks_sent: '{}' }, calls = [];
const env = {
  TICKET: "T", BACK: null, SENT: null, S: { user: "a@b.co", mail: "a@b.co", verify: "a@b.co", phone: "050", name: "דנה", back: "" },
  localStorage: { removeItem: (k) => delete store[k] }, sessionStorage: { removeItem: (k) => delete store['tab:' + k] },
  stash: () => calls.push("stash"), go: (s) => calls.push("go:" + s),
};
new Function("env", `with(env){${code}\nnotMe();}`)(env);
assert.equal(env.TICKET, "");
assert.ok(!("ks_sent" in store), "the next person is not told about the previous person's sent spec");
assert.equal(env.S.user, null);
assert.equal(env.S.phone, "");
assert.equal(env.S.name, "");
assert.equal(env.S.mail, "", "the email typed before is not shown to the next person");
assert.equal(env.S.verify, null, "no code screen for the previous person");
assert.equal(store.ks_me, undefined, "the remembered sign-up is gone from this phone");
assert.equal(store.ks_ev, undefined, "the event kept on this phone is gone too (UX round 52)");
assert.equal(env.S.back, "checkout", "after the new sign-up the customer is back on the spec screen");
assert.deepEqual(calls, ["stash", "go:join"]);
// the line on the spec screen: only for a signed-up customer, escaped, and the address and phone read left to right
const line = pick(/\$\{signedUp\(\)&&S\.user\?`<p class="cap who">[^\n]*/);
assert.match(line, /<bdi dir="ltr">\$\{esc\(S\.phone\|\|''\)\}<\/bdi>/);
assert.match(line, /<bdi dir="ltr">\$\{esc\(S\.user\)\}<\/bdi>/);
assert.match(line, /onclick="notMe\(\)">\$\{tu\('לא אתם\? החלפת פרטים'\)\}<\/button>/);
assert.ok(html.indexOf('class="cap who"') < html.indexOf('id="swipe"'), "shown above the send bar");
console.log("not-me: the spec screen shows whose details go with the spec, and \"לא אתם?\" forgets them");
