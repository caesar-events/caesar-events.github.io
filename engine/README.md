# engine/

The quantity engine: event in, full equipment list out. Pure, with no screen and no network.

- `engine.js` is the engine (works in the browser and in Node).
- `rules.json` holds every number (ratios, seating share, seasons), taken from the CEO's questionnaire (`tools/rules-from-brief.mjs`).
- `catalog.json` holds product names, pictures and prices.

The `api` function runs its own copy, in `supabase/functions/api/engine/`, to rebuild every order on the server. After any change here, run `sh tools/sync-engine.sh`; a test fails if the copies differ. The output shape is fixed in `docs/contract.md`.
Tests: `tests/engine*.test.js`.
