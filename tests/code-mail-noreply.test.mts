// The code mail (27.12, coordinator): it comes from a sending-only address with no mailbox, so it has no reply-to and one
// line in the mail's language says it can't be answered, in the HTML and the plain text. It points to no other mail.
import assert from 'node:assert/strict';
import { codeEmail } from '../supabase/functions/api/verify.ts';
const LINE: Record<string, string> = { he: 'המייל הזה נשלח אוטומטית, ואי אפשר להשיב אליו.', en: "This email was sent automatically, so replies to it aren't read.", ru: 'Это письмо отправлено автоматически, ответы на него не читаются.', ar: 'أُرسلت هذه الرسالة تلقائيًا، لذلك لا تُقرأ الردود عليها.' };
let n = 0;
for (const L of ['he', 'en', 'ru', 'ar']) {
  const m = codeEmail('482915', L) as any;
  assert.ok(m.text.includes(LINE[L]), L + ' text');
  assert.ok(m.html.includes(LINE[L].replace("'", '&#39;')) || m.html.includes(LINE[L]), L + ' html');
  assert.ok(m.text.indexOf(LINE[L]) > m.text.indexOf('482915'), L + ': after the code');
  assert.equal(m.reply_to, undefined, L + ': no reply-to');
  n++;
}
console.log(`code-mail-noreply: ${n} languages`);
