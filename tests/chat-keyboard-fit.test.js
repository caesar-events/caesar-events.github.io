// The writing field stays above the phone's keyboard and the bar over it (Noam's iPhone, in-app browser, 28.12: the AutoFill
// bar hid half the field). kbFit sizes the chat to the visual viewport whenever a field in the chat has focus and anything
// covers the page, not only a full keyboard (more than 120 px). A small gap with no field in focus, or a pinch zoom, changes nothing.
const assert=require('assert'),vm=require('vm'),{run,idle}=require('../tools/chat-harness.js');
(async()=>{let n=0;
 const props={},sheet={classList:{s:new Set(),add(c){this.s.add(c)},remove(c){this.s.delete(c)},contains(c){return this.s.has(c)},toggle(c,on){on?this.s.add(c):this.s.delete(c)}},style:{setProperty(k,v){props[k]=v},removeProperty(k){delete props[k]}},contains:x=>x===field},field={tagName:'INPUT',scrollIntoView(){this.seen=(this.seen||0)+1}};
 const vv={height:700,offsetTop:0,scale:1,addEventListener(){}},doc={activeElement:null,getElementById:id=>id==='sheet'?sheet:null,addEventListener(){}};
 const h=run('?live=1&chat=script',()=>null,{window:{visualViewport:vv},visualViewport:vv,innerHeight:700,document:doc});
 h.ctx.openChat();await idle(h);const fit=()=>vm.runInContext('kbFit()',h.ctx),kb=()=>sheet.classList.contains('kb');
 vv.height=655;doc.activeElement=field;fit();assert.ok(kb(),'a 45 px bar over a focused field: the chat fits the visible area');assert.equal(props['--vvh'],'655px');assert.ok(field.seen,'and the field is scrolled into view');n++;
 doc.activeElement=null;fit();assert.ok(!kb(),'the same gap with no field in focus (a toolbar) changes nothing');n++;
 vv.height=380;fit();assert.ok(kb(),'a full keyboard fits as before');n++;
 vv.height=300;vv.scale=2;doc.activeElement=field;fit();assert.ok(!kb(),'a pinch zoom is not a keyboard');n++;
 vv.height=700;vv.scale=1;fit();assert.ok(!kb()&&!props['--vvh'],'keyboard closed: back to the full height');n++;
 console.log(`keyboard fit: ${n} checks passed`)})().catch(e=>{console.error('FAIL '+e.message);process.exit(1)});
