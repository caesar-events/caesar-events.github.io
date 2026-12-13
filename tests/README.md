# tests/

Every test. Run them all with `sh tools/test.sh` (or `npm test`). It needs Node 22.6+ and installs nothing.

- `*.test.js`, `*.test.cjs`, `*.test.mjs`: the pages, chat, engine, spec, viz, security policy and accessibility.
- `*.test.mts`: the server functions. Each runs the real handler against the in-memory database in `tools/fake-supabase.mts`, with no network.
- `security-guards.test.js` fails if a security fix is undone; `csp.test.js` fails if a page loads an outside script.
- `tidy.test.mjs` keeps the house style in `.editorconfig` (LF, UTF-8, no trailing spaces, final newline) and fails if `node_modules/` or a backup file (`*.ceb`) is committed.

One test: `node --experimental-strip-types --no-warnings tests/api-handler.test.mts`. Which test covers which function: `docs/handover.md`, section 4.
