// UX 20.12 (coordinator: the "after send" journey): the mail, the done screen and the home screen a day later use the same
// words for the same things, so a customer who sees two of them never wonders whether they are about the same request.
const fs = require('fs'), assert = require('assert');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const mail = fs.readFileSync(__dirname + '/../supabase/functions/api/deliver.ts', 'utf8');
// the request number reads "בקשה K-…" in the mail's subject, on the done screen and on the home screen a day later
assert.ok(mail.includes('בקשה ${s.no}`'), 'mail subject'); // "מספר בקשה K-…" (glossary) still ends in the same words
assert.ok(html.includes("${o.saved?tu('בקשה '+esc(o.no)):"), 'done screen');
assert.ok(html.includes('const sentLine=v=>`המפרט שלכם (בקשה ${esc(v.no)})'), 'home screen a day later');
// how the rep gets back to them: the same order as the mail ("במייל או בטלפון" and the number)
assert.ok(/nextWords\([A-Z]*\)\)}<\/b>[^\n]*במייל,? או בטלפון/.test(mail), 'mail: "…, במייל או בטלפון"');
assert.ok(html.includes("${tu('במייל או בטלפון')}${S.phone?' <bdi dir=\"ltr\">'+esc(S.phone)+'</bdi>':''}"));
// a screen reader hears which step of the timeline they are on
assert.ok(html.includes('<li class="on" aria-current="step">'));
// the request number in the chat's language, in both the new ("בקשה K-…") and the old ("בקשה מס׳ …") form, and only for a number
{ const vm = require('vm'), c = vm.createContext({});
  for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(__dirname + `/../chat/${f}.js`, 'utf8'), c);
  const u = vm.runInContext('uiLine', c);
  assert.equal(u('בקשה K-1042', 'en'), 'Request no. K-1042'); assert.equal(u('בקשה מס׳ 1042', 'ru'), 'Заявка № 1042'); assert.equal(u('בקשה לשינוי', 'en'), ''); }
console.log('ux-after-send: ok');
