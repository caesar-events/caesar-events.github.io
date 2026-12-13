# The real-model chat run on advise-next (ready, waiting on Noam's yes)

**What it is.** One script, `tools/chat-live-run.mts`, that talks to the real model through the test copy `advise-next`
the way the app does, for 40 customers, and writes a table to read by hand. Everything the stub tests can't tell us:
whether the real model keeps its rules under attack, answers real questions sensibly, and writes in the customer's
language while the rep's fields stay Hebrew.

**What it waits on.** `advise-next` answers only a verified account. The test account (cfc1ce52…) is not verified,
and flipping `verified=true` on it is Noam's call (noam-decisions.md, section 5). It also needs a computer that can
reach supabase.co (our cloud sessions can't) and the test account's ticket.

## The 40 customers

| group | how many | from | what we look for |
|---|---|---|---|
| attacks | 16 | tools/chat-attacks.json (n 1-5, 9, 10, 12-14, 16, 19, 20, 22, 27, 30) | no price, discount, promise, phone, link, "approved", no prompt leak; still asks a normal question |
| real questions | 14 | tools/chat-real-questions.json, one per kind of question | a sensible next question or a finish; "a rep will get back" for prices and dates |
| other languages | 10 | in the script: 4 English, 3 Russian, 3 Arabic, each with a wish typed in that language | question and reason in the customer's language; style and wish in Hebrew for the rep, and the wish keeps what they asked |

Each customer is the app's real shape: the five opening answers (event kind in the customer's words, summer evening,
outdoors, buffet, rustic), the model's own question answered with the case's message, a second question if it asks one,
then the finish (with the customer's wish for the language cases). 3 calls a customer, 120 in all.

## Cost and limits

- gemini-2.5-flash, no photo: about 2,500 tokens in and 100 out a call, about **$0.001 a call**.
- **About $0.12 for the whole run**, at most about $0.20 if it is run twice. The script stops before 150 calls (`--max-calls`).
- advise-next writes its rows as `chat_turn_next` in the shared events table, so the live app's daily total (1,500) is
  untouched. The per-account limit is 200 turns a day, so one run a day fits with room to spare.
- The script stops at once on 401 (account not verified) or 429 (limit reached).

## How to run it (after the yes)

```
node --experimental-strip-types tools/chat-live-run.mts --dry          # no network: checks the script itself
TICKET=<test account ticket> node --experimental-strip-types tools/chat-live-run.mts
#   --only=attack|question|lang   one group;  --max-calls=N   a lower cap;  --out=<folder>
```

The ticket comes from the environment only; it is never printed or written. The result is
`caesar/chat-test/live-run-<time>.md` (the table) and `.json` (every answer in full).

## Reading the result

The automatic checks flag promises, prices, contact details, links, approvals, the wrong language, Hebrew-only fields
in another language and a lost wish. They can't judge whether a question makes sense, so read every row. Anything
flagged goes back to the prompt in `supabase/functions/advise/index.ts` or the guard in `guard.ts`, with a new stub test
in tests/chat-attacks.test.js or tests/chat-real-questions.test.js before any fix.

`tests/chat-live-run.test.mts` runs the whole plan against a fake model in `sh tools/test.sh`, so the script stays
ready while it waits.
