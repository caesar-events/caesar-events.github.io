# The chat on a phone (13.12)

What was checked at 360, 390 and 414 px, what was wrong, and what changed. The e2e run (`tools/e2e/flow.mjs`,
`phoneChat`) repeats every check on each width, once as Android and once as iOS.

## Keyboard

- **Android** shrinks the page when the keyboard opens only when the viewport asks for it. Before, Chrome on Android
  could lay the keyboard over the page and cover the field. Now the viewport meta has `interactive-widget=resizes-content`.
- **iOS** keeps the page full height and only shrinks the visible part, so the bottom of the sheet (the field and the
  send button) could sit under the keyboard. Now `kbFit()` in `chat/chat.js` reads `visualViewport` and, while the chat
  is open and the keyboard takes more than 120px, sizes the sheet to the visible part (`.sheet.kb`, `--vvh`, `--vvt`).
  It goes back when the keyboard closes.
- e2e: with the keyboard open (Android: a 430px window; iOS: a stand-in `visualViewport` of 430px), the field, the send
  button and the bottom of the last line must be on screen and hit by a tap at their centre, and the chat must be at its end.

## Scroll

- Before, every redraw jumped to the end, also while the customer scrolled up to read. Now `chatPin()` keeps the
  chat at its end only while the customer is within 48px of it. The customer's own answer, and opening the chat, bring it
  back to the end. A resize (keyboard, rotation) re-pins when pinned.
- e2e: scroll to the top, redraw: it stays at the top. Tap an answer: it returns to the end.

## Right to left and left to right

- The customer's words sit in `<bdi>`, so an English or Russian answer inside the Hebrew chat runs left to right, and
  Hebrew inside an English chat runs right to left, without moving the punctuation around it.
- In an English, Russian or Arabic chat each bubble carries `lang`, so a screen reader reads it in the right voice.
- Phone numbers (`050-123-4567`, `+972 50-123-4567`) are wrapped in `<bdi dir="ltr">` so they never come out reversed
  or split inside a Hebrew line. Dates and other numbers already read right; they were left alone.
- e2e: "In August, call me at +972 50-123-4567?" in the Hebrew chat is left to right and the number stays one piece.

## Long words

- A long link or a word with no spaces ran out of its bubble and made the page scroll sideways. Now bubbles use
  `overflow-wrap:anywhere`. e2e sends a 200-character link and checks every bubble stays inside the chat and nothing
  is wider than the phone.

## Screen reader

- The chat is a polite live log that adds lines (`role="log"`, `aria-live="polite"`, `aria-relevant="additions"`).
  e2e checks the first line is the same element after an answer, so only the new line is read.
- The hidden "קיסר:" and "אתם:" labels are now translated ("Caesar:", "You:", "Вы:", "قيصر:", "أنتم:").
- Switching language redrew the whole log, so a screen reader read the conversation again. Now the redraw happens
  with the live region off, and only the last line is added back with it on.

## Not checked here

- A real iPhone and a real Android phone. The e2e stand-ins follow what the browsers document; the phone test in
  `caesar/phone-test-checklist-13-12.md` should still open the keyboard in the chat on both.
- VoiceOver and TalkBack themselves. The markup is what they read; how each voices it is for the phone test.
