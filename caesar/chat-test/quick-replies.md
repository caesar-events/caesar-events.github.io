# Quick replies in the chat (13.12)

Goal: on the phone, the customer types less. After each chat answer there are short tap options that fit the moment.

## What the customer sees

- **Every fixed question** (event type, when, where, food, seating, style) already had answer chips. Nothing changed there.
- **The last question ("רוצים להוסיף משהו במילים שלכם?")** now shows two idea chips above the text box, with a "+" in front. They are the same two examples the question names, so the question and the chips always agree:
  - standing or mixed event: "עוד שולחנות בר גבוהים", "פינת ישיבה ליד הבר"
  - style with no table, or knights table: "שולחן אבירים ארוך במרכז", "פינת ישיבה ליד הבר"
  - any other style: "פינת ישיבה ליד הבר", "פופים לילדים"
  - A tap writes the idea into the box (a second tap takes it out, a typed word stays). The customer can add words and sends as usual. "זה הכל" stays where it was.
- **AI-led questions with fewer than 2 options** also get "תבחרו בשבילנו", so there is always something to tap.

## Why it is safe and cheap

- The chips come from the conversation state (seating answer, style's table), never from model text. Nothing the customer or the model writes can become a chip.
- No extra model call. The wish text goes through the same reader (wishedOf) as typed text, so a tapped idea adds the same items a typed one does (sofa, pouf, high tables, knights table).

## Languages

- Labels show in he/en/ru/ar (TR in chat/questions.js). The chip's data value stays Hebrew.
- In ru/ar/en a tapped idea is glossed for the engine as " ⟨Hebrew⟩" right after the idea in the saved answer, so the engine reads it in Hebrew. The customer never sees the gloss: it is stripped in the chat view, the done line, and the rep note.

## Tests

- tests/chat-unit.js block "quick replies": chips equal the question's examples, the row sits above the box, toggle and keeping typed words, items added, standing case, Russian labels and gloss, PICKFOR on short AI questions.
- tests/chat-regression.js: 4 new customers (Hebrew two ideas, Russian, Arabic standing, English knights table), 187 total. tools/chat-regression.json records the idea chips shown at the last question.
- tools/e2e/flow.mjs: on the uploaded-photo run, taps the first idea chip, checks it turns on and fills the box, then sends.

## Open

- UX OK'd the copy and design the look (13.12). Applied: a picked idea shows "✓" in place of "+" (design); the group name is translated, and three English lines say "equipment", "list" and "Clean and businesslike" (UX).
- The `.full .styc .chipb.idea[aria-pressed=true]` rule stays: `.full .styc .chipb` comes later with the same weight and would otherwise paint a picked idea as unpicked.
