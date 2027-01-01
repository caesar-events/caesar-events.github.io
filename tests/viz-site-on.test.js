// Noam 1.1 (live, iPhone): "הוספתי חבית יין וזה לא שינה בהדמיה". The page offered the update for a site piece only after the
// server had drawn one (site: true), so the first site piece after a picture never offered it. Every reply now says whether the
// server can draw site pieces (site_on, from SITE_DRAW), and the page keeps it across a reload (S.vSiteOn).
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const srv = fs.readFileSync(path.join(root, 'supabase/functions/visualize/index.ts'), 'utf8');
let n = 0;
assert.equal((srv.match(/\.\.\.\(drawsSite \? \{ site: true \} : \{\}\), site_on: siteOn/g) || []).length, 2, 'both replies (stored and inline) say site_on'); n++;
assert.ok(html.includes("VZ.siteOn=typeof d.site_on==='boolean'?d.site_on:VZ.siteOn===true||d.site===true;S.vSiteOn=VZ.siteOn;if(VZ.siteOn&&VZ.keyAll)key=VZ.keyAll;"), 'the page reads it from every reply'); n++;
assert.ok(html.includes("key=vizKey();VZ.keyAll=vizKey(true);"), 'the request also keeps the key with the site pieces, for a reply that turns it on'); n++;
const src = html.match(/vizKey=on=>JSON\.stringify\([^\n]*?\?void 0:v\);/)[0];
const key = (S, VZ, on) => new Function('S', 'VZ', 'vzSn', 'let vizKey;' + src + 'return vizKey(' + (on === undefined ? '' : on) + ');')(S, VZ, () => 0);
const S0 = () => ({ photo: 'x', guests: 40, pick: { chair: 'c' }, add: {}, col: {}, mv: {}, layout: '' });
const a = S0(), b = S0(); b.add['site-3447'] = true; // the wine barrel
assert.equal(key(a, {}), key(b, {}), 'server cannot draw site pieces: the barrel offers no paid update that changes nothing'); n++;
assert.notEqual(key(a, { siteOn: true }), key(b, { siteOn: true }), 'server can: the first site piece offers the update'); n++;
const c = S0(), d = S0(); c.vSiteOn = d.vSiteOn = true; d.add['site-3447'] = 2;
assert.notEqual(key(c, {}), key(d, {}), 'after a reload, the last reply still counts'); n++;
assert.notEqual(key(a, {}, true), key(b, {}, true), 'vizKey(true) always counts them'); n++;
console.log(`site on: ${n} checks passed`);
