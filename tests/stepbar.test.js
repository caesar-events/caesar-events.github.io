// The thin step bar under the logo: node tests/stepbar.test.js [index.html]
// It hides on screens with no step, and it never goes back: the conversation page is step 2 with the chat open or closed, the fitted event and sign-up step 3.
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,'..','index.html'),'utf8');
const A='const STEPS=',i=html.indexOf(A),j=html.indexOf('\n',html.indexOf('function stepbar(',i));
assert.ok(i>=0&&j>i,'stepbar not found in index.html');
const src=html.slice(i,html.indexOf('\n',j+1));
const kids=[...Array(5)].map(()=>({on:false,classList:{toggle(c,v){this.on=!!v}}}));
const bar={hidden:false,attrs:{},children:kids,setAttribute(k,v){this.attrs[k]=String(v)}};
let open=false,has=true;const S={scr:'home'};
const ctx={S,$:id=>id==='stepbar'&&has?bar:null,chatOpen:()=>open};
vm.createContext(ctx);vm.runInContext('const tu=s=>s;'+src+';this.stepbar=stepbar;',ctx); // tu: the app's translator, Hebrew here
const at=()=>{ctx.stepbar();return bar.hidden?0:+bar.attrs['aria-valuenow']};
assert.equal(at(),0,'no bar on the home screen');assert.equal(bar.hidden,true);
const seen=[];for(const [scr,o,adv] of [['photo'],['guests'],['guests',true],['guests',false,true],['join',false,true],['scan',false,true],['result',false,true],['checkout',false,true]]){S.scr=scr;open=!!o;S.advised=!!adv;seen.push(at())}
assert.deepEqual(seen,[1,2,2,3,3,3,4,5],'the bar only moves forward: '+seen.join(' '));
assert.equal(kids.filter(k=>k.classList.on).length,5,'step 5 lights all five parts');
// sign-up right after the brown button is not a step of its own: the bar starts at the photo, so Continue moves it (UX walk 29.12: sign-up and photo were both 1)
S.scr='join';S.back='start';assert.equal(at(),0,'no bar on the first sign-up');S.scr='photo';S.back=null;assert.equal(at(),1,'the photo is step 1');S.scr='join';S.back='checkout';assert.equal(at(),5,'sign-up just before sending stays step 5');S.back=null;
S.scr='home';assert.equal(at(),0,'and hides again on a screen with no step');
// the conversation's page: closing the chat midway does not move the bar back (it went 3 to 2 on 27.12)
S.scr='guests';S.advised=false;open=true;const withChat=at();open=false;const closed=at();
assert.deepEqual([withChat,closed],[2,2],'the conversation page is step 2 with the chat open and closed: '+withChat+' '+closed);
has=false;S.scr='photo';assert.doesNotThrow(()=>ctx.stepbar(),'a page without the bar does not break');
// With reduced motion the bar jumps: no fill, no gold that arrives late (the .on rules are more specific, so the reduce block names them)
const css=fs.readFileSync(path.join(__dirname,'..','ui','ui.css'),'utf8');
const reduce=[];for(const m of css.matchAll(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{/g)){let d=1,k=m.index+m[0].length;for(;k<css.length&&d;k++){if(css[k]==='{')d++;else if(css[k]==='}')d--}reduce.push(css.slice(m.index,k))}
assert.ok(reduce.some(b=>/\.stepbar i\.on\s*,\s*\.stepbar i\.on::after\s*\{\s*transition:\s*none/.test(b)),'reduced motion turns off the .on step bar transitions');
console.log('ok step bar: hidden with no step, never goes back (the conversation page is 2 with the chat open or closed); still with reduced motion');
