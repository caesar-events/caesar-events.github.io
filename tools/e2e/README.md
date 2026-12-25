# tools/e2e/

`flow.mjs`: the whole customer flow in a real headless browser (Playwright, Chromium), with every outside request blocked or answered by fake replies inside the script, so nothing reaches a server and nothing costs money.

- What it walks: home → photo → guests → sign-up → chat → list → spec → sent, on 360, 390 and 414 px phones, once with the sample place and once with an uploaded photo; the resume flow; and the rep page's main actions.
- Who runs it: the `e2e` job in `.github/workflows/tests.yml`, on every push and PR. On failure the job uploads screenshots (artifact `e2e-failure`).
- Run it yourself: serve the repo root as CI does (`python3 -m http.server 8080`, or `node tools/perf/serve.mjs 8080`), install the pinned tools (`npm ci --ignore-scripts`, then `npx playwright install chromium`), then `node tools/e2e/flow.mjs http://localhost:8080`.

`real-server.mts`: the real api and admin functions for flow.mjs's live send. It reads the order body the page posted, signs up as the page's customer to get a real ticket, hands the page's body to the real api handler (in-memory database, mail answered there), and checks the rep got the spec, the customer got a copy and the rep desk lists it with the page's guests, address and date. `tests/e2e-bridge.test.mjs` checks the bridge itself without a browser.

`pano.mjs`: the 360 view on an iPhone engine (WebKit, iPhone 13) and an Android one (Chromium, Pixel 7), with the 360 server's reply made up in the script and sent after a slow-network delay. It checks the wait is read out, the picture fills the height and moves sideways from its middle, only sideways moves are taken (no page zoom, no swipe back past the end), turning the phone keeps the same spot in view, the phone's back button closes it, and ✕ closes it with the focus back on the button that opened it. Same job, after `flow.mjs`; it needs `npx playwright install chromium webkit`.

`viz-errors.mjs`: the picture's error states on an iPhone (WebKit, 390 px and 360 px) and an Android phone (Chromium), in Hebrew, Russian, Arabic and English: the daily limit (with and without an earlier picture), pictures paused, a photo the server can't use, a photo too small, no free floor, one failure, two in a row, no connection, and a picture still on its way; and the normal states (before a picture, while it's made, ready, from before a change) for their buttons and waiting box. Each state is set on the page as the app sets it after the server's answer; nothing leaves the page. It checks the state's box is there, nothing is wider than the phone, and every button under it is inside the screen, at least 44 px high, shows all its words, and is not covered. Same job, after `pano.mjs`.

`viz-strip.mjs`: the result screen's picture strip (design 20.12) on the same phones and languages: hidden at the top, shown at the top of the screen once the picture scrolls away, inside the width, 70 px high, words not cut and in the customer's language, not covered, moving nothing on the page; a tap brings back the full picture and the strip goes away. Same job, after `viz-errors.mjs`.

`viz-zoom.mjs`: the picture in full screen on an iPhone (WebKit) and an Android phone (Chromium), in Hebrew and Russian: it opens as a dialog with the focus on ✕, the whole picture fits, ✕ is 44 px and not covered, two taps zoom in and two more back out, turning the phone and back fits the picture again, and ✕ closes it with the focus back on the zoom button. Same job, after `viz-strip.mjs`.

`spec-doc.mjs`: the customer's saved file (spec/spec.js documentHTML), as tools/preview/spec/out holds it in Hebrew, English, Russian, Arabic and with the biggest list, in Chromium. Each prints on one or two A4 pages, fits a 360 px phone with nothing past its width, shows the letterhead's date, the line under the title and the three next steps, and reads in the right direction. Same job, after `viz-zoom.mjs`.

