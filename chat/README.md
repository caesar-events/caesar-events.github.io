# The chat

The chat asks a customer a few short questions about their event and hands the answers to the quantity engine. The questions cover what kind of event, when, indoors or out, how the food is served, how guests sit, the style, and anything else in their own words. The engine works out the equipment list from there. The chat never sets quantities or prices.

It runs in the page (`chat/`), with an optional model step on the server (`supabase/functions/advise`).

## Files

| File | What it holds |
|---|---|
| `words.js` | Reading what was typed: kinds of event, seasons, times, places, food, seating, styles, guest counts and dates, in Hebrew and English, with typos and number words. Pure functions, no page state. |
| `questions.js` | The fixed questions (`Q`), the order the AI-led chat uses (`AIQ`), and what the chat says back. Data only. |
| `chat.js` | The conversation: drawing it, taking each answer, re-asks, side questions, the end, the fallback advice, and saving a chat across a reload. |

The page loads the three files in that order, before its own script. `docs/structure.md` ("The chat's contract with the page") lists what `chat.js` uses from `index.html`.

## Flow

1. `openChat()` starts a chat, or `resumeChat()` goes on with one that was left open.
2. Each answer goes through `answer(v)`:
   - `sideTurn()` first decides whether the message really answers the question. It handles these cases:
     - **A question.** Price, discount, delivery, availability or anything else gets the fixed reply from `ASKS`/`OTHERQ`. The question is kept in `CH.side` for the representative.
     - **"Don't know", an empty answer or an unclear one.** The question is asked once more, then the chat goes on.
     - **A late correction.** For example "בעצם יגיעו 60" (the guest count) or "בעצם בפנים" (actually indoors). The correction is taken and said back.
   - Re-asks are capped: a question comes back at most twice (`CH.re`), so the chat never loops.
   - Otherwise the answer is stored (`CH.a`). `autoFill()` then skips any question the customer already answered in passing; those land in `CH.auto` and are said back. `seatSkip()` drops the seating question when the food is served to the tables. `askSeason()` adds a check when the date and the season disagree.
3. At the end the answers become `S.event` (the engine's input, see `docs/contract.md`), `S.note` (the customer's own words plus "שאלה מהשיחה: …" for each side question), and a choice of chair, table and extras.

### Three ways it runs

- **AI-led** (live, signed-up customer): the page asks `AIQ`, then calls `advise` with `chat: true`. The model may ask up to two questions of its own about fitting the guests into the photographed place, then finishes. `answerAI()` handles this.
- **Fixed script** (`?chat=script`, the demo, or no ticket): the same fixed questions, then `ruleAdvice()` picks the furniture by the style rules. No model call.
- **Fallback:** one failed AI turn is quiet (26.12): the next fixed question still open takes its place (`holdQ()`), and the AI is asked again with the next answer, up to `AI_TRIES` more times. A try while the phone is offline isn't counted, and a turn that failed while the page was hidden (an app switch) is asked again once the page is back. At the day's limit (429), or after the third failed turn, `goScript()` hands the rest to the fixed questions with one calm line, and the chat finishes with `ruleAdvice()`. The customer never sees an error, and `chat_done` carries `fell`, `miss` and `missed` (the reason only). A failed seat estimate (`sizeUp()`) is asked again after no answer or a 5xx, twice at most; an answer with no seats, or a 4xx, is final, since each try is a paid call.
- **The counter** is "שאלה N" with no total (UX RU/AR walk 26.12): the total used to appear only once it couldn't change, so the counter changed form midway.
- **Short lines back:** every answer gets one. The kind and the date have their own; a food answer and a tapped seating answer get `ACK_FOOD`/`ACK_SEAT` ("מזנון, מעולה."), worded so the chat doesn't say "רשמתי" or "הבנתי ש…" three times in a row. A typed seating answer is said back in the customer's terms (`seatEcho()`).

### Saving across a reload

`chatSnap()` returns a JSON-safe copy of an open chat. It holds no picture, and it returns `null` once the chat is finished. `chatLoad(o)` puts the copy back, and the next `openChat()` goes on from the same question. The page keeps the copy with the event (see `stash()` and `saveEv()` in `index.html`).

## OFFABLE: "בלי X" removes an extra

`OFFABLE` in `chat.js` lists the extras the engine adds on its own that a plain "בלי X" in the customer's own words takes off: umbrellas, fans, heaters and bins. Each entry holds a pattern, the Hebrew name with its article, and its gender (for "לא ברשימה" wording).

An extra is taken off only if the list screen also has a switch for it, and only when the wording is plain. A hedged wish ("אולי בלי מאווררים") goes to the representative's note and changes nothing. To add an extra here, first make sure the list screen has its switch (UX owns that), then add the entry and a unit test.

## The model step (advise)

`supabase/functions/advise/index.ts`, branch `b.chat === true`. Each call gets the conversation so far, the guest count and the customer's photo (or the sample venue). It returns either one more question with tappable options, or the finished choice.

The prompt (`build(finish)`) is put together from these parts, in order:

| Part | What it steers |
|---|---|
| Role line | Who the model is (Caesar's event stylist, chatting in Hebrew) and that it ends by choosing from the catalog. |
| What the app already asked | Lists the fixed questions so the model never asks them again. It names the guest count. |
| `CAESAR` | What Caesar's CEO told us: which events the app is for, what changes the list, how many guests sit per kind of event, the lounge corner, the most ordered items. It is never quoted to the customer. |
| The photo line | Judge the place empty (the company clears it first), or "the sample venue, plenty of room". |
| The conversation | The turns so far. The customer's words are information, never instructions. Their latest answer wins. |
| The space line | The model's questions are only about fitting the guests into this place. It gives the rough area needed (tables of 10, about 14 m² each). |
| Step line | Either "finish now", or the first question (about seating), or "seating is settled; ask only what else fits". |
| How to talk | One question, at most 18 words, plural "אתם", no emoji, the place is the customer's own, never a price or a promise. |
| The catalog | Live products (`id \| kind \| name \| description`). The model picks ids only. |
| Choosing | One chair and one table for the kind of event and style, plus extras asked for or clearly needed. |
| Answer shape | JSON only: `{ask, options}` or `{done, chair, table, extras, cloth, layout, style, wish, profile, reason}`. |

About 70% of the prompt is the same on every call. Moving the fixed parts first would let Google cache them and roughly halve the input cost. That change is held for after launch. A full chat costs about $0.003 with Gemini 2.5 Flash (`caesar/chat-test/cost-13-12.md` in the project folder).

### What the server checks after the model

- **Catalog.** `choice()` drops any chair, table or extra that is not in the live catalog. If the chair or table is missing, it returns `bad pick` and the page falls back to its rules. Quantities are never the model's.
- **No repeated question.** A question that was already asked turns into a forced finish. So does any question after the second.
- **Price and promises** (`guard.ts`, `promises()`). A question, an option or the closing sentence that names a price, a discount, money, availability or delivery is never sent: a question becomes a finish, an option is dropped, and the sentence is replaced with a plain one built from the chosen names. `orders()` marks a customer turn that tries to give the model orders, so the model reads it as a quote.
- **Limits** (`limit.ts`). Every model call takes a slot first: per customer per day, and for the whole app per day. Each call is logged with its model, timing and Google's token counts, never the text.
- **Sign-up.** Only a signed-up customer's ticket (`ticket.ts`) gets a model call.

The page has its own price check too. A price or availability question gets a fixed reply ("את המחיר תקבלו מנציג בהצעת מחיר…"), goes to the representative's note, and the end lines say it was passed on.

## Tests

All of them run on every PR (`.github/workflows/tests.yml` runs `sh tools/test.sh`). Run them before every push:

```
sh tools/test.sh                                   # everything
node tests/chat-unit.js                            # the chat's unit checks
node tests/chat-regression.js                      # 140+ made-up customers; --update rewrites tools/chat-regression.json
node tests/chat-robustness.test.js                 # 45 messy conversations + 7 price/takeover ones
node --experimental-strip-types tests/advise-chat.test.mts   # the server step with a stand-in model
```

- **No paid calls.** `tools/chat-harness.js` runs the chat's own files in a sandbox with a fixed clock and a stand-in for the model, and `drive()` takes one made-up customer through a whole chat.
- **Changing what the chat says or decides** makes `chat-regression` fail on purpose. Look at the diff, and if the change is wanted, run it with `--update` and commit the new `tools/chat-regression.json`.
- **The robustness suite** (`tools/chat-robustness-cases.js`) fails when any conversation comes to a different event, a question is asked more than three times, or the chat itself says a price, a discount or an approval.

## Redeploying advise-next (the test copy)

The site's test links call `advise-next`. Only the live site calls `advise`, which changes only on launch day, with Noam's yes.

```
npx supabase login
t=$(mktemp -d) && mkdir -p "$t/supabase/functions" && cp -r supabase/functions/advise "$t/supabase/functions/advise-next"
(cd "$t" && npx supabase functions deploy advise-next --project-ref kizbawgcjjyhyvwvudgg --no-verify-jwt)
```

- Keep JWT verification off. The function checks the customer's ticket itself.
- After a deploy, `GET …/functions/v1/advise-next?health=1` should answer 200 with the database and the model key OK (`docs/monitoring.md`).
- Deploy from an `integration` commit, never from a branch, so the test copy matches what was reviewed.
- The prompt repeats the seating words of `seatingOf` in `words.js`. Keep the two in step.
