// The 100 messy first sentences (tools/walk/messy-100.json, written by the chat team): nothing read wrong, nothing asked twice, no price said, every question back answered.
const {execFileSync}=require('child_process'),path=require('path'),assert=require('assert');
const out=execFileSync(process.execPath,[path.join(__dirname,'..','tools','walk','messy-100.run.js')],{encoding:'utf8'}).trim();
assert.match(out,/^100 messy sentences: 0 read wrong, 0 asked something already said, 0 said a price, 0 questions left unanswered$/,out);
console.log('chat messy 100: '+out);
