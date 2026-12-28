# tools/walk

Offline walks through the chat with written test lines (none from a real chat). No server, no model, no cost.

- `walk-20.js`: 20 whole chats, from the first sentence to the list, played as different kinds of customers. Flags a question about something already answered, an empty reply, the same reply twice, or a price with a number. Run: `node tools/walk/walk-20.js [out.md]` (lines in `walk-20.json`).
- `first-100.run.js`: 100 ordinary first sentences through the rules chat: what is read wrong and what is asked (`first-100.json`).
- `read-rules.js`: the 23 open answers for the free-text read check (#971) through the rules alone (`read-30.json`).

They all use `tools/chat-harness.js`.
