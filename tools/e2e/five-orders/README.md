# tools/e2e/five-orders

Five whole orders, offline: chat (rules chat, no model), engine, spec and its saved file, picture plan, and the real api in memory (`tools/e2e/five-server.mts`). `compare.js` checks that every item, count, date and request agrees everywhere, with no price. Nothing is sent and nothing is paid.

Run from the repo root: `sh tools/e2e/five-orders/run.sh` (outputs in `$FIVE_OUT`, default `/tmp/five/`). The orders are in `sc.json`; `ar.js` is the Arabic one. The same checks run offline in `tests/five-orders-fixes.test.mts`.
