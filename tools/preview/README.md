# tools/preview/

Developer pages, opened by hand in a browser to look at a screen or a state without going through the whole flow. No page of the site links to them, nothing deploys them as part of the app, and they send nothing to a server. Open them from a local server at the repo root (for example `node tools/perf/serve.mjs 8080`, then `http://localhost:8080/tools/preview/<page>`).

| Page | What it shows |
|---|---|
| `phone375.html` | the customer app in a 375 px phone frame |
| `phone.html` | the customer app in a phone frame of any size (`?w=390&h=844`, default 390×844); with `?cls=1` a badge measures layout jumps (CLS), leaving out the half second after a tap, and names the element that moved |
| `frames-preview.html` | the app's screens side by side, portrait and landscape |
| `hosted-desk.html` | the app on a desktop, framed the way it would sit on Caesar's site |
| `site-entry.html` | a plain stand-in website showing where the app button goes (home banner, header button and phone bottom bar, product card, after the contact form, small strip) with its `?from=site&place=` links; the pictures in the website guide come from it. Not Caesar's real site |
| `first-paint.html` | the first moment on a slow phone (what shows before scripts run) |
| `states.html` | loading, empty and error states of the customer app |
| `chat-live.html` | the chat on its own, for trying answers by hand |
| `seatplan-preview.html`, `seatplan-measure.html` | the seat plan (`viz/seatplan.js`) at many guest counts, and its measurements |
| `photo-check.html` | loads the product pictures linked from Caesar's site and checks them against the picture server's rules |
| `model-compare.html` | blind A/B judging of the picture model comparison: pick the folder the comparison wrote (`results.json` and the pictures, kept with the project files, never in this repo), score each picture on five checks, then reveal which model made it. Reads the files locally, sends nothing |
| `a11y-audit.html` | contrast and tap-target sizes across the app's colours and buttons |
| `admin-desk.html` | the rep page on a desktop with a lot of sample data |
| `admin-spec.html` | the rep's spec page with sample data |
| `ltr.html` | the customer screens in Hebrew and left to right (English or Russian) side by side, at the same state, for the chat team's English and Russian screens: the words stay Hebrew, only the direction changes |
| `admin-states.html` | the back office's loading, empty, error and offline states |
| `spec-print/` | the customer's downloaded spec as A4 pages (print styles, one column per page, the browser's own page breaks) for engine cases from 10 to 600 guests, a full note, portrait, landscape and square pictures, the seating diagram (rows, long and round tables), and a stress case past one page, and the 150- and 600-guest cases in English, Russian and Arabic (`mid-150-ru`, `big-ar`...). `?case=<name>` shows one case at full size. The running header and page count (@page margin boxes) show only in a real print |
| `mail/` | the three mails (customer, rep, sign-up code): `node --experimental-strip-types tools/preview/mail/build.mts` writes them with made-up data to `mail/out/`, and `mail/view.html` shows them at phone and desktop width, light and dark |

`mail/out/` holds the last build, committed so the mails can be looked at without running anything. Rebuild it after a change in `supabase/functions/api/mail.ts`.
