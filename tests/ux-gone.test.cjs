// (release 17, UX) a piece Caesar took down after the customer picked it: a grey row "לא זמין יותר" with "להסיר" (and "להחליף" where the
// group has another piece), never counted or sent; a taken-down chair or table model says it went back to the style's own.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync(__dirname+'/../index.html','utf8'),lang=fs.readFileSync(__dirname+'/../chat/lang.js','utf8');
const grab=(start)=>{const i=html.indexOf(start);assert(i>=0,'missing '+start);let d=0,j=i;for(;j<html.length;j++){const c=html[j];if(c==='{')d++;else if(c==='}'){d--;if(d===0)break}}return html.slice(i,j+1)};
const fns=['function appSeat(){','function goneList(){','function goneSeats(){','function goneRm(','function goneSeatOk(','function shopGone(){'].map(grab).join('\n');
const line=s=>{const i=html.indexOf(s);assert(i>=0,'missing '+s);return html.slice(i,html.indexOf('\n',i))};
let opened=null,kept=0;
const ctx={APP_GONE:new Set(['umb','ch-rio']),CAT_GONE:[{id:'site-77',name:'כורסת קטיפה',group:'lounge'},{id:'site-88',name:'פרגולה',group:'custom'}],
  CHAIRS:['ch-byron','ch-zigi'],TABLES:['tb-oak'],EXTRAS:['sofa','pouf'],ADDS:['site-12'],
  P:{umb:{n:'שמשייה',g:'comfort'},'ch-rio':{n:'כיסא ריו'},'ch-byron':{n:'כיסא ביירון'},sofa:{n:'ספה',g:'lounge'},pouf:{n:'פוף',g:'lounge'},'site-12':{n:'ספה לבנה',g:'lounge'}},
  LG:[['lounge'],['comfort'],['custom'],['more']],lgOf:id=>(ctx.P[id]&&ctx.P[id].g)||'more',shNm:id=>ctx.P[id].n,shPic:()=>'<img>',lgGl:g=>'<gl '+g+'>',heL:()=>'',esc:s=>String(s),tu:s=>s,uiAct:(v,n)=>v+' '+n,
  keep:()=>kept++,openCat:(...a)=>{opened=a},S:null};
vm.createContext(ctx);vm.runInContext('const APP_SWAP=[];'+line('const goneCat=')+'\n'+fns+';this.APP_SWAP=APP_SWAP;this.f={goneList,goneSeats,goneRm,goneSeatOk,shopGone}',ctx);
const {f}=ctx;
// a saved event: umbrellas turned on, a velvet armchair and a pergola from Caesar's site, the Rio chair as the chair
ctx.S={pick:{chair:'ch-rio',table:'tb-oak',x:{umb:true,sofa:true}},xMine:{},xWish:{},add:{'site-77':2,'site-88':1,'site-12':1},hq:{}};
const L=f.goneList();
assert.strictEqual(L.map(r=>r.id).join(),'umb,site-77,site-88','only the taken-down pieces, once each, never the chair');
assert.strictEqual(L.find(r=>r.id==='site-77').sim,true,'the lounge has another piece: "להחליף"');
assert.strictEqual(L.find(r=>r.id==='site-88').sim,false,'nothing else in the group: no "להחליף"');
assert.strictEqual(L.find(r=>r.id==='umb').sim,false,'umbrellas: no other comfort piece here');
const h=f.shopGone();
assert(h.includes('לא זמין יותר')&&h.includes('להסיר')&&h.includes('כורסת קטיפה'),'grey rows with the name and "להסיר"');
assert(!/>[+−]</.test(h),'no − or + on a taken-down piece');
assert.strictEqual((h.match(/להחליף/g)||[]).length,2,'"להחליף" once, for the armchair (text and aria-label)');
assert(h.includes('הוריד את הפריטים האלה'),'plural line for more than one');
assert.strictEqual(ctx.S.pick.chair,'ch-byron','the chair model goes back to the first one');
assert(h.includes('הכיסא שבחרתם, כיסא ריו, כבר לא זמין, אז חזרנו לכיסא ביירון'),'and says so in chat\'s words');
// "להחליף" removes the piece and opens its group; "להסיר" only removes it
f.goneRm('site-77','lounge');assert(!('site-77' in ctx.S.add)&&opened[0]==='lounge');
opened=null;f.goneRm('umb');assert(!('umb' in ctx.S.pick.x)&&opened===null);
f.goneSeatOk('chs');assert(!f.goneSeats().length,'"הבנתי" closes the chair line');
assert.strictEqual(f.goneList().length,1);assert(f.shopGone().includes('הוריד את הפריט הזה'),'singular line for one');
// a site chair model that was taken down: the same line, by its last name
ctx.S.pick.chs='site-55';ctx.CAT_GONE.push({id:'site-55',name:'כיסא נפוליאון זהב',group:'seating'});
assert(f.goneSeats()[0].t.includes('כיסא נפוליאון זהב'));f.goneSeatOk('chs',1);assert.strictEqual(ctx.S.pick.chs,'');assert.strictEqual(opened.join(),',chs');
// placed above the cards, and the engine's input is fixed before it counts
assert(html.includes("${shopGone()}<div class=\"shgrid\">"));
assert(html.includes("const appDrop=o=>{if(!APP_GONE.size||!o)return o;if(typeof appSeat==='function'){appSeat();for(const k of['chair','table'])if(APP_GONE.has(o[k]))o[k]=S.pick[k]}"));
// four languages for the new lines
for(const k of['קיסר אירועים הוריד את הפריט הזה מהקטלוג, ולכן הוא לא יישלח במפרט.','קיסר אירועים הוריד את הפריטים האלה מהקטלוג, ולכן הם לא יישלחו במפרט.','לא זמין יותר'])assert(lang.includes("'"+k+"':["),'lang: '+k);
console.log('ux-gone ok');
