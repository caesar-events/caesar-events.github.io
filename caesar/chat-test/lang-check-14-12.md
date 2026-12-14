# Chat language check: English, Russian, Arabic (chat team, 14.12)

A pass over every chat line in chat/questions.js TR, plus the lines built with numbers, dates and product names (trLine), for three questions: does it sound like a person from there, is the address consistent, and does it render right next to Hebrew.

## Register (kept as is, consistent everywhere)

- English: neutral, friendly, contractions ("we'll", "I've"). Customers are "you".
- Russian: formal "вы", always lowercase inside a sentence. The assistant speaks in the masculine ("понял", "записал"), matching the Hebrew "אני מתאים".
- Arabic: Modern Standard Arabic, plural "أنتم" for the customer (as the Hebrew plural "אתם"). The assistant's first person has no gender in Arabic.
- Numbers: Western digits in all three languages (what Israeli Arabic and Russian speakers see on Israeli sites). The chat shows no prices, so there is no ₪ format in it.
- Dates: "August 15" / "15 августа" / "15 أغسطس"; with a year: "March 3, 2025" / "3 марта 2025" / "3 مارس 2025".

## What changed

- English "I understood…" (12 lines) became "Got it, …", the way an English speaker acknowledges. "I saw in the photo that…" became "From the photo, …". "Passed to the representative" became "I've passed it to the representative" (the Hebrew is first person). Two questions now read "How will the food be served?" and "How will the guests be seated?".
- Russian: "Часть сидят, часть стоят" became "Кто-то сидит, кто-то стоит"; "Фуршет с местом, где можно стоять" became "Фуршет, есть где постоять"; "Я увидел на фото…" became "По фото видно…"; "в коммерческом предложении" for the price quote.
- Arabic: "مناسبة شركة" became "حفل شركة"; "أجبتم عليه" became "أجبتم عنه"; one line no longer repeats "نكمل…سيكمل".
- 26 lines that showed in Hebrew inside an English, Russian or Arabic chat now have all three: the place-clash questions, the date picker's buttons and messages, "ביום או בערב?", "מה תרצו להוסיף?", "נשארה עוד שאלה אחת.", the long-table line and more. A test now fails when a fixed Hebrew line in chat.js has no translation.
- Built lines now in the customer's language: the photo-capacity question ("looks small for 60 guests… about 40 fit"), "בחרנו לכם X עם Y", "יום הולדת 40, איזה כיף.", a date that has passed or is more than two years ahead, and "העברתי לנציג את השאלה: …".

## Right-to-left and left-to-right

- Product names stay Hebrew (the rep and the catalog use them). Inside an English or Russian line they are wrapped in Unicode isolates (U+2068 … U+2069), so a full stop, a "·" colour or a number beside them doesn't jump to the wrong side.
- The end-of-chat lines ("more high tables: Added to the list.") used to be drawn without a language box, so in an English chat the full stop could land on the left. They now sit in `<bdi lang="en">` like every other bubble, and the customer's own words get their own `<bdi>`. A Hebrew chat is drawn as before.
- Tests: tests/chat-unit.js 6z.

## For a native speaker to confirm

Russian:
- "Брит / наречение" for ברית / בריתה, and "Хина" for חינה. Russian-speaking Israelis may just say "брит" and "хина" in Latin-free transliteration. Both are kept.
- "Фуршет" for קבלת פנים (reception). Is it close enough, or is "приём" better?
- "Исполняется 40, как здорово." for "יום הולדת 40". It avoids the год/года/лет agreement. Does it sound natural?
- "Будет полноценная еда, отлично." for "ארוחה, מעולה."

Arabic:
- The names of Jewish holidays and events: "بريت", "ميمونة", "شفوعوت", "حانوكا", "بوريم", "الحوبا" (chuppah). Would an Arab Israeli customer use the Hebrew word in Arabic letters, or a description?
- "التموين" for catering. Many people say "كيترينج".
- "عملي أنيق" for the "עסקי נקי" style.
- Whether MSA or a lighter, more spoken register fits a sales chat better.

English:
- "Turning 40, how fun." for "יום הולדת 40, איזה כיף.".
- "Clean and businesslike" for the "עסקי נקי" style.

## Second pass (14.12, on top of #528)

The lines that the first pass left in Hebrew are now built in the customer's language:
- Guest-count corrections after the wish: "Updated to 60 guests.", "The list starts at 10 guests, and the representative will adjust it for 6.", "More than 300 guests is a big event…".
- Kind and season updates: "Got it, the event is in winter, indoors. I updated it." and "Got it, it's a wedding. I updated it." Every event kind has a name in each language (KIND_TR).
- The date check: "Just to check: is the event on December 15? That's in winter, and you wrote summer.", its buttons, and "No problem, we'll put down summer. You'll choose the date on the list screen."
- Tablecloths and the umbrellas, fans, heaters and bins that are "not on the list".
- The small-place line ("The space is too small to seat everyone, so we went for a lighter event: 12 bar tables…"). This line is shown after the chat on the results screen, and that screen is still Hebrew only, so it is translated only where the chat itself says it. Whether the screens after the chat should follow the chat's language is a UX question.
- A done line ("60 איש: עדכנתי ל-60 אורחים.") keeps the customer's own words in their own <bdi> and translates only what follows the colon. A Hebrew chat is drawn as before.
- Counts now agree in Russian (21 гость, 22 гостя, 25 гостей; "для 21 гостя") and Arabic (10 ضيوف, 60 ضيفًا, 300 ضيف), also in the first-pass lines.

For the native speaker, from this pass:
- Russian "Уточню: …" for "רק לוודא", and the season said back in quotes ("а вы написали «лето»").
- Arabic "فداء الابن البكر" for פדיון הבן, "تسمية مولود/مولودة" for a naming, and "N من طاولات البار" (used to avoid number agreement).
- English "a henna" and "a Mimouna" (article before an event name).

Arabic stays Modern Standard Arabic until a native speaker at Caesar has read the lines (question 37 in ceo-questions.md).

## Still in Hebrew in other languages

Nothing the chat itself says, as far as the tests can see. The results and list screens after the chat are Hebrew only.
