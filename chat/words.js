// Folder chat/: words.js reads what the customer typed (kinds of event, holidays, numbers, dates, season, time, place, food, seating, changes of mind, the parts of a request). No page, no screen.
// A kiddush for a newborn girl is a brita ("קידוש לבת שנולדה"), not a kiddush for a bat mitzvah or for a name like בתיה. Also the brita's name in questions.js.
const KIDDUSH_GIRL=/קידוש\s+(?:ל|לכבוד\s+|ל?הולדת\s+)?ה?(?:בת|תינוקת|נכדה)(?![א-ת])(?![\s-]*מצו)/;
// Caesar's kinds of event, most common first. r: what points to it in a typed answer (checked in this order).
const KINDS=[
 {id:'brit',n:'ברית / בריתה',r:new RegExp(KIDDUSH_GIRL.source+'|'+/ברית|בירית|בירת (?:ל|מילה)|זבד|שמחת בת|קריאת (?:ה)?שם|פדיון (?:ה)?בן|brit|bris|naming ceremony/.source,'i')},
 {id:'henna',n:'חינה',r:/חינה|חינא|henna/i},
 {id:'enlist',n:'מסיבת גיוס',r:/גיוס|מתגייס|שחרור|(?:^|[^א-ת])ו?(?:ל|מה|ב)?ה?צבא(?![א-ת])|army|enlist/i},
 {id:'birthday',n:'יום הולדת',r:/הולדת|הולת|הלדת|יומולדת|יומולת|יומלדט|יומלדת|יומהולדת|יום ההולדת|הולדט|birth ?day|b-?day/i},
 {id:'family',n:'אירוח משפחתי',r:/יום[\s-]+ה?נישואי|anniversary|משפח|אירוח|ארוחת|סעודת|בחצר|family|dinner/i},
 {id:'mitzvah',n:'בר / בת מצווה',r:/מי?צו[ו]?ה|עלי[י]?ה לתורה|mitz?vah?/i},
 {id:'mimouna',n:'מימונה',r:/מימונה|מימונא|מופלט|mimouna/i},
 {id:'bachelorette',n:'מסיבת רווקות',r:/רווק(?:ה|ות|ים)?(?![א-ת])|(?:^|[^א-ת])רוקות|bachelor|bridal\s*shower|(?:hen|stag)\s*(?:party|night|do)/i}, // "מסיבת רווקה" counts; "מפות ירוקות" does not
 {id:'toast',n:'הרמת כוסית',r:/כוסית|(?:הרמת|להרים|נרים)\s+כוס(?:ות)?(?![א-ת])|toast/i}, // "הרמת כוס" is a toast too; "כוס קפה" is not
 {id:'wedding',n:'חתונה קטנה',r:/^(?![^]*(?:יום[\s-]+ה?נישואי|anniversary))[^]*?(?:חתונ|שבע[\s-]+ברכות|חתנוה|חתונא|חתנה|אירוסין|נישואי|wedding|engagement|(?:^|[^א-ת])ו?ש?(?:ב|ל|מה|ה|כ)?חופ[הת](?:$|[^א-ת])|chuppah|huppah)/i},
 {id:'company',n:'אירוע חברה',r:/אירוע חברה|ערב חברה|מסיבת חברה|גיבוש|חברת(?!י)|עובדים|(?:^|[^א-ת])[הלב]?כנס(?:ים)?(?:$|[^א-ת])|השקת|השקה|צוות|company|corporate|office|team|product launch/i},
 {id:'holiday',n:'חג',r:/(^|[\s,.ולבה])חג(ים|י)?($|[\s,.!])|(?:^|[^א-ת])[בלה]{0,2}סוכה(?:$|[^א-ת])|פסח|ראש השנה|סוכות|חנוכה|סדר|עצמאות|שבועות|פורים|holiday|passover|c?hanuk+ah?|rosh hashanah?|sukkot|purim|shavuot|independence|(?:ט["״]?ו|טו)[\s-]*ב?שבט|ל["״]?ג[\s-]*ב?עומר|tu b'?i?shvat|lag b'?a'?omer/i},
];
const KIND_IDS=KINDS.map(k=>k.id);
// Which holiday, when the event is a holiday: the season it falls in fills in the season when the customer did not say it.
const HOLIDAYS=[ // season by the holiday's usual month (decision 13.12; an exact date still wins). mid: the one word for פסח and יום העצמאות, whose April weather varies, so the chat never asks "אביב או סתיו" about them (UX round 17)
 {id:'rosh',n:'ראש השנה',r:/ראש השנה|ראש-השנה|rosh/i,season:'summer'},
 {id:'sukkot',n:'סוכות',r:/סוכות|סוכה|שמחת תורה|sukkot/i,season:'summer'},
 {id:'hanukkah',n:'חנוכה',r:/חנוכה|c?hanuk+ah?/i,season:'winter'},
 {id:'purim',n:'פורים',r:/פורים|purim/i,season:'winter'},
 {id:'pesach',n:'פסח',r:/^(?![^]*(?:(?:ט["״]?ו|טו)[\s-]*ב?שבט|tu b'?i?shvat))[^]*?(?:פסח|ליל הסדר|(^|[^א-ת])סדר([^א-ת]|$)|passover|seder)/i,season:'mid',mid:'אביב'},
 {id:'shavuot',n:'שבועות',r:/שבועות|shavuot/i,season:'summer'},
 {id:'independence',n:'יום העצמאות',r:/עצמאות|independence/i,season:'mid',mid:'אביב'},
 {id:'other',n:'חג אחר',r:/חג אחר|(?:ט["״]?ו|טו)[\s-]*ב?שבט|ל["״]?ג[\s-]*ב?עומר|tu b'?i?shvat|lag b'?a'?omer/i,season:''},
];
const holidayOf=t=>{t=String(t||'');return HOLIDAYS.find(h=>h.n===t)||HOLIDAYS.find(h=>h.r.test(t))||null};
const KIND_MATCH=[...KINDS.filter(k=>k.id!=='family'),...KINDS.filter(k=>k.id==='family')]; // 'a meal in the yard' is family only when nothing more specific is said
const kindOf=t=>{t=String(t||'');return KINDS.find(k=>k.n===t)||KIND_MATCH.find(k=>k.r.test(t))||null};
function styleKeyOf(t){t=String(t||'').toLowerCase();const hit=weak=>Object.keys(STYLES).find(k=>STYLES[k].k.some(w=>(weak||!STYLE_WEAK.includes(w))&&t.includes(w)));return hit(false)||hit(true)||null}
const STYLE_WEAK=['לבן','white']; // a colour alone points to a style (לבן to יווני), but "שחור ולבן, נקי" or "כפרי עם הרבה לבן" names its style in another word, which wins // a style named in words (a function, so styleOf above can use it too)
// The season words alone (no date or month): "קיץ", "חורף", "אביב או סתיו", "חם"
const seasonWord=t=>(t=String(t||'').toLowerCase(),/קיץ|קייץ|קיי?צ(?:$|[^א-ת])|summer/.test(t)&&/חורף|חורפ(?:$|[^א-ת])|winter/.test(t)?'':/קיץ|קייץ|קיי?צ(?:$|[^א-ת])|summer|חופש\s+ה?גדול|(^|[^א-ת])(חם|חמים)([^א-ת]|$)/.test(t)?'summer':/חורף|חורפ(?:$|[^א-ת])|winter|(^|[^א-ת])(קר|קריר)([^א-ת]|$)/.test(t)?'winter':/אביב|סתיו|spring|autumn|\bfall\b/.test(t)?'mid':'');
// Product decision 13.12: a known date decides the season, May to October summer and November to April winter (no spring or autumn from a date)
const monthSeason=m=>{if(!(m>=1&&m<=12))return '';const b=typeof window!=='undefined'&&window.CaesarEngine&&window.CaesarEngine.rules&&window.CaesarEngine.rules.season_by_month,k=b&&Object.keys(b).find(k=>(b[k]||[]).includes(m));return k||(m>=5&&m<=10?'summer':'winter')}; // the engine's rules.season_by_month once loaded, the same months until then
const MONTH_RX=/(?:^|[^א-ת])(?:[בלמו]|של\s+)?-?(ינואר|פברואר|מרץ|מרס|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר)(?![א-ת])|\b(january|february|march|april|june|july|august|september|october|november|december)\b/;
const monthIn=t=>{const x=String(t||'').toLowerCase().match(MONTH_RX);if(!x)return 0;const w=x[1]||x[2];const i=MONTHS.findIndex(r=>new RegExp('^(?:'+r+')$').test(w));return i>=0?i+1:MONTHS_EN.indexOf(w.slice(0,3))+1}; // "בדצמבר" with no day is 12; "מאיפה" is no month
const monthSeasonOf=t=>monthSeason(monthIn(t));
// The other answers, read the same way: a tapped answer always matches, typed words usually do; the AI reads the rest.
// The season: a date or a month first (the decision above), then the season words, then "בעוד חודשיים"
const seasonOf=t=>dateSeason(t)||monthSeasonOf(t)||seasonWord(t)||relSeason(t);
// The customer's own season word against the date they wrote ("חתונת קיץ ב-20 בדצמבר"): the chat asks once. Only plain season words count, not "אוכל חם".
const seasonClash=t=>{const d=dateSeason(t)||monthSeasonOf(t),w=/קיץ|קייץ|summer|חופש\s+ה?גדול/i.test(t)&&!/חורף|winter/i.test(t)?'summer':/חורף|winter/i.test(t)&&!/קיץ|קייץ|summer/i.test(t)?'winter':'';return d&&w&&d!==w?{d,w}:null};
// "בעוד חודשיים", "בשבוע הבא", "מחר": the season counted from today
function relSeason(t,now){t=String(t||'').toLowerCase();const N={'חודש':1,'חודשיים':2,'שלושה חודשים':3,'ארבעה חודשים':4,'חמישה חודשים':5,'חצי שנה':6};
  let m=-1;const a=t.match(/(?:בעוד|עוד|in)\s+(חודשיים|חודש|חצי שנה|(?:שלושה|ארבעה|חמישה) חודשים|(\d{1,2})\s*(?:חודשים|months?)|(?:a|one) month|two months|שבועיים|שבוע|(\d{1,2})\s*(?:שבועות|weeks?)|a week|two weeks|(\d{1,3})\s*(?:ימים|יום|days?))/);
  if(a)m=N[a[1]]!=null?N[a[1]]:a[2]?+a[2]:/two months/.test(a[1])?2:/month/.test(a[1])?1:a[3]?Math.round(+a[3]/4.3):a[4]?Math.round(+a[4]/30):/שבועיים|two weeks/.test(a[1])?0.5:0; // "בעוד 10 ימים" is this month
  else if(/^\s*(?:היום|הערב|today|tonight)(?:\s|$)|מחר|מחרתיים|השבוע|ב?שבוע הבא|next week|בסופ"ש|בסוף השבוע|בשבת הקרובה|בשבת הבאה|השבת הזאת|(?:^|\s)בשבת(?:\s|$)|^\s*שבת\s+(?:בבוקר|בצהריים|אחה"צ|אחר הצהריים|בערב|הקרובה|הבאה|הזאת)|(?:^|\s)ביום שישי(?:\s|$)|(?:^\s*ב?|\sב)יום (?:ראשון|שני|שלישי|רביעי|חמישי|שישי)\s*(?:$|,|\.|בבוקר|בצהריים|אחה"צ|אחר הצהריים|בערב|בלילה|הקרוב|הבא)|החודש|tomorrow|this week|next week|this weekend/.test(t))m=0;else if(/בחודש הבא|next month/.test(t))m=1;
  if(m<0||m>12)return '';const d=now||new Date(),mo=(d.getMonth()+Math.round(m))%12+1;return monthSeason(mo)}
function dateSeason(t){return monthSeason(+(dateIn(t).slice(5,7)||0))} // a typed date: "3/1/2027" is winter, "15 במאי" summer
const timeAt=t=>/ערב|לילה|ארוחת (?:ליל )?שישי|קבלת שבת|שקיעה|evening|night|dinner|sunset/.test(t)?'evening':/בוקר|(?:^|[^א-ת])בבקר(?:$|[^א-ת])|בראנץ|morning|brunch/.test(t)?'morning':/יום(?![\s-]+ה?(?:הולדת|נישואין|כיפור|עצמאות|ירושלים|שואה|זיכרון|זכרון|גיבוש|כיף|עיון))|צהר|noon|afternoon|lunch|\bday\b/.test(t)?'day':hourTime(t);
function hourTime(t){const ap=String(t).match(/(?:^|[^\d:])(\d{1,2})(?::[0-5]\d)?\s*([ap])\.?m\b\.?/i);if(ap){let h=+ap[1]%12;if(/p/i.test(ap[2]))h+=12;return h<5||+ap[1]>12?'':h>=16?'evening':h<11?'morning':'day'} // "at 8pm", "10:30 PM", "9 am"
  const m=String(t).match(/(?:^|[^\d:])(\d{1,2}):(00|15|30|45)(?![\d:])|בשעה\s*(\d{1,2})(?![\d.:/])/);if(!m)return '';const h=+(m[1]||m[3]);return h>23||h<5||(m[3]&&h<=12)?'':h>=16?'evening':h<11?'morning':'day'} // "ב-20:00", "מ-17:00 עד 22:00": the first hour says the time of day
// "ערב גיבוש" / "ערב חברה" names the event, not the hour: when another time word is there ("ערב גיבוש בצהריים"), that one decides (UX round 13).
const EVE_NAME=/ערב[ -](?:גיבוש|חברה|צוות|עובדים|הוקרה|נשים|רווקות|רווקים|שירה|פתיחה|השקה|התרמה|מחזור|בוגרים|חברים|כיף)/g;
const timeOf=t=>{t=String(t||'').toLowerCase().replace(/(?:^|[^א-ת])[בו]?(?:מוצאי|מוצ["״']?ש|ליל)(?=\s|$)/g,' בערב'); // "במוצאי שבת", "מוצ\"ש", "בליל שישי" are evenings
 const u=t.replace(EVE_NAME,' ');if(u===t)return timeAt(t);
 return /לילה|בערב|שקיעה|evening|night|dinner|sunset/.test(u)?'evening':/בוקר|בראנץ|morning|brunch/.test(u)?'morning':/צהר|noon|afternoon|lunch|במהלך היום|באמצע היום/.test(u)?'day':timeAt(t)}; // a bare "ביום שישי" is a day of the week, so it doesn't count here
// Short outdoor words only as whole words, so "חוגגים" (גג), "חופה" (חוף), "טבעי" (טבע) don't read as outdoors.
const OUT_WORD=/(?:^|[^א-ת])(?!ו?מטבע(?:$|[^א-ת]))(?:[ובלהמש]{1,3}|על ה?|ליד ה?)?(?:גג|גגות|חוף|חופים|טבע|יער)(?:$|[^א-ת])/;
const settingOf=t=>(t=String(t||'').toLowerCase().replace(/קבלת[- ]פנים/g,' ').replace(/מרפסת(?:\s+ה?(?:שמש|סלון))?\s+ה?(?:סגורה|מקורה וסגורה)|(?:closed|enclosed)\s+(?:balcony|terrace|porch)/g,' פנים '),/גם וגם|שניהם|\bboth\b/.test(t)||((/חוץ|חוצ|חצר|גינה|(?:^|[^א-ת])(?:ו?ב|ל|ו)?גנה(?:$|[^א-ת])|מרפסת|דשא|פרגולה|outside|outdoor|garden|yard|balcony|terrace/.test(t)||OUT_WORD.test(t))&&/פנים|פניים|פנימ(?:$|[^א-ת])|סלון|אולם|אולמ(?:$|[^א-ת])|inside|indoor|\bhall\b/.test(t))?'both':(/חוץ|חוצ(?:$|[^א-ת])|חצר|גינה|(?:^|[^א-ת])(?:ו?ב|ל|ו)?גנה(?:$|[^א-ת])|דשא|מרפסת|רחבה|פארק|שדה|פרגולה|בריכה|אוהל|גן אירועים|שטח פתוח|מקום פתוח|אוויר הפתוח|אוויר פתוח|outside|outdoor|garden|yard|roof|balcony|terrace|רחוב|beach|street|\btents?\b|\bparks?\b/.test(t)||OUT_WORD.test(t))?'outdoor':/פנים|פניים|פנימ(?:$|[^א-ת])|סלון|אולם|אולמ(?:$|[^א-ת])|בבית|סגור|מסעדה|מועדון|משרד|בית קפה|לובי|lobby|inside|indoor|\bhall\b|living room/.test(t)?'indoor':'');
const foodOf=t=>(t=String(t||'').toLowerCase(),/no food|בלי אוכל|אין אוכל|לא מגישים|בלי כיבוד/.test(t)&&!/(?:רק|אבל|only|just|but)\s+(?:\S+\s+){0,2}\S*(?:מזנו|בופה|buffet|כיבוד|עוגה|נשנוש|snack|finger)/.test(t)?'none':/מזנו|מיזנון|בופה|בופיה|בופֶה|עמדות|דוכנ|על האש|מנגל|כל אחד מביא|כל אחת מביאה|potluck|ברביקיו|פוד ?טראק|מגשי(?:ם)?(?![^,.]{0,6}שולחנ)|platters?\b(?! (?:to|at|on) the tables)|בראנץ|brunch|משאית אוכל|שירות עצמי|לוקח(?:ים)? לבד|לוקחים לעצמם|עמדת|שף(?![^,.]{0,15}(?:לשולחן|לשולחנות))|פיצ(?:ה|ות)|סושי|(?:המבורגר|גריל|שיפוד|נקניקי|טאקו|ברגר|burgers?|tacos?|hot ?dogs?|skewers?)(?![^,.]{0,15}(?:לשולחן|לשולחנות|to the tables))|self[- ]?serv|pizza|sushi|buffet|stations|bbq|barbecue|grill|food ?trucks?/.test(t)?'buffet':/הגשה|מוגש|לשולחנות|לשולחן|מנות|צלחות|מלצר|served|plated|waiter|family[- ]style|(?:to|on) the tables/.test(t)?'served':/כיבוד|(^|[^א-ת])קל([^א-ת]|$)|עוגה|עוגות|קינוח|מתוקים|פינגר|נשנוש|חטיפ|מאפ|סופגני|עוגיות|קפה|finger|snack|pastr|cookies|coffee|light food|light bites/.test(t)?'light':'');
// Numbers as customers type them: digits, or words ("מאה ועשרים", "שלושים וחמש", "a hundred and twenty").
const NUMW={אחד:1,אחת:1,שניים:2,שתיים:2,שני:2,שתי:2,שלוש:3,שלושה:3,ארבע:4,ארבעה:4,חמש:5,חמישה:5,שש:6,שישה:6,שבע:7,שבעה:7,שמונה:8,תשע:9,תשעה:9,עשר:10,עשרה:10,
 עשרים:20,שלושים:30,ארבעים:40,חמישים:50,שישים:60,שבעים:70,שמונים:80,תשעים:90,מאה:100,מאתיים:200,תריסר:12,
 one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,fifteen:15,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90,hundred:100,dozen:12};
function numOf(t){t=String(t||'').toLowerCase();const d=t.match(/\d{1,4}/);if(d)return +d[0];
 let n=0,last=0,any=false;for(let w of t.split(/[^a-zא-ת]+/)){if(w.length>2&&/^[ולב]/.test(w)&&NUMW[w.slice(1)]!=null)w=w.slice(1);
  if(w==='מאות'||(w==='hundred'&&last&&last<10)){n+=last*99;last=0;continue}const v=NUMW[w];if(v==null){if(any&&w!=='and'&&w!=='a'&&w!=='')break;continue}any=true;n+=v;last=v}
 return any?n:0}
// The customer may change their mind later in the chat ("בעצם בפנים, לא בחוץ"): the latest such answer wins.
const CHANGE=/בעצם|שינוי|שיניתי|התחרטתי|במקום|תיקון|טעיתי|התבלבלתי|התכוונתי|actually|instead|changed|change of plans|i meant/i;
const unsaid=t=>String(t||'').replace(/(^|[^א-ת])ו?לא\s+[^\s,.]+/g,' ').replace(/(^|[^א-ת])במקום\s+[^\s,.]+|\b(not|instead of)\s+\S+/gi,' '); // "לא בחוץ" and "במקום מזנון" say nothing for outdoors or a buffet
const KIND_SWITCH=['brit','henna','birthday','mitzvah','mimouna','bachelorette','wedding']; // kinds a later "בעצם…" may switch to (words like סדר or צוות mean other things there)
// A date the customer typed in the chat, as YYYY-MM-DD, from today on ("15 במאי" is this May, or next May once it has passed). '' if none.
const MONTHS=['ינואר','פברואר','מרץ|מרס','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'],MONTHS_EN=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
function dateParts(t){t=String(t||'').toLowerCase();let d=0,m=0,y=0,x; // the day, month and (typed) year of a date in the text, or null
  const mi=w=>{const i=MONTHS.findIndex(r=>new RegExp('^(?:'+r+')').test(w));return i>=0?i+1:MONTHS_EN.indexOf(w.slice(0,3))+1};
  if((x=t.match(/(?:^|[^\d.\/])(\d{1,2})(?:st|nd|rd|th)?\s*(?:ב|ל|of\s+|of\s+the\s+)?-?\s*(ינואר|פברואר|מרץ|מרס|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר|jan\w*|feb\w*|mar\w*|apr\w*|may|jun\w*|jul\w*|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*)(?:\s*,?\s*(20\d\d))?/))){d=+x[1];m=mi(x[2]);y=+x[3]||0}
  else if((x=t.match(/(?:^|[^\d.\/])(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|20\d\d))?(?![\d\/.])/))||(x=t.match(/(?:^|[^\d.\/])(\d{1,2})\.(\d{1,2})\.(\d{2}|20\d\d)(?![\d.])/))){d=+x[1];m=+x[2];y=x[3]?+(x[3].length===2?'20'+x[3]:x[3]):0} // numbers only with a slash or with a year: "2.2" in "שולחן 2.2 מטר" is no date
  else if((x=t.match(/(?:^|[^א-ת\d.\/])(?:ב|בתאריך|לתאריך)\s*-?\s*(\d{1,2})\.(\d{1,2})(?![\d.])(?!\s*(?:מטר|מ['׳]|ס["״]מ|ק["״]מ|קילומטר|קמ(?![א-ת])|שעות|שעה|בערב|בבוקר|בצהריים|בלילה|m\b|cm\b|km\b|am\b|pm\b))/))&&+x[2]>=1&&+x[2]<=12){d=+x[1];m=+x[2]} // "חתונה ב-15.8": a day and a month after ב-
  else if((x=t.match(/^\s*(\d{1,2})\.(\d{1,2})\s*$/))&&+x[1]<=31&&+x[2]>=1&&+x[2]<=12){d=+x[1];m=+x[2]} // the whole answer is "15.3": a date
  else if((x=t.match(DATE_WORDS))){d=numOf(x[1]);m=mi(x[2]);y=+x[3]||0} // "בעשרים ושניים ביוני", "שמונה עשר ביולי"
  else if((x=t.match(/(?:^|[^\d.\/])(\d{1,2})\.(1[0-2]|0?[1-9])(?![\d.])\s*,?\s*(?:בערב|בבוקר|בצהריים|בלילה|ביום|evening|morning|night)/))&&!/(?:שעה|at)\s*-?\s*$/.test(t.slice(0,x.index+1))&&!(/(?:^|\s)ב\s*-?\s*$/.test(t.slice(0,x.index+1))&&/^(?:05|10)$/.test(x[2]))){d=+x[1];m=+x[2]} // "15.8 בערב", "20.12, בערב": a date and then the time of day. A clock time: "בשעה 20.10 בערב", and "ב-7.10 בערב" (two-digit minutes in fives)
  else if((x=t.match(/(?:^|[^\d])(20\d\d)-(\d{1,2})-(\d{1,2})(?!\d)/))){y=+x[1];m=+x[2];d=+x[3]} // "2027-06-10"
  else if((x=t.match(/(?:^|[^א-תa-z])(?:ב|ל)?-?(ינואר|פברואר|מרץ|מרס|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?(?![\d.\/:])(?!\s*(?:איש|אנשים|אורחים|מוזמנים|ילדים|משתתפים|people|guests|persons))(?:\s*,?\s*(20\d\d))?/))){m=mi(x[1]);d=+x[2];y=+x[3]||0} // month first: "דצמבר 20", "december 20th" ("בדצמבר 20 איש" is guests)
  if(!d&&(x=t.match(/(?:^|[^\d.\/])(\d{1,2})\s*-?\s*(январ|феврал|март|апрел|ма[йя]|июн|июл|август|сентябр|октябр|ноябр|декабр|يناير|فبراير|مارس|أبريل|ابريل|مايو|يونيو|يوليو|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر)(?:[а-яё]*)(?:\s*,?\s*(20\d\d))?/))){d=+x[1];y=+x[3]||0;m=['январ','феврал','март','апрел','ма','июн','июл','август','сентябр','октябр','ноябр','декабр'].findIndex(r=>x[2].startsWith(r))+1||['يناير','فبراير','مارس','أبريل|ابريل','مايو','يونيو','يوليو','أغسطس|اغسطس','سبتمبر','أكتوبر|اكتوبر','نوفمبر','ديسمبر'].findIndex(r=>new RegExp('^(?:'+r+')$').test(x[2]))+1} // a date in a Russian or Arabic chat: "5 июня", "5 يونيو"
  return !d||!m||m>12||d>31?null:{d,m,y}}
// A date the customer typed, as YYYY-MM-DD, from today up to two years ahead (as the spec page reads dates); '' if none.
function dateIn(t,now){now=now||new Date();const h=hebDate(t,now);if(h)return h;const p=dateParts(t);if(!p)return '';const {d,m,y}=p;
  const iso=(Y)=>{const D=new Date(Date.UTC(Y,m-1,d));return D.getUTCMonth()===m-1?D.toISOString().slice(0,10):''},td=new Date(now-now.getTimezoneOffset()*6e4).toISOString().slice(0,10);
  let r=iso(y||now.getFullYear());if(r&&!y&&r<td)r=iso(now.getFullYear()+1);if(!r&&!y)r=iso(now.getFullYear()+1);if(!r&&!y)r=iso(now.getFullYear()+2);const max=(now.getFullYear()+2)+td.slice(4);return r&&r>=td&&r<=max?r:''}
// A typed date with a year that is already past or more than two years ahead: ['past'|'far', YYYY-MM-DD]; null otherwise. The chat then asks once.
function dateOff(t,now){now=now||new Date();if(hebDate(t,now))return null;const p=dateParts(t);if(!p||!p.y)return null;const D=new Date(Date.UTC(p.y,p.m-1,p.d));if(D.getUTCMonth()!==p.m-1)return null;const r=D.toISOString().slice(0,10),td=new Date(now-now.getTimezoneOffset()*6e4).toISOString().slice(0,10),max=(now.getFullYear()+2)+td.slice(4);return r<td?['past',r]:r>max?['far',r]:null}
// A Hebrew-calendar date ("כ' בכסלו", "ט\"ו באב", "20 בניסן"): the next such day within about 14 months, by the browser's Hebrew calendar. '' if none or the browser lacks it.
const HMON=[['תשרי','Tishri'],['מרחשוון|מרחשון|חשוון|חשון','Heshvan'],['כסלו|כסליו','Kislev'],['טבת','Tevet'],['שבט','Shevat'],["אדר\\s*א['׳]?",'Adar I'],["אדר\\s*ב['׳]?",'Adar II'],['אדר','Adar'],['ניסן','Nisan'],['אייר|איר','Iyar'],['סיוון|סיון','Sivan'],['תמוז','Tamuz'],['אב','Av'],['אלול','Elul']],GEM={א:1,ב:2,ג:3,ד:4,ה:5,ו:6,ז:7,ח:8,ט:9,י:10,כ:20,ל:30};
const HDATE=new RegExp("(?:^|[^א-ת\\d])(?:[בה]-?)?(?:(\\d{1,2})|([א-ל])['׳]|([יכל])[\"״]([א-ט])|(ט)[\"״]([וז]))\\s*(?:ב|ל)?-?\\s*("+HMON.map(h=>h[0]).join('|')+")(?![א-ת])");
function hebDate(t,now){const x=String(t||'').match(HDATE);if(!x)return '';const day=x[1]?+x[1]:x[2]?GEM[x[2]]:x[3]?GEM[x[3]]+GEM[x[4]]:GEM[x[5]]+GEM[x[6]];if(!(day>=1&&day<=30))return '';if(x[5]&&/^שבט$/.test(x[7]))return ''; // "ט\"ו בשבט" is the holiday's name, like "חנוכה": no date
  const name=(HMON.find(h=>new RegExp('^(?:'+h[0]+')$').test(x[7]))||[])[1];let f;try{f=new Intl.DateTimeFormat('en-u-ca-hebrew',{day:'numeric',month:'long',timeZone:'UTC'})}catch(_){return ''}
  const t0=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());for(let i=0;i<430;i++){const D=new Date(t0+i*864e5),pp=f.formatToParts(D),dd=+(pp.find(p=>p.type==='day')||{}).value,mm=(pp.find(p=>p.type==='month')||{}).value;
   if(dd===day&&(mm===name||(name==='Adar'&&mm==='Adar II')||(name==='Adar II'&&mm==='Adar')))return D.toISOString().slice(0,10)}return ''}
const NUM_WORDS=Object.keys(NUMW).filter(w=>/[א-ת]/.test(w)&&!['שני','שתי'].includes(w)).sort((a,b)=>b.length-a.length).join('|'),NW='(?:'+NUM_WORDS+')(?![א-ת])'; // "שני" and "שתי" also mean Monday and "two of", so they are no day of the month
const DATE_WORDS=new RegExp('(?:^|[^א-ת])ב?('+NW+'(?:\\s+ו?'+NW+'){0,2})\\s+(?:ב|ל)?-?\\s*(ינואר|פברואר|מרץ|מרס|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר)(?:\\s*,?\\s*(20\\d\\d))?');
// A typed answer that says one thing and then corrects it ("בחוץ, לא רגע, בפנים"): the last part that says something wins. Without a correction, the whole answer is read.
const FIXED=/בעצם|רגע|סליחה|תיקון|התבלבלתי|טעיתי|(^|[^א-ת])ו?לא\s|actually|i mean|\bno\b|\bnot\b/i;
function lastOf(fn,t){t=String(t||'');if(!FIXED.test(t))return fn(t);
  const parts=t.split(/[,;!?]+|\.(?!\d)|\s+(?=(?:בעצם|רגע|סליחה|תיקון)(?:[^א-ת]|$)|actually\b|i mean\b)/i).map(p=>p.trim()).filter(p=>p&&!/^ו?לא(?:\s|$)/.test(p)&&!/^(?:no|not)\b/i.test(p));
  for(let i=parts.length-1;i>=0;i--){const v=fn(unsaid(parts[i].replace(/^(?:בעצם|רגע|סליחה|תיקון|actually|i mean)\s*/i,'')));if(v)return v}return fn(unsaid(t))}
const dateWords=iso=>iso?`ב-${+iso.slice(8)} ב${MONTHS[+iso.slice(5,7)-1].split('|')[0]}`:''; // "2027-05-15" -> "ב-15 במאי"
const seatingPct=t=>{const m=String(t).match(/(\d{1,3})\s*%\s*(?:מהאורחים\s+|of (?:the )?guests\s+)?(יושב|ישיבה|sit|seat|עומד|עמידה|stand)/i);if(!m||+m[1]>100)return '';const p=/יושב|ישיבה|sit|seat/i.test(m[2])?+m[1]:100-m[1];return p>=75?'full':p<=25?'standing':'mixed'}; // "80% יושבים" is everyone seated, "70% עומדים" is half and half
const GROUP_SAT=/(?:^|[\s,.])ו?ה(?:ילדים|ילדות|מבוגרים|הורים|נשים|גברים|צעירים|סבים|סבתות|קשישים|ותיקים|זוגות|משפחות|קרובים)\s+(?:\S+\s+)?(?:יושבים|יושבות|ישבו|יישבו)/; // "הילדים יושבים בשולחן משלהם": one group sits
const GROUP_ELSE=/(?:^|[\s,.])וה(?:ילדים|ילדות|מבוגרים|הורים|נשים|גברים|צעירים|סבים|סבתות|קשישים|ותיקים|זוגות|משפחות|קרובים)(?!\s+(?:\S+\s+)?(?:גם\s+)?(?:יושבים|יושבות|ישבו|יישבו))/; // "ההורים יושבים והילדים בגינה": a second group that doesn't sit (UX round 30)
const GROUP_AND=/(?:^|[\s,.])וה(?:ילדים|ילדות|מבוגרים|הורים|נשים|גברים|צעירים|סבים|סבתות|קשישים|ותיקים|זוגות|משפחות|קרובים)/; // "המבוגרים והילדים יושבים": both groups sit, so everyone does
// "בערך 20 יושבים" / "כיסאות ל-40": a number of seats, read against the guest count; "10 יושבים בשולחן" is per table, not counted (UX round 31)
const LATER_DANCE=/(?:אחר כך|אחרי (?:זה|האוכל|הארוחה)|ואז|בהמשך|later|afterwards?)\s+(?:\S+\s+)?רוקד/; // "יושבים לאכול ואחר כך רוקדים": everyone sits, then dances
const SEAT_CLOCK=/(?:\d[:.]|(?:^|[^א-תa-z])(?:בשעה|משעה|ב-?|at|by)\s*)$/i,SEAT_PER=/שולחנ\S*\s+(?:של|עם|ל-?)\s*$/,SEAT_AGE=/(?:^|[^א-תa-z])(?:בני|בנות|בן|בת|גיל|בגיל|גילאי|בגילאי|ages?|aged)\s*-?\s*(?:\d{1,2}\s*(?:-|–|עד|ועד|to)\s*)?$/i; // "בשעה 8 יושבים", "ב-20:00 יושבים" are clock times; "2 שולחנות של 10 יושבים" is per table (UX round 31, code review)
const seatCount=(t,g)=>{if(!(g>0))return '';const ok=m=>{const b=t.slice(Math.max(0,m.index-24),m.index+m[0].indexOf(m[1]));return !SEAT_CLOCK.test(b)&&!SEAT_PER.test(b)&&!SEAT_AGE.test(b)};const pick=re=>{for(const m of t.matchAll(re))if(ok(m))return m;return null};const m=pick(/(?:^|[^\d])(\d{1,4})\s*(?:איש\s+|אנשים\s+|אורחים\s+|מהם\s+|מתוכם\s+)?(?:יושבים|ישבו|יישבו|מקומות ישיבה|כיסאות|כסאות|seated|seats|chairs)(?!\s*(?:\S+\s+)?(?:ב|ל|בכל\s+|לכל\s+)שולחן)/gi)||pick(/(?:ישיבה|כיסאות|כסאות|מקומות ישיבה|seats|chairs|seating)\s+(?:ל|for\s+)-?\s*(\d{1,4})(?!\s*(?:\S+\s+)?(?:ב|ל|בכל\s+|לכל\s+)?שולחן)/gi);if(!m)return '';const p=100*m[1]/g;return p>=75?'full':p<=25?'standing':'mixed'};
const seatingOf=(t,g)=>(t=String(t||''),seatingPct(t)||seatCount(t,g)||(GROUP_SAT.test(t)&&!/כולם|everyone/i.test(t)&&(/עומד|יעמדו|עמידה|standing|משלהם|בנפרד|לחוד|מתרוצצ|השאר|separate/i.test(t)||(/רוקד/.test(t)&&!LATER_DANCE.test(t))||GROUP_ELSE.test(t))?'mixed':0)||(GROUP_SAT.test(t)&&GROUP_AND.test(t)&&!GROUP_ELSE.test(t)&&!/עומד|יעמדו|עמידה|standing|מתרוצצ|משלהם|בנפרד|לחוד/i.test(t)&&!(/רוקד/.test(t)&&!LATER_DANCE.test(t))?'full':0)||( // "הילדים יושבים, המבוגרים רובם עומדים" is mixed: a whole group sits (UX round 27)
/קבלת פנים|(?:רובם|רוב (?:האורחים|האנשים|המוזמנים)|כולם)\s+(?:יהיו\s+|יסתובבו\s+)?על הרגליים|מעט יושבים|מעט (?:מאוד )?(?:ישיבה|כיסאות|מקומות ישיבה)|רק (?:כמה|מעטים) (?:יושבים|ישבו)|few (?:seated|sitting)|חלק גדול עומדים|רובם עומדים|רובם יעמדו|רוב (?:האורחים|האנשים|המוזמנים) (?:עומדים|יעמדו)|קוקטייל|cocktail|reception|mostly standing/i.test(t)?'standing':/יושב|sitting|seated/i.test(t)&&/עומד|standing/i.test(t)?'mixed':/לא כולם (?:יושבים|ישבו|עומדים|יעמדו)|not everyone (?:sits|is seated|will sit)|חלק|חצי[- ]חצי|חצי (?:יושבים|עומדים|מהאורחים|ישיבה|עמידה)|גם וגם|מעורב|שילוב|some (?:sit|seated|stand)|\bmix|\bhalf (?:and half|seated|sitting|standing)\b|^\s*half\s*$/i.test(t)?'mixed':/עמידה|עומדים|standing/i.test(t)?'standing':/כולם|סביב שולחנות|סביב (?:ה)?שולחן|שורות של כיסאות|כיסאות בשורות|כיסא לכל (?:אחד|אורח|מוזמן)|כיסאות לכולם|מקום ישיבה לכל|יושבים (?:לאכול|לארוחה|לאוכל)|a (?:chair|seat) for everyone|ישיבה מלאה|רוב(?:ם| האורחים| האנשים| המוזמנים)? (?:יושבים|יושבות|ישבו)|mostly (?:seated|sitting)|everyone|all seated|at tables|around tables|seated dinner|ליד (?:ה)?שולחנות|יושב(?:ים|ות) ליד|^\s*יושבים\s*$|^\s*(?:seated|sitting)\s*$/i.test(t)?'full':/(?:בלי|ללא|אין) ישיבה|מינגלינג|mingling/i.test(t)?'standing':''));
// "באביב" is said back as spring, not "spring or autumn"; and the echo names the event ("הבנתי שהברית באביב, בבוקר.")
const midWord=t=>{t=String(t||'').toLowerCase();const a=/אביב|spring|מרץ|מרס|אפריל|(^|[^א-ת])ב?מאי([^א-ת]|$)/.test(t),s=/סתיו|autumn|\bfall\b|ספטמבר|אוקטובר|נובמבר/.test(t);return a&&!s?['אביב','באביב']:s&&!a?['סתיו','בסתיו']:null};
// The customer's own request, split into its parts, each checked against what was chosen. A part we can't match goes to the representative (the request always reaches them in the order note).
const WISH_LEAD=/^(?:ו?(?:גם|עוד|בנוסף|כמו כן)\s+|ו(?=[א-ת]{2})|and\s+|also\s+)/i, WISH_ASK=/^(?:אנחנו\s+|אני\s+)?(?:צריך|צריכים|צריכה|רוצים|רוצה|נשמח\s+ל?|חשוב\s+(?:לנו\s+)?(?:ש(?:יהיה|יהיו)\s+)?|בבקשה\s+|please\s+|we\s+(?:need|want)\s+|i\s+(?:need|want)\s+)/i;
const WISH_WHO=/אורח|אנשים|מוזמנ|ילדים|תינוק|מבוגר|קשיש|זקנ|סבא|סבתא|הורים|נכה|נכים|כיסא גלגלים|כסא גלגלים|הליכון|נגישות|נגיש|guests|people|kids|children|elderly|old(?:er)? (?:people|guests)|wheelchair/i; // a part about who is coming, not a thing to bring
const VAV_WORD=/^ו(?:רוד|ילון|ואז|יטרינ|ינטג|ייב|ידאו)/; // words that start with ו and are not "and"
const VAV_COLOR=/^ו(?:ה|ב)?(?:לב[נן]|שחור|זהב|זהוב|כסף|כסוף|כחול|אדום|ירוק|צהוב|תכלת|בז'|חום|אפור|סגול|כתום|שמנת|טורקיז|נחושת|קרם|פסטל|בורדו|אפרסק|מנטה)[א-ת]*(?:\s|$)/; // "ורוד ולבן", "שחור וזהב": the second colour belongs to the same piece
const VAV_WHO=/^ו(?:ל|ש|ה|לה|שה)?(?:חתן|כלה|כלות|חתנים|אמא|אבא|סבא|סבתא|ילדים|ילדות|נוער|מבוגרים|הורים|אורחים|מוזמנים|משפחה)(?:\s|$)/; // "לחתן והכלה": the second person belongs to the same piece, not a piece of its own (UX round 14)
// the extras a customer asked for in their own words ("פינת לאונג' לנוער"), so the list can say "לפי מה שביקשתם" and not "לפי הסגנון"
function wishedOf(t){t=String(t||'').split(/[.,;!?\n]|\s(?=ו?(?:גם|אבל)\s)/).filter(p=>!/(?:^|\s)(?:לא|בלי|ללא|אין|no|without|don'?t)\s/i.test(p)).join(' . '); // "לא צריך צל" asks for nothing
  const o=[],on=(re,...ids)=>{if(re.test(t))for(const i of ids)if(!o.includes(i))o.push(i)};
  on(/לאונג|פינת ישיבה|פינת הסבה|lounge/i,'sofa','arm','coffee');on(/(?:^|[^א-ת])[הבולמשכ]?(?:ספה|ספות)(?:$|[^א-ת])|sofa|couch/i,'sofa');on(/כורס|armchair/i,'arm');on(/שולחן קפה|שולחנות קפה|coffee table/i,'coffee');
  on(/בר משקאות|בר שתייה|בר לשתייה|drinks? bar/i,'bar');on(/שולחנות? בר|שולחנות? גבוה|בר גבוה|high tables?|cocktail tables?/i,'hibar');
  on(/שמשי|מטרי(?:י?ה|י?ות)(?![א-ת])|(?:^|[^א-ת])[הבולמשכ]?צל(?:$|[^א-ת])|shade|umbrella/i,'umb');on(/פוף|פופים|pouf/i,'pouf');on(/דלפק|\bcounter\b/i,'counter');on(/מיטת? (?:לאונג|נוער|ישיבה)|daybed|lounge bed/i,'bed');return o}
function clothWish(t){t=String(t||'').split(/[.,;!?\n]|\s(?=ו?(?:גם|אבל)\s)/).filter(p=>!/(?:^|\s)(?:לא|בלי|ללא|אין|no|without|don'?t)\s/i.test(p)).join(' . '); // "מפות בצבע תכלת": the tablecloths go in the spec; a colour the builder has is set, any other goes to the representative
  const pl=/(?:^|[^א-ת])[הבולמשכ]?מפות(?:$|[^א-ת])|tablecloths?/i.test(t),sg=/(?:^|[^א-ת])[הבולמשכ]?מפה(?:$|[^א-ת])/.test(t)&&!/מפה\s+של\s+(?!ה?שולחן)/.test(t);if(!pl&&!sg)return null; // "מפה" is also a map: alone it needs a table, cloth or colour next to it
  const c=[['white',/לבנ|white/i],['sand',/(?:^|[^א-ת])חול(?:$|[^א-ת])|בז'?|שמנת|sand|beige|cream/i],['sage',/ירוק|ירוקות|מרווה|sage|green/i],['blue',/(?:^|[^א-ת])כחול|navy|(?:^|[^a-z])blue/i],['pink',/ורוד|pink|blush/i],['black',/שחור|black/i]].filter(([,r])=>r.test(t)).map(([k])=>k);
  const other=/תכלת|טורקיז|זהב|זהוב|אדום|אדומות|בורדו|צהוב|סגול|לילך|אפור|כתום|חום|חומות|שקוף|צבעונ|light blue|gold|silver|red|yellow|purple|lilac|grey|gray|orange|brown|colou?r/i.test(t)||/כסו?[פף]/.test(t)&&!/(?:עול\S*|כמה|יותר|פחות)\s+כסף/.test(t)&&(pl||/שולחן|שולחנות|בצבע/.test(t)); // "כסף" is also money: a colour only next to tablecloths or a table
  if(!pl&&!c.length&&!other&&!/שולחן|שולחנות|(?:^|[^א-ת])בד(?:$|[^א-ת])|table/i.test(t))return null; // "המפה של האולם", "שלחתי מפה": a map
  return {color:c.length===1&&!other?c[0]:'',other:other||c.length>1}}
function wishParts(t){ // "תנורי חימום ועמדת די ג'יי" is two parts; "בעצם בפנים, לא בחוץ" is one; a dot inside a link or an email address (Latin letters or digits on both sides) does not split it
  const out=[];for(let p of String(t||'').replace(/([a-z\d])\.(?=[a-z\d])/gi,'$1\u2024').replace(/\s+(?=שאלה מהשיחה:)/g,'\n').split(/[,;\n]+|\.(?!\d)|\s+(?:וגם|ועוד|also)\s+|\s+and\s+(?![a-z]*(?:one|two|three|four|five|six|seven|eight|nine|ten|teen|ty)\b)/i)){
   for(const [k,w] of p.trim().split(/\s+(?=ו[א-ת]{2})/).entries()){let x=w.trim();if(!x)continue;
    if((VAV_WORD.test(x)||VAV_WHO.test(x)||VAV_COLOR.test(x)||NUMW[x.split(/\s/)[0].slice(1)]!=null)&&out.length&&k>0){out[out.length-1]+=' '+x;continue} // "שולחן ורוד" and "מאה ועשרים" stay one part
    if(/^ו?לא\s/.test(x)&&out.length){out[out.length-1]+=', '+x;continue} // "לא בחוץ" belongs to the part before it
    out.push(x)}}
  return out.map(x=>{x=x.replace(/\u2024/g,'.');for(let i=0;i<3;i++)x=(VAV_WORD.test(x)?x:x.replace(WISH_LEAD,'')).replace(WISH_ASK,'').trim();return x}).filter(x=>x.length>1).slice(0,5)}
if (typeof module !== 'undefined') module.exports = { wishedOf, clothWish, relSeason, lastOf, DATE_WORDS, KINDS, KIND_IDS, HOLIDAYS, holidayOf, KIND_MATCH, kindOf, styleKeyOf, seasonOf, seasonWord, monthSeason, monthIn, seasonClash, dateSeason, timeOf, settingOf, foodOf, NUMW, numOf, CHANGE, unsaid, KIND_SWITCH, MONTHS, dateIn, dateOff, hebDate, dateWords, seatingOf, midWord, WISH_LEAD, WISH_WHO, VAV_WORD, wishParts };
// A customer who types in Russian or Arabic (13.12): the words the fixed questions read are glossed in Hebrew after their answer,
// between ⟨ ⟩, so the same Hebrew rules read them and the Hebrew-speaking rep sees what was understood. The customer never sees the gloss.
const GLOSS=[[/день рождени|днюх|юбиле|عيد (?:ال)?ميلاد/i,'יום הולדת'],[/свадьб|помолвк|عرس|زفاف|خطوب|خطبة/i,'חתונה'],
 [/корпоратив|компани|коллег|сотрудник|شركة|الشركة|زملاء|موظفين/i,'אירוע חברה'],[/семейн|семь[яи]|ужин|عائل|عشاء|غداء/i,'אירוח משפחתי'],
 [/девичник|мальчишник/i,'מסיבת רווקות'],[/ба[рт][- ]?мицв/i,'בר מצווה'],[/(?:^|[^а-яё])брит|обрезани/i,'ברית'],[/(?:^|[^а-яё])х(?:и)?на(?![а-яё])|حناء|حنة|حنّة/i,'חינה'],
 [/ханук/i,'חנוכה'],[/песах/i,'פסח'],[/рош[- ]а[- ]?шана/i,'ראש השנה'],[/праздник/i,'חג'],
 [/(?:^|[^а-яё])лет(?:о|ом|а|ний|няя)(?![а-яё])|صيف/i,'קיץ'],[/(?:^|[^а-яё])зим|شتاء|شتوي/i,'חורף'],[/весн|осен|ربيع|خريف/i,'אביב או סתיו'],
 [/вечер|ночь|ночью|مساء|مسائ|ليل/i,'בערב'],[/утр|صباح/i,'בבוקר'],[/днём|днем|(?:^|[^а-яё])дн[её]м|نهار|ظهر/i,'ביום'],
 [/на улице|во дворе|двор|(?:^|[^а-яё])сад|на природе|на крыше|خارج|حديقة|ساحة|سطح/i,'בחוץ'],[/в помещении|в зале|(?:^|[^а-яё])дома(?![а-яё])|в доме|внутри|داخل|قاعة|(?:^|[^ء-ي])(?:ال)?بيت/i,'בפנים'],
 [/шведск|фуршет|буфет|بوفيه|بوفية/i,'מזנון'],[/официант|подача к стол|تقديم على الطاولات|نادل/i,'הגשה לשולחנות'],[/закуск|л[её]гк|مقبلات|ضيافة خفيفة|خفيف/i,'רק כיבוד קל'],
 // seating and style (fallback, 13.12): when the smart chat drops out, the script asks these too
 [/(?:^|[^а-яё])(?:все|всё)\s+(?:сидят|за столами)|все гости сидят|الجميع يجلس|كلهم يجلس|الكل يجلس|الجميع إلى الطاولات/i,'כולם יושבים'],[/часть (?:сидит|сидят)|половина сид|кто-то сидит|بعضهم يجلس|نصفهم/i,'חלק יושבים וחלק עומדים'],[/(?:большинство|почти все|в основном)\s+(?:стоят|стоя)|معظمهم واقف|معظمهم يقف|أغلبهم واقف/i,'רובם עומדים'],
 [/деревенск|рустик|ريفي/i,'כפרי'],[/классическ|كلاسيك/i,'קלאסי'],[/бохо|بوهو/i,'בוהו'],[/современн|модерн|عصري|مودرن/i,'מודרני'],[/делов|строг|رسمي|أعمال/i,'עסקי נקי']];
const glossed=t=>{const g=GLOSS.filter(([r])=>r.test(t)).map(([,h])=>h);return g.length&&/[а-яёء-ي]/i.test(t)?t+' ⟨'+[...new Set(g)].join(', ')+'⟩':t};
