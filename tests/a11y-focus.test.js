// Screen-reader walk (VoiceOver/TalkBack): every redraw replaces the buttons, so focus must not fall to the top of the page.
// An in-place redraw (keep) gives focus back to the same button; a new screen (go) lands on its title.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const html = (fs.readFileSync(path.join(__dirname, "../index.html"), "utf8") + '\n' + require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'join.js'), 'utf8') /* the sign-up screen moved to ui/join.js (UX 28.12) */);
const line = (re) => { const m = html.match(re); assert.ok(m, "found " + re); return m[0]; };
let n = 0; const t = (name, fn) => { fn(); n++; };

// a tiny element: enough of the DOM for focusKey / refocus / toHead
function el(tag, attrs = {}, parent = null) {
  const e = { tagName: tag, id: attrs.id || "", attrs: { ...attrs }, parentElement: parent, kids: [], disabled: !!attrs.disabled,
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null }, setAttribute(k, v) { this.attrs[k] = v },
    closest(sel) { const k = sel.match(/\[(.+)\]/)[1]; for (let x = this; x; x = x.parentElement) if (x.getAttribute(k) != null) return x; return null },
    focus() { DOC.activeElement = this }, contains(x) { for (; x; x = x.parentElement) if (x === this) return true; return false } };
  if (parent) parent.kids.push(e); return e;
}
const DOC = { activeElement: null, body: { tagName: "BODY" } };
const all = (root) => root.kids.flatMap((k) => [k, ...all(k)]);
const ctx = { document: DOC };
new Function("ctx", `with(ctx){${line(/const FOC=[^\n]*/)}\n${line(/function focusKey\(e\)\{[^\n]*\}/)}\n${line(/function refocus\(el,k,i\)\{[^\n]*\}/)}\n${line(/function toHead\(sc\)\{[^\n]*\}/)}\nctx.focusKey=focusKey;ctx.refocus=refocus;ctx.toHead=toHead}`)(ctx);

function screen(picked) { // two product rows, each with a card button and a pick button, like the builder
  const sc = el("MAIN", { id: "scr" }); sc.querySelectorAll = () => all(sc).filter((e) => e.tagName === "BUTTON" && !e.disabled);
  sc.querySelector = (s) => all(sc).find((e) => s.split(",").includes(e.tagName.toLowerCase())) || null;
  el("H2", {}, sc);
  for (const id of ["c1", "c2"]) { const r = el("DIV", { "data-id": id }, sc); el("BUTTON", { onclick: `openItem('${id}')` }, r); el("BUTTON", { onclick: `choose('${id}')`, "aria-pressed": String(picked === id) }, r); }
  return sc;
}

t("an in-place redraw gives focus back to the button that was tapped", () => {
  const before = screen("c1"), tapped = before.querySelectorAll()[3]; // choose('c2')
  const k = ctx.focusKey(tapped), i = before.querySelectorAll().indexOf(tapped);
  const after = screen("c2"); DOC.activeElement = DOC.body;
  ctx.refocus(after, k, i);
  assert.equal(DOC.activeElement.getAttribute("onclick"), "choose('c2')");
  assert.notEqual(DOC.activeElement, tapped, "the new button, not the old one");
});

t("if that button is gone, focus stays near where it was, not at the top", () => {
  const after = screen("c2"); DOC.activeElement = DOC.body;
  ctx.refocus(after, "x|BUTTON|gone()||", 2);
  assert.equal(DOC.activeElement, after.querySelectorAll()[2]);
});

t("when the title had focus, an in-place redraw puts it back on the title", () => {
  const sc = screen(""); DOC.activeElement = DOC.body;
  ctx.refocus(sc, "|H2||", -1);
  assert.equal(DOC.activeElement.tagName, "H2");
});

t("a new screen lands on its title", () => {
  const sc = screen(""); DOC.activeElement = DOC.body;
  ctx.toHead(sc);
  assert.equal(DOC.activeElement.tagName, "H2");
  assert.equal(DOC.activeElement.getAttribute("tabindex"), "-1");
});

t("a new screen that already put focus on a notice button keeps it", () => {
  const sc = screen(""), b = sc.querySelectorAll()[0]; DOC.activeElement = b;
  ctx.toHead(sc);
  assert.equal(DOC.activeElement, b);
});

t("go and keep use them", () => {
  assert.ok(/function keep\(\)\{[^\n]*if\(had&&!el\.contains\(document\.activeElement\)\)refocus\(el,k,i\)\}/.test(html));
  assert.ok(/function go\(s\)\{[^\n]*const was=S\.scr,fa=document\.activeElement,had=[^\n]*render\(\);const el=\$\('scr'\);if\(s!==was&&had\)toHead\(el\);/.test(html));
});

t("the photo toggles say what they do, without a pressed state that contradicts the changing text", () => {
  const tog = line(/const tog=mode==='toggle'[^\n]*/);
  assert.ok(!/class="ba"[^>]*aria-pressed/.test(tog) && !/class="ba mvb"[^>]*aria-pressed/.test(tog));
  for (const w of ["בלי הציוד: להראות את המקום ריק", "עם הציוד: להחזיר את הציוד להדמיה", "להזיז את הציוד בהדמיה", "סיום הזזה"]) assert.ok(tog.includes(w), w);
});

t("the guest count is read with the + and − buttons (the general list's count sheet, and the guests sheet on the result screen)", () => {
  assert.equal((html.match(/aria-label="אורח אחד (פחות|יותר)" aria-describedby="sgnum"/g) || []).length, 2);
  assert.equal((html.match(/aria-label="אורח אחד (פחות|יותר)" aria-describedby="g2n"/g) || []).length, 2);
  assert.ok(html.includes('<b id="g2n" aria-live="polite">'));
});
console.log(`a11y-focus ok (${n} tests)`);

// Code team review of #343: the sign-up form and the code form swap in place, so focus goes to the new form's field.
{
  const h = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8') + require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'join.js'), 'utf8');
  require('assert').ok(/if\(r\.ok&&r\.d\.verify\|\|r\.d&&r\.d\.error==='wait'\)\{(if\([^)]*\)S\.verifyId=[^;]*;)?S\.verify=v;keep\(\);(if\(!r\.ok\)toast\([^)]*\);)?const c=\$\('code'\);if\(c\)c\.focus\(\{preventScroll:true\}\);return\}/.test(h), 'to the code field after sign-up (also when a code went out a minute ago, net-drop 26.12)');
  require('assert').ok(h.includes(`onclick="fixMail()">לתקן את המייל</button>`) && h.includes("function fixMail(){S.verify=null;keep();const e=$('em');if(e){e.focus({preventScroll:true});"), 'back to the email field (UX 27.12 night: fixMail)');
  console.log('ok a11y focus: sign-up and code forms');
}
