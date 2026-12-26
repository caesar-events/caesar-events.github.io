// The bottom sheet behaves as a dialog for keyboard and screen-reader users: node tests/sheet-a11y.test.js [index.html]
// Opening it makes the page behind inert, names it and moves focus in; closing gives focus back and hides it again.
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,'..','index.html'),'utf8');
const A='// The sheet is a dialog.',B='let pull=null;';
assert.ok(html.includes(A)&&html.includes(B),'sheet dialog section not found in index.html');
assert.ok(/id="sheet" aria-hidden="true" inert/.test(html),'the closed sheet starts hidden and inert');
assert.ok(/id="sheetBody" role="dialog" aria-modal="true" tabindex="-1"/.test(html),'the sheet body is a modal dialog that can take focus');
const src=html.slice(html.indexOf(A),html.indexOf(B));
let focused=null;const obs=[];
const el=(id,kids)=>{const e={id,inert:false,attrs:{},classes:new Set(),isConnected:true,tabIndex:0,kids:kids||[],
 setAttribute(k,v){this.attrs[k]=String(v)},removeAttribute(k){delete this.attrs[k]},getAttribute(k){return this.attrs[k]},
 classList:null,contains(x){return x===this||this.kids.some(k=>k.contains&&k.contains(x))},focus(){focused=this},
 querySelector(q){return this.kids.find(k=>k.match&&k.match(q))||null},textContent:''};
 e.classList={add:c=>{e.classes.add(c);obs.forEach(o=>o.t===e&&o.f())},remove:c=>{e.classes.delete(c);obs.forEach(o=>o.t===e&&o.f())},contains:c=>e.classes.has(c)};return e};
const opener=el('opener'),top=el('top'),bar=el('stepbar'),scr=el('scr',[opener]),pitch=el('pitch');
const head={match:q=>/h4/.test(q),textContent:' כמה אורחים? '},chatName={match:q=>/data-dlg-name/.test(q),textContent:'קיסר סטודיו'};
const body=el('sheetBody'),sheet=el('sheet',[body]),field=el('bign');body.kids.push(field);
const byQ={'.top':top,'#stepbar':bar,'#scr':scr,'.pitch':pitch},byId={sheet,sheetBody:body,scr};
const ctx={$:id=>byId[id],setTimeout:f=>f(),closeSheet(){sheet.classList.remove('open')},
 document:{get activeElement(){return focused||ctx.document.body},body:{},querySelector:q=>byQ[q]||null,addEventListener(t,f){if(t==='keydown')ctx.key=f}},
 MutationObserver:function(f){this.observe=(t,o)=>{if(o.attributes)obs.push({t,f})}}};
vm.createContext(ctx);vm.runInContext(src,ctx);
// open from a button on the screen
focused=opener;body.kids.push(head);sheet.classList.add('open');
assert.ok(top.inert&&bar.inert&&scr.inert&&pitch.inert,'the page behind the open sheet is inert');
assert.equal(sheet.inert,false);assert.equal(sheet.attrs['aria-hidden'],undefined,'the open sheet is visible to screen readers');
assert.equal(body.attrs['aria-label'],'כמה אורחים?','the dialog is named after its heading');
assert.equal(focused,body,'focus moves into the sheet');
// close: focus goes back to the button that opened it
sheet.classList.remove('open');
assert.ok(!top.inert&&!scr.inert&&!pitch.inert,'the page is active again');
assert.equal(sheet.inert,true);assert.equal(sheet.attrs['aria-hidden'],'true','the closed sheet is hidden from screen readers');
assert.equal(focused,opener,'focus returns to the opener');
// the chat names itself; an opener that already focused a field inside keeps that focus
body.kids.splice(body.kids.indexOf(head),1);body.kids.push(chatName);focused=opener;sheet.classList.add('open');
assert.equal(body.attrs['aria-label'],'קיסר סטודיו','the chat dialog is named "קיסר סטודיו", not "פרטים"');
sheet.classList.remove('open');focused=opener;
body.kids.splice(body.kids.indexOf(chatName),1);ctx.setTimeout=f=>{focused=field;f()};sheet.classList.add('open');
assert.equal(focused,field,'a field the opener focused keeps the focus');
assert.equal(body.attrs['aria-label'],'פרטים','a sheet with no heading is still named');
// Esc closes it; when the screen behind was redrawn, focus starts at the screen
opener.isConnected=false;ctx.key({key:'Escape'});
assert.equal(sheet.classes.has('open'),false,'Esc closes the sheet');
assert.equal(focused,scr,'with the opener gone, focus goes to the screen');assert.equal(scr.tabIndex,-1);
console.log('ok sheet dialog: inert page, name, focus in and back, Esc');
