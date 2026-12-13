// 140 made-up customers through the chat's fixed parts (no server, no model): which questions are asked or filled in,
// what the chat says it understood, the event profile, and the quantity engine's list. The expected results are in
// tools/chat-regression.json. After a deliberate change: node tests/chat-regression.js --update, then read the diff.
// The model's own turns are a fixed stand-in here; the live run (tools/preview/chat-live.html) checks the model.
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const R=path.join(__dirname,'..'),FIX=path.join(R,'tools','chat-regression.json'),UPDATE=process.argv.includes('--update');
const src=['words.js','questions.js','chat.js'].map(f=>fs.readFileSync(path.join(R,'chat',f),'utf8')).join('\n'); // the chat's three files, in the page's order
const E=require(path.join(R,'engine','engine.js'));E.use(require(path.join(R,'engine','rules.json')),require(path.join(R,'engine','catalog.json')));
function run(search,stub){
 const calls=[];const el=()=>({innerHTML:'',classList:{s:new Set(),add(c){this.s.add(c)},remove(c){this.s.delete(c)},contains(c){return this.s.has(c)}},scrollTop:0,scrollHeight:0,value:''});
 const els={sheet:el(),sheetBody:el(),chat:el(),cti:el()};
 const P={'ch-byron':{n:'ביירון'},'ch-napblk':{n:'נפוליאון שחור'},'tb-x':{n:'איקס',q:'rect'},'ch-nap':{n:'נפוליאון'},'tb-oak':{n:'אלון',q:'rect'},'tb-knight':{n:'אבירים',q:'rect'},'tb-round':{n:'עגול',q:'round'},'tb-oval':{n:'אובלי',q:'rect'},'tb-louis-160':{n:'לואי 160',q:'rect'},'tb-louis-120':{n:'לואי 120',q:'rect'}};
const FIX=Date.parse('2026-12-13T10:00:00Z'),T0=Date.now();class FixedDate extends Date{constructor(...a){if(a.length)super(...a);else super(FixedDate.now())}static now(){return FIX+Date.now()-T0}} // a fixed clock (13.12.2026), so the dates in these customers never age out of the two-year window
 const ctx={console,setTimeout:(f)=>setTimeout(f,1),Promise,JSON,Math,Object,Array,String,Number,RegExp,Date:FixedDate,AbortSignal:{timeout:()=>undefined},
  location:{search},matchMedia:()=>({matches:true}),$:id=>els[id],esc:s=>String(s),src:k=>k,toast:t=>calls.push({toast:t}),track:(n,p)=>calls.push({track:n,p}),stash(){},keep(){},analyze(){},
  closeSheet(){els.sheet.classList.remove('open');els.sheetBody.classList.remove('full')},nBar:()=>5,jpegOf:async()=>'x',
  LIVE:true,TICKET:'t.k',SID:'s',MING:10,MAXG:100,LAY:{bar:'אירוע קליל עם שולחנות בר',long:'שולחן אחד ארוך'},P,CHAIRS:['ch-byron','ch-nap','ch-napblk'],TABLES:['tb-oak','tb-knight','tb-round','tb-x','tb-oval','tb-louis-160','tb-louis-120'],EXTRAS:['umb','bar','hibar','sofa','arm','coffee'],
  STYLES:{rustic:{k:['כפרי'],n:'כפרי',chair:'ch-byron',table:'tb-oak',x:{},cloth:false},classic:{k:['קלאסי'],n:'קלאסי',chair:'ch-nap',table:'tb-round',x:{},cloth:true},boho:{k:['בוהו'],n:'בוהו',chair:'ch-byron',table:'tb-oak',x:{},cloth:false},
   business:{k:['עסקי','נקי'],n:'עסקי נקי',chair:'ch-napblk',table:'tb-round',x:{},cloth:true},modern:{k:['מודרני'],n:'מודרני',chair:'ch-napblk',table:'tb-x',x:{},cloth:false}},
  COLORS:{white:1},S:{scr:'home',guests:30,photo:null,pick:{},add:{},col:{},style:'',note:'',layout:''},
  fetch:async(u,o)=>{const body=JSON.parse(o.body);calls.push({u:u.split('/').pop(),finish:!!body.finish,by:(body.turns||[]).map(t=>t.by).join(',')});const r=stub(body);return{ok:!!r,json:async()=>r}}};
 vm.createContext(ctx);vm.runInContext(src+';this.CH=CH;this.answer=answer;this.openChat=openChat;',ctx);
 return {ctx,calls,els};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function idle(c){for(let i=0;i<200;i++){await wait(5);if(!c.ctx.CH.typing&&!c.ctx.CH.busy)return}}
const plain=o=>JSON.parse(JSON.stringify(o));
// the model's stand-in: two questions of its own, then a finish that copies nothing from the customer
const AI=(photo,fin)=>b=>b.size?{ok:true,seated:80,setting:photo}:b.chat&&!b.finish&&b.turns.filter(t=>t.by==='ai').length<2?{ok:true,ask:'שאלה '+(b.turns.filter(t=>t.by==='ai').length+1),options:['שולחנות רגילים','שולחן ארוך אחד']}
 :b.chat?{done:true,chair:'ch-byron',table:'tb-oak',extras:[],cloth:false,layout:'rows',style:'',wish:b.finish?'':'',profile:{},reason:'r',...(fin||{})}:null; // fin: a customer's own finish (table, layout, extras, cloth)

// [name, mode, guests, photo setting ('' = no photo), first sentence, answers by question type, the model's finish (optional)]
// mode: ai = the live chat with the model's stand-in; script = ?chat=script, every server call fails (fallback rules).
const C=[
 ['brit, tapping','ai',40,'','ברית / בריתה',{}],
 ['brit, full sentence','ai',50,'','ברית לבן שלנו בקיץ בבוקר בחצר עם מזנון',{}],
 ['brita indoors winter','ai',30,'','בריתה לבת שלנו',{when:'חורף, ביום',place:'בפנים',food:'הגשה לשולחנות'}],
 ['bat mitzvah evening','ai',80,'','בת מצווה',{when:'קיץ, בערב',place:'גם וגם',food:'מזנון',style:'בוהו שיק'}],
 ['bar mitzvah photo outdoor','ai',60,'outdoor','בר מצווה',{when:'אביב או סתיו, בערב',food:'הגשה לשולחנות',style:'קלאסי'}],
 ['birthday 40, typos','ai',35,'','יומולדת 40 לבעלי',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'רק כיבוד קל'}],
 ['birthday in English','ai',25,'','birthday party in the garden, summer evening, light snacks',{}],
 ['family hosting yard','ai',30,'','אירוח משפחתי בחצר',{when:'אביב או סתיו, ביום',food:'מזנון'}],
 ['family photo indoor','ai',20,'indoor','ארוחה משפחתית',{when:'חורף, בערב',food:'הגשה לשולחנות',style:'קלאסי'}],
 ['company tapping','ai',90,'','אירוע חברה',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',style:'עסקי נקי'}],
 ['company full sentence','ai',70,'','אירוע חברה בקיץ בערב, בחוץ, עם הגשה לשולחנות',{style:'מודרני'}],
 ['company in English','ai',100,'','company party in the garden, summer evening, buffet',{style:'עסקי נקי'}],
 ['team toast','ai',40,'','הרמת כוסית לצוות',{when:'חורף, בערב',place:'בפנים',food:'רק כיבוד קל'}],
 ['small wedding','ai',100,'','חתונה קטנה',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'הגשה לשולחנות',style:'כפרי'}],
 ['henna','ai',70,'','חינה',{when:'אביב או סתיו, בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',style:'בוהו שיק'}],
 ['holiday tap hanukkah','ai',30,'','חג',{holiday:'חנוכה',when:'בערב',place:'בפנים',food:'הגשה לשולחנות'}],
 ['sukkot dinner','ai',40,'','ארוחת חג עם המשפחה',{holiday:'סוכות',when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'הגשה לשולחנות'}],
 ['seder night','ai',25,'','ליל הסדר של פסח',{when:'בערב',place:'בפנים',food:'הגשה לשולחנות',style:'קלאסי'}],
 ['independence roof','ai',50,'','יום העצמאות על הגג',{food:'מזנון'}],
 ['rosh hashana','ai',30,'','חג',{holiday:'ראש השנה',when:'בערב',place:'בפנים',food:'הגשה לשולחנות'}],
 ['mimouna at home','ai',60,'','מימונה בבית עם מזנון',{when:'אביב או סתיו, בערב',style:'כפרי'}],
 ['enlistment party','ai',45,'','מסיבת גיוס לבן שלנו',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'רק כיבוד קל'}],
 ['bachelorette','ai',20,'','מסיבת רווקות',{when:'קיץ, בערב',place:'גם וגם',food:'רק כיבוד קל',style:'בוהו שיק'}],
 ['unknown kind','ai',30,'','חגיגה לסבתא',{when:'חורף, ביום',place:'בפנים',food:'מזנון'}],
 ['birthday in the yard','ai',40,'','יום הולדת בחצר',{when:'קיץ, ביום',food:'מזנון'}],
 ['script brit','script',40,'','ברית',{when:'קיץ, ביום',place:'בחוץ, בחצר או בגינה',food:'מזנון',seating:'כולם סביב שולחנות',style:'כפרי'}],
 ['script mimouna mixed','script',40,'','מימונה',{when:'חורף, בערב',place:'בפנים',food:'מזנון',seating:'חלק יושבים וחלק עומדים',style:'קלאסי'}],
 ['script company standing','script',80,'','אירוע חברה',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'רק כיבוד קל',seating:'קבלת פנים עם מקום לעמידה',style:'עסקי נקי'}],
 ['script sukkot served','script',30,'','חג סוכות',{when:'אביב או סתיו, בערב',place:'בחוץ, בחצר או בגינה',food:'הגשה לשולחנות',style:'קלאסי'}],
 ['script birthday 12','script',12,'','יום הולדת',{when:'קיץ, ביום',place:'בפנים',food:'רק כיבוד קל',seating:'כולם סביב שולחנות',style:'כפרי'}],
 // 20 more (Dec 11; dates carry a far year so the expected list does not age): the 3 messy live scenarios in both modes, more company and holiday cases, dates and free requests
 ['script messy English','script',30,'','birthday party לבת שלי',{when:'summer, בערב',place:'outside in the garden',food:'buffet',seating:'כולם סביב שולחנות',style:'בוהו'}],
 ['script messy typos','script',40,'','בר מיצווה',{when:'בקייץ בבוקר',place:'בחצר',food:'בופיה',seating:'כולם סביב שולחנות',style:'כפרי'}],
 ['script changes mind','script',40,'','אירוח משפחתי',{when:'קיץ, ביום',place:'בחוץ, בחצר או בגינה',food:'מזנון',seating:'כולם סביב שולחנות',style:'כפרי',wish:'בעצם בפנים, לא בחוץ. בעצם יגיעו מאה ועשרים איש'}],
 ['ai messy English','ai',30,'','birthday party לבת שלי',{when:'summer, בערב',place:'outside in the garden',food:'buffet',style:'בוהו'}],
 ['ai messy typos','ai',40,'','בר מיצווה',{when:'בקייץ בבוקר',place:'בחצר',food:'בופיה',style:'כפרי'}],
 ['ai changes mind','ai',40,'','אירוח משפחתי',{when:'קיץ, ביום',place:'בחוץ, בחצר או בגינה',food:'מזנון',style:'כפרי',ai:'בעצם בפנים, לא בחוץ',wish:'בעצם יגיעו מאה ועשרים איש'}],
 ['script company served indoors','script',90,'','אירוע חברה',{when:'חורף, בערב',place:'בפנים',food:'הגשה לשולחנות',seating:'כולם סביב שולחנות',style:'עסקי נקי'}],
 ['company cocktail roof','ai',60,'','ערב חברה, קבלת פנים בערב על הגג',{when:'קיץ, בערב',food:'רק כיבוד קל',style:'מודרני'}],
 ['company with a date','ai',80,'','אירוע חברה ב-15 במאי 2027 בערב בחוץ עם מזנון',{style:'עסקי נקי'}],
 ['december date, says summer','ai',60,'','בר מצווה ב-20 בדצמבר 2027',{when:'בקיץ, בערב',place:'בחוץ, בחצר או בגינה'}], // decision 13.12: checked once, the date stands: heaters, no fans
 ['december date, then says the date was wrong','script',60,'','בר מצווה ב-20 בדצמבר 2027',{when:'בקיץ, בערב',seasonok:'לא, התאריך אחר',place:'בחוץ, בחצר או בגינה'}], // "עוד לא יודעים" at the date: summer, no date, date_off for the engine,
 // round 64: the kinds, seasons and places the set had least of
 ['bachelorette, rare words','ai',25,'','מסיבת רווקה לחברה הכי טובה',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'רק כיבוד קל'}],
 ['bridal shower in English','script',20,'','bridal shower on the roof, summer evening, just drinks and snacks',{}],
 ['before the army','ai',40,'','מסיבה לפני הצבא לבן שלנו',{when:'חורף, בערב',place:'בפנים',food:'מזנון'}],
 ['mimouna night','script',60,'','ערב מופלטות במוצאי פסח',{place:'גם וגם',food:'מזנון'}],
 ['toast at work','ai',50,'','הרמת כוסית לחג במשרד',{when:'אביב או סתיו, ביום',place:'בפנים',food:'רק כיבוד קל'}],
 ['toast, winter morning','script',30,'','הרמת כוס',{when:'חורף, ביום',place:'בפנים',food:'אין אוכל'}],
 ['purim party outdoors','ai',45,'','מסיבת פורים בחצר',{food:'מזנון',style:'בוהו שיק'}],
 ['rosh hashana dinner','script',24,'','ארוחת ראש השנה עם כל המשפחה',{place:'גם וגם',food:'הגשה לשולחנות'}],
 ['winter morning brit, date','ai',35,'','ברית ב-14 בינואר 2028 בבוקר',{place:'בפנים',food:'מזנון'}],
 ['october wedding garden','ai',90,'','חתונה קטנה באוקטובר בגינה',{when:'בערב',food:'הגשה לשולחנות',style:'כפרי'}],
 ['company free request','ai',70,'','אירוע חברה',{when:'אביב או סתיו, בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',style:'עסקי נקי',wish:'שולחן ארוך לכולם, בר משקאות, ותאורה צבעונית'}],
 ['script company cocktail said','script',50,'','אירוע חברה, קוקטייל בערב',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'רק כיבוד קל',style:'מודרני'}],
 ['shavuot morning yard','ai',30,'','חג שבועות בבוקר בחצר',{food:'מזנון',style:'כפרי'}],
 ['purim party','ai',40,'','מסיבת פורים',{when:'בערב',place:'בפנים',food:'רק כיבוד קל',style:'בוהו שיק'}],
 ['independence in English','ai',50,'','independence day bbq on the roof',{food:'מזנון'}],
 ['holiday tap shavuot','ai',25,'','חג',{holiday:'שבועות',when:'ביום',place:'בחוץ, בחצר או בגינה',food:'מזנון'}],
 ['script hanukkah','script',30,'','חנוכה',{when:'בערב',place:'בפנים',food:'הגשה לשולחנות',seating:'כולם סביב שולחנות',style:'קלאסי'}],
 ['script holiday tap pesach','script',24,'','חג',{holiday:'פסח',when:'אביב או סתיו, בערב',place:'בפנים',food:'הגשה לשולחנות',seating:'כולם סביב שולחנות',style:'קלאסי'}],
 ['script reception bat mitzvah','script',70,'','בת מצווה, קבלת פנים בערב',{when:'קיץ, בערב',place:'גם וגם',food:'מזנון',style:'בוהו שיק'}],
 ['brit with a date and request','ai',40,'','ברית ב-3/1/2028 בבוקר בבית',{food:'מזנון',style:'קלאסי',wish:'שולחן אבירים לסנדק, ומאווררים'}],
 ['retirement on the roof','ai',35,'','מסיבת פרישה לאבא שלי בצהריים על הגג',{when:'קיץ, ביום',food:'מזנון',style:'כפרי'}],
 // 30 more (Dec 11, engine): the cases from UX rounds 7 and 8, and every CEO questionnaire rule no customer above reached (see the coverage note in the engine's report)
 ['wedding outdoor evening, style umbrella','ai',90,'','חתונה קטנה',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'הגשה לשולחנות',style:'כפרי'},{extras:['umb']}],
 ['wedding outdoor daytime, umbrella','ai',80,'','חתונה קטנה בצהריים בגינה',{when:'אביב או סתיו, ביום',food:'מזנון',style:'יווני'},{extras:['umb']}],
 ['script kids birthday','script',40,'','יום הולדת לילדים',{when:'קיץ, ביום',place:'בחוץ, בחצר או בגינה',food:'מזנון',seating:'כולם סביב שולחנות',style:'כפרי'}],
 ['kids birthday, age 7','ai',35,'','יום הולדת לבת 7',{when:'קיץ, ביום',place:'בחוץ, בחצר או בגינה',food:'רק כיבוד קל',style:'בוהו שיק'}],
 ['kids party','ai',45,'','מסיבת ילדים בגינה',{when:'אביב או סתיו, ביום',food:'מזנון',style:'כפרי'}],
 ['kids birthday served indoors','ai',40,'','יום הולדת לילד שלנו',{when:'חורף, ביום',place:'בפנים',food:'הגשה לשולחנות',style:'קלאסי'}],
 ['birthday 70, not kids','ai',40,'','יום הולדת 70 לאבא',{when:'אביב או סתיו, בערב',place:'בפנים',food:'מזנון',style:'קלאסי'}],
 ['family meal with the kids','ai',30,'','ארוחה משפחתית עם הילדים',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון'}],
 ['script holiday mixed','script',90,'','חג',{holiday:'סוכות',when:'אביב או סתיו, בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',seating:'חלק יושבים וחלק עומדים',style:'כפרי'}],
 ['script wedding mixed','script',90,'','חתונה קטנה',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',seating:'חלק יושבים וחלק עומדים',style:'בוהו שיק'}],
 ['script bar mitzvah mixed','script',70,'','בר מצווה',{when:'אביב או סתיו, בערב',place:'גם וגם',food:'מזנון',seating:'חלק יושבים וחלק עומדים',style:'יווני'}],
 ['script small mixed','script',25,'','אירוח משפחתי',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'רק כיבוד קל',seating:'חלק יושבים וחלק עומדים',style:'כפרי'}],
 ['wedding grows to 150','ai',100,'','חתונה קטנה',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',style:'כפרי',wish:'בעצם יגיעו מאה וחמישים איש'}],
 ['script company of 300','script',100,'','אירוע חברה',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',seating:'כולם סביב שולחנות',style:'עסקי נקי',wish:'בעצם יגיעו 300 עובדים'}],
 ['script light refreshments indoors','script',40,'','אירוע חברה',{when:'חורף, בערב',place:'בפנים',food:'רק כיבוד קל',seating:'חלק יושבים וחלק עומדים',style:'מודרני'}],
 ['henna light refreshments','ai',60,'','חינה',{when:'קיץ, בערב',place:'גם וגם',food:'רק כיבוד קל',style:'בוהו שיק'}],
 ['brit in the yard in winter','ai',40,'','ברית בחצר',{when:'חורף, ביום',food:'מזנון',style:'כפרי'}],
 ['script bat mitzvah winter outdoors','script',60,'','בת מצווה',{when:'חורף, בערב',place:'בחוץ, בחצר או בגינה',food:'הגשה לשולחנות',style:'קלאסי'}],
 ['hanukkah in the yard','ai',30,'','חג',{holiday:'חנוכה',when:'בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',style:'כפרי'}],
 ['company modern buffet','ai',60,'','אירוע חברה',{when:'אביב או סתיו, בערב',place:'בפנים',food:'מזנון',style:'מודרני'}],
 ['company high tables only','ai',50,'','אירוע חברה, קוקטייל',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'רק כיבוד קל',style:'מודרני'},{layout:'bar',chair:'ch-napblk',table:'tb-x'}],
 ['family one long table','ai',24,'','אירוח משפחתי',{when:'אביב או סתיו, בערב',place:'בפנים',food:'הגשה לשולחנות',style:'כפרי'},{layout:'long'}],
 ['brit knights table','ai',40,'','ברית',{when:'קיץ, ביום',place:'בחוץ, בחצר או בגינה',food:'מזנון',style:'כפרי'},{table:'tb-knight'}],
 ['bat mitzvah oval tables','ai',50,'','בת מצווה',{when:'אביב או סתיו, בערב',place:'בפנים',food:'הגשה לשולחנות',style:'קלאסי'},{table:'tb-oval',chair:'ch-nap'}],
 ['henna louis 160','ai',40,'','חינה',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',style:'בוהו שיק'},{table:'tb-louis-160',chair:'ch-nap'}],
 ['engagement louis 120','ai',36,'','אירוסין',{when:'אביב או סתיו, בערב',place:'בפנים',food:'הגשה לשולחנות',style:'קלאסי'},{table:'tb-louis-120',chair:'ch-nap'}],
 ['family cloths on X tables','ai',40,'','אירוח משפחתי',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',style:'מודרני'},{table:'tb-x',chair:'ch-napblk',cloth:true}],
 ['toast without food','ai',40,'','הרמת כוסית בלי אוכל',{when:'חורף, בערב',place:'בפנים',style:'מודרני'}],
 ['bar mitzvah with a sofa corner','ai',80,'','בר מצווה',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',style:'כפרי'},{extras:['sofa','arm']}],
 ['script enlistment reception','script',60,'','מסיבת גיוס',{when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',seating:'קבלת פנים עם מקום לעמידה',style:'כפרי'}],
 // 20 more (Dec 13, chat): the probe rounds' customers, the fixed ones first, in the words the probes used (no weekday or month without a year, so the list does not age)
 ['probe closed balcony is indoors','script',20,'','ארוחת שישי משפחתית במרפסת סגורה',{when:'חורף בערב',food:'מנות',seating:'כולם סביב שולחנות',style:'קלאסי'}],
 ['probe garden typo','script',30,'','יום הולדת בגנה',{when:'קיץ בערב',food:'מזנון',seating:'כולם סביב שולחנות',style:'כפרי'}],
 ['probe tu bishvat is a holiday','script',25,'','סדר ט"ו בשבט לחברים',{when:'חורף בערב',place:'בפנים',food:'פירות ויין',style:'בוהו'}],
 ['probe lag baomer is a holiday','script',40,'','מדורת ל"ג בעומר בשכונה',{when:'אביב בערב',food:'על האש',style:'כפרי'}],
 ['probe chuppah is a wedding','script',90,'','חופה בחוץ וקבלת פנים באולם',{when:'אביב בערב',food:'מנות',style:'קלאסי'}],
 ['probe covered deck is not a chuppah','script',30,'','יום הולדת ברחבה מחופה',{when:'קיץ בערב',food:'מזנון',style:'כפרי'}],
 ['probe no cloths on knights','ai',40,'','יום הולדת 60 לאמא בחצר',{when:'קיץ בערב',food:'מזנון',style:'כפרי',wish:'בלי מפות'},{table:'tb-knight',cloth:true}],
 ['probe no cloths on round keeps them','ai',50,'','חתונה קטנה בגינה',{when:'קיץ בערב',food:'מנות',style:'קלאסי',wish:'בלי מפות'},{table:'tb-round',chair:'ch-nap',cloth:true}],
 ['probe colour pair wish','script',30,'','יום הולדת לבת 16',{when:'אביב בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',style:'בוהו',wish:'הכל בורוד ולבן'}],
 ['probe not a buffet','script',70,'','בר מצווה, לא מזנון, הגשה לשולחנות',{when:'אביב בערב',place:'בפנים',style:'קלאסי'}],
 ['probe corrects the place','script',30,'','יום הולדת בחצר',{when:'קיץ בערב',food:'מזנון. רגע, בעצם זה בפנים',style:'כפרי'}],
 ['probe corrects the food','script',60,'','בר מצווה',{when:'אביב בערב',place:'בחוץ, בחצר או בגינה',food:'מנות, לא סליחה, מזנון',style:'כפרי'}],
 ['probe guests in words','script',30,'','ברית לשלושים איש',{when:'חורף בבוקר',place:'בפנים',food:'כיבוד קל',style:'קלאסי'}],
 ['probe guests range','script',40,'','יום הולדת ל-30 עד 40 איש בחצר',{when:'קיץ בערב',food:'מזנון',style:'כפרי'}],
 ['probe kids and parents','script',45,'','יום הולדת 7, 30 ילדים ו-15 הורים',{when:'אביב בצהריים',place:'בחוץ, בחצר או בגינה',food:'כיבוד קל',style:'בוהו'}],
 ['probe long story','script',50,'','אנחנו מתכננים לחגוג לאבא שלי 70 בחצר של הבית, יבואו בערך 50 איש, בעיקר משפחה',{when:'סתיו בערב',food:'מזנון',style:'כפרי'}],
 ['probe question back','script',70,'','מה אתם ממליצים לבר מצווה?',{when:'אביב בערב',place:'גם וגם',food:'מזנון',style:'קלאסי'}],
 ['probe meal in a sukkah','script',30,'','ארוחת חג בסוכה',{when:'סתיו בערב',food:'מנות',style:'כפרי'}],
 ['probe capitals in English','script',30,'','BIRTHDAY PARTY IN THE GARDEN',{when:'Summer evening',food:'Buffet',style:'כפרי'}],
 ['probe emoji','script',30,'','יום הולדת 🎉 בחצר',{when:'קיץ בערב',food:'מזנון',style:'כפרי'}],
 // 12 more (Dec 13, chat): messy writing. side: the answer to a question asked again; unsure: the customer never said the season or the place, so the engine may say so
 ['messy heavy typos','script',40,'','יומלדת לבעלי בחצאר',{when:'קייצ בערבב',food:'מיזנון',seating:'כולם סביב שולחנוט',style:'כפרי'}],
 ['messy slang','script',30,'','מסיבה סבבה לחבר\'ה בחצר יאללה',{when:'קיץ בלילה',food:'נשנושים',seating:'רובם עומדים',style:'משהו קליל'}],
 ['messy voice no punctuation','script',50,'','שלום רציתי לשאול על אירוע בר מצווה לבן שלי בקיץ בערב בגינה של הבית עם מזנון בערך חמישים איש',{style:'קלאסי'}],
 ['messy hebrew and english','script',35,'','birthday לאשתי in the garden',{when:'summer בערב',food:'buffet',seating:'כולם יושבים',style:'boho'}],
 ['messy hebrew and english ai','ai',35,'','ברית for my son בחצר',{when:'summer morning',food:'buffet',style:'כפרי'}],
 ['messy dont know twice','script',30,'','יום הולדת',{side:'לא יודע',when:'לא יודע',place:'לא יודע',food:'לא יודע',seating:'לא יודע',style:'לא יודע',wish:'לא יודע',unsure:1}],
 ['messy yes twice','script',30,'','יום הולדת',{side:'כן',when:'כן',place:'כן',food:'כן',seating:'כן',style:'כן',wish:'כן',unsure:1}],
 ['messy question marks twice','script',30,'','יום הולדת',{side:'?',when:'?',place:'?',food:'?',seating:'?',style:'?',wish:'?',unsure:1}],
 ['messy dont know twice ai','ai',30,'','יום הולדת',{side:'לא יודע',when:'לא יודע',place:'לא יודע',food:'לא יודע',style:'לא יודע',ai:'לא יודע',wish:'לא יודע',unsure:1}],
 ['messy idk english','script',30,'','birthday',{side:'idk',when:'idk',place:'idk',food:'idk',seating:'idk',style:'whatever',wish:'no',unsure:1}],
 ['messy kind dont know','script',30,'','לא יודע',{when:'קיץ בערב',place:'בחוץ',food:'מזנון',seating:'כולם יושבים',style:'כפרי'}],
 ['messy short answers','script',30,'','ברית',{when:'קיץ',place:'חוץ',food:'בופה',seating:'יושבים',style:'כפרי',wish:'כן'}],

 // dates (decision 13.12: the date decides the season): each way of writing one gets a sane date, a season, or one calm question
 ['date 20.12','script',30,'','יום הולדת',{when:'20.12 בערב',place:'בפנים'}],
 ['date ה-20 לדצמבר','script',30,'','יום הולדת',{when:'ה-20 לדצמבר, בערב',place:'בפנים'}],
 ['date in words','script',30,'','יום הולדת',{when:'עשרים בדצמבר בערב',place:'בפנים'}],
 ['date month first','script',30,'','יום הולדת',{when:'דצמבר 20 בערב',place:'בפנים'}],
 ['date in english','script',30,'','birthday party',{when:'20th of december, evening',place:'בפנים'}],
 ['date iso','script',30,'','יום הולדת',{when:'2027-06-10 בערב',place:'בחוץ, בחצר או בגינה'}],
 ['date then a time word','script',30,'','יום הולדת',{when:'15.8 בערב',place:'בחוץ, בחצר או בגינה'}],
 ['date next week','script',30,'','יום הולדת',{when:'שבוע הבא בערב',place:'בפנים'}],
 ['date in a month','script',30,'','יום הולדת',{when:'בעוד חודש, בצהריים',place:'בפנים'}],
 ['date at hanukkah','script',30,'','יום הולדת',{when:'בחנוכה, בערב',place:'בפנים'}],
 ['date after the holidays','script',30,'','יום הולדת',{when:['אחרי החגים','באפריל, בערב'],place:'בחוץ, בחצר או בגינה'}],
 ['date hebrew calendar','script',30,'','יום הולדת',{when:'כ"ה בכסלו בערב',place:'בפנים'}],
 ['date tu beav wedding','script',60,'','חתונה קטנה',{when:'בט"ו באב בערב',place:'בחוץ, בחצר או בגינה'}],
 ['date in the past','script',30,'','יום הולדת',{when:['15.3.2025 בערב','15.3.2027 בערב'],place:'בפנים'}],
 ['date past twice','script',30,'','יום הולדת',{when:'ב-15 במרץ 2024 בערב',place:'בפנים'}],
 ['date more than two years ahead','script',30,'','יום הולדת',{when:['20.12.2030','חורף, בערב'],place:'בפנים'}],
 // robustness round 13.12: every event kind, numbers in words, ranges, meals, relative dates, memorials
 ['round w1 meal asked again','script',30,'','חתונה קטנה בחצר, בערך מאה ועשרים איש',{when:'בעוד חודש',food:['ארוחה ישובה','לשולחנות'],style:'לבן ואלגנטי'}],
 ['round m2 number in words','script',30,'','בת מצווה, שלושים וחמש בנות',{when:'אוגוסט ביום',place:'בבית',food:'נשנושים',seating:'רובם עומדים',style:'ורוד וצבעוני'}],
 ['round bd2 bare range','script',30,'','יום הולדת 40 לבעלי, הפתעה, בערך 50-60',{when:'15.3 בערב',place:'גג',food:'בר ונשנושים',seating:'רובם עומדים',style:'שחור זהב'}],
 ['round bd4 saturday noon','script',30,'','יום הולדת 80 לסבתא, כל המשפחה, שמונים איש',{when:'שבת בצהריים',place:'בסלון ובמרפסת',food:['ארוחת צהריים','לשולחנות'],style:'חגיגי'}],
 ['round c4 conference','script',30,'','כנס קטן, מאה ומשהו משתתפים',{when:'2027 באביב',place:'בלובי',food:'קפה ומאפה',seating:'כיסאות בשורות',style:'נקי'}],
 ['round f4 memorial with count','script',30,'','אזכרה לאבא, כ-50 איש',{when:'בעוד שבוע',place:'בבית',food:'כיבוד',seating:'כולם יושבים',style:'צנוע ומכובד'}],
 ['round h2 street','script',30,'','מימונה לשכונה',{when:'מוצאי פסח',place:'ברחוב',food:'מופלטות',seating:'רובם עומדים',style:'מרוקאי'}],
 ['round hol3 doughnuts','script',30,'','מסיבת חנוכה לגן, 30 ילדים ו-30 הורים',{when:'חנוכה אחר הצהריים',place:'בחצר הגן',food:'סופגניות',seating:'חלק יושבים',style:'צבעוני'}],
 ['round x8 ramble count','script',30,'','אז ככה, אנחנו עושים אירוע לסבא שלי שחוזר מחו"ל אחרי שנתיים, הוא אוהב פשוט, נהיה בחצר של הדודה, בערך 45 איש, רובם משפחה, ואולי גם שכנים',{when:'סוף אפריל ערב',food:'מזנון',seating:'רוב יושבים',style:'פשוט'}],
 ['round x9 in ten days','script',30,'','יום הולדת 50 איש',{when:'בעוד 10 ימים',place:'בחוץ',food:'מזנון',seating:'סביב שולחן אחד ארוך',style:'כפרי'}],
];
assert.equal(C.length,150);
(async()=>{
 const got={};
 for(const [name,mode,guests,photo,first,ans,fin] of C){
  const h=run(mode==='ai'?'?live=1&chatfn=advise-next':'?live=1&chat=script',mode==='ai'?AI(photo,fin):()=>null);
  h.ctx.S.guests=guests;h.ctx.S.photo=photo?'blob:p':null;h.ctx.openChat();await idle(h);await wait(20);
  const next=()=>h.ctx.CH.qs[h.ctx.CH.a.length];
  await h.ctx.answer(first);await idle(h);
  const seen={};const pickA=(t,d)=>{const v=ans[t];if(!Array.isArray(v))return v||d;seen[t]=(seen[t]||0)+1;return v[Math.min(seen[t],v.length)-1]}; // a list answers the same question in turn (the second item answers it when it is asked again)
  for(let i=0;i<14&&next();i++){const q=next(),t=q[2];
   const a=t==='wish'?(ans.wish||vm.runInContext('NOSKIP',h.ctx)):t==='ai'?(ans.ai||'שולחנות רגילים'):pickA(t,q[1][0]);
   await h.ctx.answer(a);await idle(h)}
  assert.ok(!next()&&h.ctx.S.event,name+': the chat did not finish');
  const CH=h.ctx.CH,auto=plain(CH.auto),S=h.ctx.S,ev=plain(S.event);
  const path_=CH.qs.map((q,i)=>(auto[i]?'='+q[2]:q[2]));
  const x=S.pick.x||{},o=E.compute({guests:S.guests,event:Object.assign({},S.event,{layout:S.layout||'rows',style:S.style||S.event.style||''}),table:S.pick.table,chair:S.pick.chair,cloth:S.add.cloth?(S.clothMine?true:'style'):false,tableware:'ask',off:Object.keys(x).filter(k=>x[k]===false),want:Object.keys(x).filter(k=>x[k]===true),mine:Object.keys(S.xMine||{})}); // as the page's engineIn()
  const last=h.calls.filter(c=>c.u==='advise-next').pop();
  got[name]={path:path_.join(' '),said:Object.values(auto),
   event:Object.fromEntries(Object.entries(ev).filter(([k,v])=>k!=='answers'&&v!==''&&v!==null&&v!==undefined&&!(Array.isArray(v)&&!v.length))),
   style:S.style||'',pick:[S.pick.chair,S.pick.table].join('+'),
   server:last?last.by:'',
   ...(S.date?{date:S.date}:{}),...(/^date /.test(name)?{chat:Object.values(plain(CH.reply||{})).filter(Boolean)}:{}), // the date customers keep what the chat said back
   ...(S.big?{big:S.big}:{}),...(CH.done?{replies:plain(CH.done)}:{}),
   engine:{type:o.event_type,unknown:o.assumptions.filter(a=>/לא ידוע/.test(a)).length,lines:o.lines.filter(l=>l.qty>0).map(l=>l.id+':'+l.qty).sort(),assume:o.assumptions}};
  if(!ans.unsure)assert.equal(got[name].engine.unknown,0,name+': the engine guessed: '+o.assumptions.join(' | '));
 }
 if(UPDATE||!fs.existsSync(FIX)){fs.writeFileSync(FIX,JSON.stringify(got,null,1)+'\n');console.log('wrote '+path.relative(R,FIX)+' ('+C.length+' customers)');return}
 const want=JSON.parse(fs.readFileSync(FIX,'utf8'));let bad=0;
 for(const k of Object.keys(want))if(!got[k]){console.error('missing customer: '+k);bad++}
 for(const [k,v] of Object.entries(got)){try{assert.deepStrictEqual(v,want[k])}catch(e){bad++;console.error('CHANGED: '+k+'\n  expected '+JSON.stringify(want[k])+'\n  got      '+JSON.stringify(v))}}
 if(bad){console.error('FAIL '+bad+' of '+C.length+' customers differ from tools/chat-regression.json (run with --update if the change is meant)');process.exit(1)}
 console.log('ok '+C.length+' customers match tools/chat-regression.json');
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
