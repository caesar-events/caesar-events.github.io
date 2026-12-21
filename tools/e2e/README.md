# tools/e2e/

`flow.mjs`: the whole customer flow in a real headless browser (Playwright, Chromium), with every outside request blocked or answered by fake replies inside the script, so nothing reaches a server and nothing costs money.

- What it walks: home → photo → guests → sign-up → chat → list → spec → sent, on 360, 390 and 414 px phones, once with the sample place and once with an uploaded photo; the resume flow; and the rep page's main actions.
- Who runs it: the `e2e` job in `.github/workflows/tests.yml`, on every push and PR. On failure the job uploads screenshots (artifact `e2e-failure`).
- Run it yourself: serve the repo root as CI does (`python3 -m http.server 8080`, or `node tools/perf/serve.mjs 8080`), install the pinned tools (`npm ci --ignore-scripts`, then `npx playwright install chromium`), then `node tools/e2e/flow.mjs http://localhost:8080`.

`real-server.mts`: the real api and admin functions for flow.mjs's live send. It reads the order body the page posted, signs up as the page's customer to get a real ticket, hands the page's body to the real api handler (in-memory database, mail answered there), and checks the rep got the spec, the customer got a copy and the rep desk lists it with the page's guests, address and date. `tests/e2e-bridge.test.mjs` checks the bridge itself without a browser.

`pano.mjs`: the 360 view on an iPhone engine (WebKit, iPhone 13) and an Android one (Chromium, Pixel 7), with the 360 server's reply made up in the script and sent after a slow-network delay. It checks the wait is read out, the picture fills the height and moves sideways from its middle, only sideways moves are taken (no page zoom, no swipe back past the end), turning the phone keeps the same spot in view, the phone's back button closes it, and ✕ closes it with the focus back on the button that opened it. Same job, after `flow.mjs`; it needs `npx playwright install chromium webkit`.
