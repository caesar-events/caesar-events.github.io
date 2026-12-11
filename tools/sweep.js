// Checks the engine across every event type, 10-101 guests, seasons and layouts, then against the CEO kits.
// Run: node tools/sweep.js $PWD
const path=process.argv[2];const E=require(path+'/engine/engine.js');const R=require(path+'/engine/rules.json');E.use(R,require(path+'/engine/catalog.json'));
const kinds=Object.keys(R.kind_profile);const conds=[
 {food:'buffet',season:'summer',time:'day',setting:'outdoor'},{food:'served',season:'winter',time:'evening',setting:'outdoor'},
 {food:'light',season:'mid',time:'evening',setting:'indoor'},{food:'none',setting:'both',season:'summer',time:'evening'},{}];
const issues=[];let n=0;
const q=(o,id)=>(o.lines.find(l=>l.id===id)||{qty:0}).qty;
for(const kind of kinds)for(let g=10;g<=101;g+=(g<100?5:1))for(const c of conds)for(const layout of ['rows','long','bar']){
 const o=E.compute({guests:g,event:Object.assign({kind,layout},c)});n++;
 const tag=`${kind} ${g} ${layout} ${JSON.stringify(c)}`;
 for(const l of o.lines){if(!(Number.isInteger(l.qty)&&l.qty>0))issues.push(tag+' bad qty '+l.id);}
 const seats=o.chairs + o.lines.filter(l=>l.rule==='lounge_corner'||l.rule==='lounge_low'||l.rule==='want').reduce((a,l)=>a+(l.id==='sofam'||l.id==='sofa'?3:l.id==='arm'?2:l.id==='pouf'?2:0)*l.qty,0) + q(o,'barstool-cross') + q(o,'hibar')*2;
 if(layout!=='bar'&&seats<g*0.9)issues.push(`${tag} seats ${seats} < 90% of ${g}`);
 if(o.tables*o.per_table<o.seated)issues.push(tag+' tables too few');
 if((g>100)!==o.over_max)issues.push(tag+' over_max wrong');
 if(c.season==='summer'&&q(o,'heater'))issues.push(tag+' heater in summer');
 if(c.season==='winter'&&q(o,'fan'))issues.push(tag+' fan in winter');
 if(c.time==='evening'&&q(o,'umb'))issues.push(tag+' umbrella at evening');
 const buf=o.lines.filter(l=>l.group==='buffet').reduce((a,l)=>a+l.qty,0);
 if(c.food==='none'&&buf)issues.push(tag+' buffet with no food');
}
console.log('cases',n,'issues',issues.length);const seen=new Set();for(const i of issues){const k=i.replace(/ \d+ /,' N ');if(!seen.has(k)){seen.add(k);console.log(i)}}
// kits
for(const [name,k] of Object.entries(R.kits)){if(!k.items)continue;const ev={kind:k.kind,food:name.startsWith('meal')?'served':'buffet',season:'summer',time:'day',setting:'outdoor',style:'כפרי'};
 const o=E.compute({guests:k.guests,event:ev,table:Object.keys(k.items).find(i=>i.startsWith('tb-')),chair:Object.keys(k.items).find(i=>i.startsWith('ch-'))});
 const diff=[];for(const [id,want] of Object.entries(k.items)){const got=q(o,id);if(got!==want)diff.push(`${id} kit ${want} engine ${got}`)}
 const extra=o.lines.filter(l=>!(l.id in k.items)&&!l.optional).map(l=>l.id+':'+l.qty);
 console.log('KIT',name,'| differs:',diff.join(', ')||'none','| engine adds:',extra.join(' '));}
