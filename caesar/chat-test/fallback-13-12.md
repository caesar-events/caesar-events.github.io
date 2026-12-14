# What the customer sees when the smart chat can't answer (chat team, 13.12)

Task from the coordinator, 13.12 18:22Z. Branch `chat-fallback`, on top of `chat-realq` (#453).

## Before

- Any failure of the smart chat (`advise`) quietly switched to the fixed questions, but the customer saw no line about it.
- A slow reply had a 15 second wait.
- A reply with no question and no "done" was used as is. The chat then stood still.
- If the chat dropped after the first smart question, the fixed questions it fell back to started at the wish, so seating and style were never asked.
- The rep never knew the chat had fallen back.

## After

| What happens | How the app sees it | Reason id |
|---|---|---|
| advise takes more than 8 seconds | the request times out (`AI_WAIT=8000`) | `slow` |
| advise is down, or answers with an error | network error, or any non-OK answer (401 after one new sign-in try) | `down` |
| advise is at the daily cap of 1,500 | answer 429 | `cap` |
| the customer goes offline mid-chat | `navigator.onLine === false` before the call, or the fetch fails while offline | `offline` |
| a reply cut off halfway | the body is not valid JSON, or has neither `done` nor a question | `cut` |

In every case:

1. The chat stays in the same place and goes on with the fixed questions it has not asked yet (by key), so no answer is lost and nothing is asked twice. After AI turn 1 or 2 that means seating, then the wish (style too when the smart chat skipped it).
2. One calm line is added under the last reply, once, in the customer's language:
   - he: "העוזר החכם לא עונה כרגע, אז נמשיך בשאלות קצרות. כל מה שעניתם נשמר."
   - en: "The smart assistant isn't answering right now, so let's go on with a few short questions. Everything you answered is saved."
   - ru and ar: translated in `chat/questions.js`.
   - When offline: "נראה שהחיבור לאינטרנט נפל. נמשיך בשאלות קצרות, וכל מה שעניתם נשמר." (and the same in en, ru, ar).
3. The smart chat is not called again in that chat.
4. The style picker at the end (it calls advise too) is skipped for `slow`, `cap` and `offline`, because it would fail the same way. For `down` and `cut` it is tried once, as before.
5. The spec carries `event.fallback` with the reason id. The api keeps only a known id (`FALLBACK_IDS`).
6. The rep sees it:
   - Rep mail, in the top box under the language line, for example: "הצ'אט החכם הגיע למכסה היומית, והלקוח המשיך בשאלות הקבועות. כדאי לוודא את הפרטים בשיחה."
   - Plain text mail: the same line.
   - CRM: `event.details.fallback` (id or `null`) and `event.summary.fallback` (the line).
   - Back office line: "הצ'אט החכם לא ענה".

## Found on the way and fixed

- Russian and Arabic seating and style answers ("все сидят", "بوهو") were not read in the fixed questions: added to `GLOSS` in `chat/words.js` (no lookbehind).
- The short thank-you line after the event kind ("מזל טוב!", "נשמע נהדר.") showed in Hebrew in en/ru/ar chats: added to the translations.

## Tests (no model calls, all in `tools/test.sh`)

- `tests/chat-fallback.test.js`: 66 chats. Five failures plus 3 network shapes (offline, timeout, network) × 4 languages × the failure on AI turn 1 or 2, a resume-from-snapshot check and a good chat that must not show the line. Each checks: the reason, the calm line once and in the right language, no Hebrew in en/ru/ar chats, the next questions, no lost answers, `ev.fallback`, the AI not called again, and the picker called 0 or 1 times.
- `tools/chat-harness.js`: the fetch stub can now fail as offline, timeout or network, return a cut body, or a status.
- `tests/chat-unit.js`: test 2 now expects seating after the drop (it used to jump to the wish).
- `tests/deliver.test.mts`, `tests/admin-extras.test.mts`, `tests/api-spec-paths.test.mts`: the rep line, the CRM id, unknown ids and keys like "constructor" dropped.

## Not tested here

- A real slow or capped advise. That would need live model calls on advise-next, which wait for Noam's yes.
