// A piece's name in English, Russian or Arabic never adds a material the Hebrew name the customer reads doesn't have
// (UX 26.12: "Cotton tablecloth" beside "מפה לשולחן"). The Hebrew is the catalog's name, or the screen's for the pieces the
// spec shows by the screen's name (spec.js SAME_AS_SCREEN).
const assert=require('assert'),fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..'),src=fs.readFileSync(path.join(root,'chat','lang.js'),'utf8');
const grab=n=>{const i=src.indexOf('const '+n+'={');assert.ok(i>=0,n);const j=src.indexOf('\n};',i);return vm.runInNewContext('('+src.slice(i+('const '+n+'=').length,j+2)+')')};
const SN=grab('SN'),CN=grab('CN'),cat=JSON.parse(fs.readFileSync(path.join(root,'engine','catalog.json'),'utf8')).items;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),app={};for(const m of html.matchAll(/\b([\w-]+):\{n:'([^']*)'/g))app[m[1]]=m[2];
const SCREEN={tablecloth:'cloth','tablecloth-linen':'cloth'};
const heOf=id=>SCREEN[id]?app[SCREEN[id]]:(cat[id]&&cat[id].name)||app[id]||'';
// a material word in each language, and the Hebrew word that has to be in the name for it
const MAT=[[/cotton|хлоп|قطن/i,/כותנה/],[/linen|(?:^|[^а-яё])лён|льнян|كتان/i,/פשתן/],[/wood|деревян|дерев[оа](?![а-яё])|خشب/i,/עץ|אלון|אגוז|טיק/],[/oak|дуб|بلوط/i,/אלון/],[/teak|(?:^|[^а-яё])тик|ساج/i,/טיק/],
 [/velvet|бархат|مخمل/i,/קטיפה/],[/bouclé|букле|بوكليه/i,/בוקלה/],[/walnut|орех|جوز/i,/אגוז/],[/steel|нерж|ستانلس/i,/נירוסטה/],[/iron|желез|حديد/i,/ברזל/],[/plastic|пласт|بلاستيك/i,/פלסטיק/]];
let n=0;
for(const [id,t] of Object.entries({...SN,...CN})){const he=heOf(id);if(!he)continue;
 for(const [i,L] of [[0,'en'],[1,'ru'],[2,'ar']])for(const [w,h] of MAT)if(w.test(t[i]))assert.ok(h.test(he),`${id} (${L}) "${t[i]}" adds ${w} to "${he}"`);n++}
assert.deepEqual(CN.tablecloth,['Tablecloth','Скатерть','مفرش طاولة'],'the tablecloth is named as the Hebrew is, with no material');
console.log(`chat-piece-names: ok (${n} pieces, no material added in en/ru/ar)`);
