const OUT=process.env.FIVE_OUT||'/tmp/five/';require('fs').mkdirSync(OUT,{recursive:true});
const R=require('path').join(__dirname,'..','..','..')+'/',SP=require(R+'spec/spec.js'),fs=require('fs');process.argv[2]='ar';
if(process.argv[2]==='ar'){const html=fs.readFileSync(R+'index.html','utf8'),vm=require('vm');const ctx=vm.createContext({window:{},console,localStorage:{getItem:()=>null}});
 for(const f of ['chat/words.js','chat/lang.js'])vm.runInContext(fs.readFileSync(R+f,'utf8'),ctx);
 const pick=re=>{const m=html.match(re);if(!m)throw new Error('missing '+re);return m[0]};
 vm.runInContext("var TRI={en:0,ru:1,ar:2};const UID=()=>'ar',UIL=()=>'ar';const esc=t=>String(t).replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'})[c]);var uiAsk=1;"+pick(/const uiLn=[^\n]*/)+'\n'+pick(/const UNIT_GLUE=[^\n]*/)+'\n'+pick(/function tu\(s\)\{[^\n]*/)+'\n'+pick(/const tuh=[^\n]*/)+';this.tu=tu;this.uiLn=uiLn;this.tuh=tuh;',ctx);
 const built=JSON.parse(fs.readFileSync(''+OUT+'built.json','utf8')),x=built.find(b=>b.lang==='ar');
 console.log('tu test:',ctx.tu('הבקשה שלכם'),'|',ctx.tu('אורחים'));SP.setLang(ctx.tu,l=>ctx.uiLn(l.id,l.name),ctx.tuh);
 x.doc=SP.documentHTML({lang:'ar',no:'K-000000',lines:x.spec.map(([id,q,name])=>({id,q,qty:q,name,...(x.specFull||{})[id]})),guests:x.S.guests,dateText:x.S.date.split('-').reverse().map(Number).join('.'),address:x.body.order.address,eventType:'יום הולדת',time:'evening',note:x.body.order.note,engine:true});
 SP.setLang(null);fs.writeFileSync(''+OUT+'built.json',JSON.stringify(built));console.log('ar file rebuilt')}
