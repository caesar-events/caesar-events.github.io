const OUT=process.env.FIVE_OUT||'/tmp/five/';require('fs').mkdirSync(OUT,{recursive:true});
// five orders, offline: chat (script) -> engine -> spec lines -> the page's order body, the spec file and the picture plan
const R=require('path').join(__dirname,'..','..','..')+'/';
const {drive,plain,E}=require(R+'tools/chat-harness.js'),SP=require(R+'spec/spec.js'),V=require(R+'viz/viz.js'),fs=require('fs');
const cat=require(R+'engine/catalog.json'),items=Array.isArray(cat.items)?cat.items:Object.values(cat.items),NAME=Object.fromEntries(items.map(i=>[i.id,i.name]));
const SC=JSON.parse(fs.readFileSync(__dirname+'/sc.json','utf8'));
(async()=>{const out=[];for(const s of SC){const [name,mode,guests,photo,first,ans,extra]=s;const {h,o}=await drive([name,mode,guests,photo,first,ans]);const S=plain(h.ctx.S);
 Object.assign(S,extra||{}); // what the customer fills on the order screen (date when the chat had none, address, area)
 const x=S.pick.x||{},inp={guests:S.guests,date:S.date,event:Object.assign({},S.event,{layout:S.layout||'rows',style:S.style||S.event.style||''}),table:S.pick.table,chair:S.pick.chair,cloth:S.add.cloth?'style':false,tableware:'ask',off:Object.keys(x).filter(k=>x[k]===false),want:Object.keys(x).filter(k=>x[k]===true),mine:[],asked:[],big:S.big||undefined};
 const eo=E.compute(inp),sp=SP.fromEngine(eo,{guests:S.guests,seats:8,layout:S.layout||'',perBar:4,screen:id=>id==='cloth'?{name:'מפה לשולחן',color:'',img:''}:null,nameOf:id=>({tablecloth:'מפה לשולחן','tablecloth-linen':'מפה לשולחן'})[id]||NAME[id]||id});
 const lines=sp.lines.map(l=>({id:l.id,q:l.q,name:l.name,unit:l.unit||undefined,group:l.group||undefined,optional:l.optional||undefined,rule:l.rule||undefined,reason:l.reason,origin:l.origin}));
 const lang=S.event.lang||'he';
 const body={action:'order',session:'five-'+name.replace(/\W+/g,'-'),order:{guests:S.guests,area:S.area,address:S.addr,event_date:S.date,style:S.style,layout:S.layout||undefined,app_notes:S.big?{big:S.big,sample:true}:undefined,note:(S.dateSoft?'התאריך משוער, עוד לא סגרנו יום. ':'')+(S.note||'')||undefined,pay_method:'apple',engine:1,engine_input:inp,assumptions:sp.assumptions,removed:sp.removed,event:S.event,lines}};
 const doc=SP.documentHTML({lang,no:'K-000000',lines:sp.lines.map(l=>({...l,qty:l.q})),guests:S.guests,big:S.big||0,dateText:S.date?S.date.split('-').reverse().map(Number).join('.'):'',address:S.addr,areaName:'',eventType:S.event.kind_said||S.event.kind_name,time:S.event.time,note:body.order.note||'',engine:true,...sp});
 const plan=V.plan({...eo,lines:eo.lines.map(l=>({...l,name:l.name||NAME[l.id]||l.id}))},{layout:S.layout||'',cloth:'לבן',round:S.pick.table==='tb-round',tableware:true,guests:S.guests,imgOf:l=>'https://x/'+l.id+'.jpg',descOf:()=>''});
 out.push({name,lang,S:{guests:S.guests,big:S.big,date:S.date,note:S.note,kind:S.event.kind_name,time:S.event.time},screen:eo.lines.filter(l=>l.qty>0).map(l=>[l.id,l.qty]),spec:sp.lines.map(l=>[l.id,l.q,l.name]),body,doc,plan})}
 fs.writeFileSync(''+OUT+'built.json',JSON.stringify(out));console.log('built',out.length)})().catch(e=>{console.log('ERR',e.stack)});
