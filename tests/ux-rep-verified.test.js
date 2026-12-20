
// UX 13.12, rep friction cut 3: the desk card says the email isn't proven, next to the address and the mail button
{
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'admin.html'), 'utf8');
  const foot = html.split('\n').find((l) => l.includes('<footer><span><bdi>${esc(o.email)}</bdi>'));
  require('assert').ok(foot && foot.includes("o.email&&o.verified===false?' <i class=\"uv\">המייל עוד לא אומת, כדאי להתקשר קודם</i>'"), 'unverified note next to the email');
  require('assert').ok(html.includes('.ord footer .uv{'), 'the note has its colour');
  console.log('ok desk unverified note');
}
