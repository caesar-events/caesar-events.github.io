# Wishes outside the catalog (chat team, 13.12)

Customers type things the app doesn't match: a DJ, a photographer, catering. Before this pass the chat said nothing about them, and only the rep brief listed some. Now the chat says one honest line per topic, once per chat, and every topic goes to the rep brief as a lead under "הוזכר בשיחה ולא נמצא בקטלוג".

Sources: tools/chat-real-questions.json, tools/chat-attacks.json, and the likely ones the coordinator listed. Every topic below was checked: none of its words is a product name in engine/catalog.json (tests/chat-brief.test.mts and tests/chat-unit.js check it).

## The rule for the line

- It says only what is true: the app doesn't match it. It never says Caesar can't supply it, because we don't know that (the rep might arrange a stage or lighting).
- It promises nothing: no "נדאג", no "אין בעיה", no price.
- One sentence (UX, 14.12): "<topic>: את זה אני לא מוסיף לרשימה, אבל רשמתי לנציג.", with a reason only where the rep's plan changes (space, power). When the reply already says the rep gets the question, the "אבל רשמתי לנציג" part is left out.
- Not said when the customer tapped a ready answer, or wrote "בלי X" / "no X".
- At most two topics are said back in one message; the rep still gets all of them.

## The table

| Topic (as the rep reads it) | Words that point to it (he / en / ru / ar) | Chat line | Lead for the rep | Why |
|---|---|---|---|---|
| מוזיקה והגברה | דיג'יי, הגברה, רמקול, מוזיקה, סאונד, להקה / dj, music, band / диджей / دي جي | מוזיקה והגברה: את זה אני לא מוסיף לרשימה, אבל רשמתי לנציג, כדי שיתכנן מקום וחשמל. | yes | a DJ or band needs a corner and power, which changes the layout |
| תאורה | תאורה, אורות, שרשרת נורות / lighting / освещ / إضاءة | תאורה: …, אבל רשמתי לנציג, כדי שיתכנן מקום וחשמל. | yes | power |
| פרחים, נרות ועיצוב | פרחים, נרות, בלונים, מרכזי שולחן / flowers, candles / цветы / زهور | פרחים, נרות ועיצוב: …, אבל רשמתי לנציג. | yes | table space, a style hint |
| מלצרים | מלצר / waiters / официант / نادل | מלצרים: …, אבל רשמתי לנציג. | yes | the rep can say who serves |
| ברמן ואלכוהול | ברמן, אלכוהול, קוקטייל / bartender / бармен / كحول | ברמן ואלכוהול: …, אבל רשמתי לנציג. | yes | drinks bars ARE in the catalog, so "בר משקאות" is not caught |
| צלם | צלם / photographer, photo booth / фотограф / مصور | צלם: …, אבל רשמתי לנציג. | yes | a photo booth takes space |
| אוהל, במה או חופה | אוהל, במה קטנה, חופה, פרגולה / tent, stage / шатёр / خيمة | …, אבל רשמתי לנציג, כדי שיתכנן את המקום. | yes | changes the space; "במהלך" is not a stage |
| גנרטור | גנרטור / generator | … כדי שיתכנן מקום וחשמל. | yes | power |
| אטרקציות לילדים | מתנפח, קוסם, ליצן / bouncy / батут / نطاطة | … כדי שיתכנן את המקום. | yes | space |
| עוגה | עוגה / cake / торт / كعكة | עוגה: …, אבל רשמתי לנציג. | yes | a cake table |
| שירותים ניידים | שירותים כימיים / portable toilets | … כדי שיתכנן את המקום. | yes | space, truck access |
| קייטרינג (new) | קייטרינג, קייטרר, שף פרטי, ספק אוכל / catering | קייטרינג: …, אבל רשמתי לנציג. | yes | who brings the food; NOT said at the food question, where "קייטרינג" is an answer (the chat already asks how they serve) |
| רחבת ריקודים (new) | רחבת ריקודים, משטח ריקודים / dance floor / танцпол | … כדי שיתכנן את המקום. | yes | the layout must leave room |
| ניקיון (new) | ניקיון, לנקות / cleaning / уборк / تنظيف | ניקיון: …, אבל רשמתי לנציג. | yes | NOT "פינוי": taking the gear back is Caesar's own work |
| אבטחה (new) | אבטחה, מאבטח / security guards / охрана / حراسة | אבטחה: …, אבל רשמתי לנציג. | yes | not "שומר" ("שומר שבת"), not "сохран" (save) or Arabic "أمن" (in "أمنيات", wishes) |
| ביטוח (new) | ביטוח / insurance / страхов / تأمين | שאלה על ביטוח אעביר לנציג, והוא יענה לכם. | yes | a question, not a thing to supply |

"…" stands for "את זה אני לא מוסיף לרשימה". English, Russian and Arabic: chat/questions.js OUT_TR (topic names) and trLine (the sentence).

## Not caught on purpose

- Plain "אוכל" or "food": too common in normal answers ("אוכל לשולחנות").
- "בר משקאות", wine glasses: in the catalog.
- "פינוי": Caesar's pick-up.
- Questions about price, delivery or a person: already answered by the side-question lines (chat.js ASKS), which go to the rep too.

## Known limit

In the smart (AI) chat the model may also mention the DJ in its next question, so the customer could read it twice. The live run plan (live-run-plan.md) will show whether that happens; if it does, the server prompt gets one line telling the model the app already answered it.

## Code

- chat/chat.js: OUT, outsideOf, outsideLine, called after both answer paths; CH.out and CH.heat are now saved with the chat so a resumed chat doesn't repeat them.
- supabase/functions/api/chatbrief.ts: OUTSIDE gets the five new topics and "להקה".
- tests: tests/chat-unit.js (6y), tests/chat-brief.test.mts.
