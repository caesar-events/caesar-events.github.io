// Run: node tests/ux-r10-return.test.js
// UX's walk of a returning customer (28.12), for release 10: the big start button names the event it goes on with, the
// other saved events sit under "אירועים נוספים ששמרתם", coming back to the sample place skips the photo step, coming back
// to a real photo asks for it again under a line that names the event, the event screen has a way back, and the logo goes
// to the opening screen.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8'), lang = fs.readFileSync('chat/lang.js', 'utf8'), css = fs.readFileSync('ui/ui.css', 'utf8');
const line = re => (html.match(re) || [''])[0];
// the big button
assert.ok(html.includes('onclick="resumeEvent()">${typeof resumeLabel===\'function\'?resumeLabel():\'להמשיך באירוע שלכם\'}</button>'), 'the button names its event');
const rl = line(/const resumeLabel=[^\n]*/);
assert.ok(rl.includes("tu('להמשיך:')+' '+n") && rl.includes("'להמשיך באירוע שלכם'"), '"להמשיך: יום הולדת · 40 אורחים", the old words when there is nothing to name');
assert.ok(html.includes("T(BACK?'אירועים נוספים ששמרתם':'אירועים ששמרתם')"), 'the list under it reads as more events');
// the sample place is kept by name, and coming back to it skips the photo
assert.ok(line(/function evOf\(o\)\{[^\n]*/).includes('if(o.sample&&!o.photo)v.sample=true;'), 'a saved event keeps the sample place');
assert.ok(line(/function saveEv\(\)\{[^\n]*/).includes('if(S.sample&&!S.photo)o.sample=true;'), 'and so does the event of this tab');
const re = line(/function resumeEvent\(ok\)\{[^\n]*\n[^\n]*/);
assert.ok(re.includes('if(o.sample)return useSample();BACK_FOR=evShort(o);goOnSaved()'), 'sample goes on, a real photo is asked for again (through sign-up when the phone is not signed in, release 11)');
// the line on the photo step, true to the privacy line (the photo stays on this device only until sign-up)
const bf = line(/const backForHtml=[^\n]*/);
assert.ok(bf.includes("tu('ממשיכים:')") && bf.includes("tu('התמונה לא נשמרת במכשיר, אז צריך לבחור אותה שוב.')") && bf.includes('esc(BACK_FOR)'), 'the line names the event and says why');
assert.ok(html.includes("${typeof backForHtml==='function'?backForHtml():''}"), 'on the photo step');
assert.ok(line(/function go\(s\)\{[^\n]*/).includes("if(s!=='photo'&&!(s==='join'&&S.back==='start'))BACK_FOR='';"), 'and gone once the step is left, except through the first sign-up on the way to the photo (release 12)');
assert.ok(html.includes('התמונה נשארת רק במכשיר הזה עד שתמסרו מייל וטלפון.') && html.includes("'התמונה לא נשמרת במכשיר, אז נבקש אותה שוב. '"), 'the privacy line and the home line it agrees with');
// a way back from the event screen, and the logo goes home
assert.ok(html.includes("return `${backBtn('חזרה למסך הפתיחה',\"go('home')\")}<h2>${S.advised?'האירוע שלכם':'ספרו לנו על האירוע'}</h2>"), 'the event screen has the back arrow');
assert.ok(html.includes('<div class="top"><div class="brand" lang="he" dir="rtl"><button type="button" class="homeb" aria-label="קיסר סטודיו: למסך הפתיחה" onclick="logoHome()">'), 'the logo is a button home');
assert.ok(line(/function logoHome\(\)\{[^\n]*/).includes("if(S.busy||S.scr==='home')return;") && line(/function logoHome\(\)\{[^\n]*/).includes("go('home')"), 'not while a picture is made, and not on home');
assert.match(css, /\.homeb\{[^}]*min-height:var\(--h-touch\)/, 'a full touch target');
// the word by the logo and the logo button's name follow the customer's language (the sweep leaves .brand alone)
const bl = line(/function brandLang\(\)\{[^\n]*/);
assert.ok(bl.includes("T('סטודיו')") && bl.includes("i.lang=L==='he'?'he':L") && bl.includes("T('קיסר סטודיו: למסך הפתיחה')"), 'סטודיו / Studio, and the button name');
assert.ok(html.includes("remove('lwait');brandLang();if("), 'on every draw, also back in Hebrew');
assert.ok(lang.includes("'סטודיו':['Studio','Студия','ستوديو']"), 'its words');
// every new word has its three languages
for (const k of ['אירועים נוספים ששמרתם', 'להמשיך:', 'ממשיכים:', 'התמונה לא נשמרת במכשיר, אז צריך לבחור אותה שוב.', 'קיסר סטודיו: למסך הפתיחה'])
  assert.match(lang, new RegExp("'" + k.replace(/[.?]/g, '\\$&') + "':\\[" + Array(3).fill("'(?:[^'\\\\]|\\\\.)+'").join(',') + "\\]"), k);
console.log('ok ux-r10-return');
