# Chat: other languages and "I want a person" (13.12)

Coordinator task, 13.12 16:24Z. Three PRs:

- **#413** (server, `supabase/functions/advise`): the model gets `lang` and answers in English, Russian or Arabic. Style, wish and profile stay in Hebrew. The fallback sentences and buttons have their own en/ru/ar copies. The promise guard gained Russian and Arabic word lists.
- **#422** (app, `chat/`): the language is detected from what the customer typed, at least 4 letters and at least 60% of the letters, so a Hebrew chat with one English word stays Hebrew. Every question, button, reply and status line is shown translated (`TR` in `chat/questions.js`). Russian and Arabic answers get a Hebrew gloss (`⟨יום הולדת⟩`) so the rules read them. The rep and the spec see Hebrew. The greeting says "ציוד" (UX).
- **this PR** (`chat-handoff`): what the rep is told, plus the call-back cases.

## What the customer sees now

| Customer writes | The chat answers | The rep sees |
|---|---|---|
| English, Russian or Arabic | Questions, buttons and replies in that language | "הלקוח כתב בשיחה באנגלית. כדאי לחזור אליו באנגלית." at the top of the mail, also in the text copy, the CRM (`details.lang`, `summary.lang`) and the back office line |
| "I want a person", "call me", "оператор", "مندوب" | "נציג יחזור אליכם אחרי שתשלחו לו את המפרט בסוף…" and the question is asked again | "בשיחה הלקוח ביקש שנציג יחזור אליו: בקשה לדבר עם נציג." |
| A complaint ("יש לי תלונה", "жалоба", "شكوى") | "מצטער לשמוע. נציג של קיסר יחזור אליכם ויטפל בזה. רשמתי את זה בשבילו, ובינתיים נמשיך עם האירוע." | "…: תלונה." |
| Upset ("נמאס לי", "this is ridiculous", "ужас", "فظيع") | The same sorry line | "…: הלקוח כתב בכעס." |
| An order they already made ("ההזמנה שלי", "order number", "мой заказ", "طلبي") | "נציג של קיסר יחזור אליכם ויטפל בזה…" | "…: הזמנה קיימת." |
| Cancel or refund ("לבטל את ההזמנה", "refund", "возврат денег", "استرداد") | The same line | "…: ביטול או החזר כספי." |
| A price or a delivery date | Unchanged: a rep gives the quote or confirms the date | Unchanged: the question under "לענות ללקוח על מה ששאל בשיחה:" |

Nothing is promised: no refund, discount, date or compensation. The test checks the chat never says פיצוי, הנחה, נחזיר לכם or מבטיח in these cases. One message can carry several reasons ("cancel my order and refund" becomes order + cancel). The event still finishes and the spec is built.

The same plain answer is given at an AI question (before this PR it went to the model only).

"حفلة للموظفين" (a staff party) is a company event, not a request for a person: موظف was removed from the "person" words.

UX's line: outside in winter, once the place is said, the chat adds "בחוץ בחורף: נוסיף פטריות חימום." The engine adds the heaters in that case (rules.heater), so the line is true.

## How it travels

`S.event.lang` (only when not Hebrew) and `S.event.callback` (ids) go with the order → api `details` keeps only `en|ru|ar` and the five known ids → `deliver.ts` `repSummary` writes the two Hebrew lines → rep mail top box (HTML and text), CRM `event.details` and `event.summary`, back office line (`admin/extras.ts`). The customer's editable note is not used for this, because the customer sees it. `docs/crm.md` and `docs/contract.md` list the new fields. The engine ignores them.

## Tests

- `tests/chat-regression.js`: 169 customers (12 new `callback …` cases in he/en/ru/ar, 7 `lang …` cases from #422). The JSON changed only by adding `lang`/`callback` to the event and the heater line in one winter-outdoor case.
- `tests/chat-unit.js`: 51 (new: complaint, heater, existing order at an AI question, cancel and refund in the wish, callback ids for 9 phrases).
- `tests/deliver.test.mts`: the language and call-back lines in the mail, the text and the CRM; nothing added for a Hebrew chat.
- `tests/admin-extras.test.mts`: the back office line.

## Known gaps

1. Lines the chat builds itself from the customer's words ("יוני, בערב, רשמתי.", "הבנתי ש…", date checks, the layout question) are still in Hebrew in an English, Russian or Arabic chat.
2. The ru/ar/en fallback sentence names no products.
3. The Russian and Arabic promise guard and call-back words are word lists, not understanding. New phrasings need new words.
4. The advise prompt has no line for upset or complaint messages yet. The app answers them first and the guard stops price and delivery promises. A one-line prompt addition can follow after #413 merges, so the two PRs don't clash.
5. The question and the complaint also stay in the order note, as questions did before, so the customer sees them in "בקשה מיוחדת לנציג".
6. Needs an api-next redeploy (spec's) and advise-next after #413, before the phone test shows any of this.
