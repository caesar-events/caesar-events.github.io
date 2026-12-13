# chat/

The matching chat on the customer's phone. It asks the few things that change the equipment list: kind of event, when, indoors or out, how food is served, style.

- `words.js` reads what the customer typed (event kinds, numbers, dates, season, seating, changes of mind). No screen.
- `questions.js` holds the fixed questions and replies. Data only; load after `words.js`.
- `chat.js` runs the conversation (`openChat()`), with model answers from the `advise` function and a rule-based fallback.

Load order in `index.html`: words.js → questions.js → chat.js, before the page script. What chat.js uses from the page is listed in `docs/structure.md` ("The chat's contract with the page"). The server prompt in `supabase/functions/advise/index.ts` repeats the seating words of `words.js`, so keep the two in step.
Tests: `tests/chat-unit.js`, `tests/chat-regression.js`, `tests/chat-robustness.test.js`.
