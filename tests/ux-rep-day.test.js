// UX "rep's first day" walk (caesar/ux-rep-day-14-12.md): the customer's mail can be sent again, and the quick buttons
// put the spec in the name of the rep on this device.
const fs = require('fs'), assert = require('assert');
const html = fs.readFileSync(__dirname + '/../admin.html', 'utf8');
const cut = (a, b) => { const i = html.indexOf(a); assert.ok(i >= 0, a); return html.slice(i, html.indexOf(b, i)); };
let n = 0; const t = (name, f) => { f(); n++; };

t('customer resend button only when the customer mail failed and the mail service is set up', () => {
  assert.ok(html.includes(`+(x.customer_mail&&!x.customer_mail.ok&&!/^(not configured|no customer email|test server:|refused 422)/.test(x.customer_mail.detail||'')?' <button class="q sm" onclick="resend(\\''+id+'\\',this,\\'customer_mail\\')">לשלוח שוב ללקוח</button>':'')`));
  assert.ok(html.includes(`data-ch="\${k}"`), 'each tag names its channel, so a failure reads the right reason');
});

t('resend asks for the channel it was pressed for and says what happened in plain words', async () => {
  const src = cut('async function resend(', '\n');
  const said = [], calls = [];
  const mk = (sent, title) => new Function('appCall', 'loadDeliveries', 'say', 'dvWhy', 'why', '$', src + ';return resend')(
    async (a, b) => { calls.push(b.channels.join()); return { sent } }, async () => {}, (m, k) => said.push(k + ':' + m),
    d => d ? 'שירות המייל לא קיבל את ההודעה. נסו שוב בעוד כמה דקות.' : 'נסו שוב בעוד כמה דקות.', e => 'x',
    () => ({ querySelector: q => q.includes('customer_mail') ? { title: title } : null }));
  const btn = { disabled: false };
  return (async () => {
    await mk({ customer_mail: true })('id', btn, 'customer_mail');
    await mk({ customer_mail: false }, 'failed')('id', btn, 'customer_mail');
    await mk({ rep_mail: true })('id', btn);
    assert.deepStrictEqual(calls, ['customer_mail', 'customer_mail', 'rep_mail']);
    assert.strictEqual(said[0], 'ok:המפרט נשלח שוב ללקוח במייל.');
    assert.ok(said[1].startsWith('bad:גם הפעם המייל ללקוח לא נשלח. שירות המייל לא קיבל') && said[1].includes('בוואטסאפ'), said[1]);
    assert.strictEqual(said[2], 'ok:המפרט נשלח לנציג.');
    // #602: a busy answer (sent:{}) never says the customer's mail failed
    const r2 = new Function('appCall', 'loadDeliveries', 'say', 'dvWhy', 'why', '$', src + ';return resend')(async () => ({ busy: true, sent: {} }), async () => {}, (m, k) => said.push(k + ':' + m), () => '', () => 'x', () => null);
    await r2('id', btn, 'customer_mail'); assert.strictEqual(said[3], 'ok:המפרט כבר בדרך ללקוח.');
    assert.strictEqual(btn.disabled, false);
  })();
});

t('quick buttons fill the rep name from this browser session (shared office computer), never over a name already there', () => {
  const src = cut("const myName=", '\nfunction talked(');
  const run = (stored, cur) => { const store = { rep_name: stored }; const f = { handler: { value: cur } };
    new Function('sessionStorage', src + ';fillMe(arguments[1])')({ getItem: k => store[k] || null }, f); return f.handler.value; };
  assert.strictEqual(run('מירב', ''), 'מירב');
  assert.strictEqual(run('מירב', 'יוסי'), 'יוסי');
  assert.strictEqual(run(null, ''), '');
  assert.ok(cut('function talked(', '\n').includes("typeof fillMe==='function'&&fillMe(f);") && cut('function tomorrow(', '\n').includes("typeof fillMe==='function'&&fillMe(f);"));
  assert.ok(html.includes("if(f._myName&&fields.handler&&!myName())try{sessionStorage.setItem('rep_name',"), 'only a name the rep typed or picked is kept, never an autosaved colleague');
  assert.ok(html.includes("if(ev&&ev.target&&ev.target.name==='handler')f._myName=1;"), 'typing in the name field marks it as theirs');
});
setTimeout(() => console.log('ux-rep-day: ' + n + ' ok'), 50);
