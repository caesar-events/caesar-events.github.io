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

## Still in Hebrew in other languages (next pass)

These lines are built from several pieces, so each needs its own builder:
- The guest-count corrections ("עדכנתי ל-N אורחים", "הרשימה מתחילה מ-10 אורחים…").
- "הבנתי שמדובר ב…, ועדכנתי את זה." and "הבנתי שהאירוע …, ועדכנתי את זה."
- "רק לוודא: האירוע …" (date check) and "אין בעיה, נרשום <season>. את התאריך תבחרו במסך המפרט."
- The tablecloth and "not in the list" lines after a wish ("המפות לא ברשימה…").
- "המקום קטן לישיבה מלאה, אז הלכנו על אירוע קליל: …".
These still work; they are just shown in Hebrew to a customer who writes in another language.
