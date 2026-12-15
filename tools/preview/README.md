# tools/preview/

Developer pages, opened by hand in a browser to look at a screen or a state without going through the whole flow. No page of the site links to them, nothing deploys them as part of the app, and they send nothing to a server. Open them from a local server at the repo root (for example `node tools/perf/serve.mjs 8080`, then `http://localhost:8080/tools/preview/<page>`).

| Page | What it shows |
|---|---|
| `phone375.html` | the customer app in a 375 px phone frame |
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
| `admin-states.html` | the back office's loading, empty, error and offline states |
| `share-card.html` | the picture apps show when the customer link is shared: `?s=wide` (1200x630, saved as `share.jpg`) and `?s=square` (1200x1200, `share-square.jpg`). How to remake them is at the top of the file |
| `link-preview.html` | how the shared link looks in WhatsApp (big and small card), Facebook, X and iMessage, drawn from the tags in `index.html` and the picture in this copy, with checks on picture size and weight and on the words' length |
| `mail/` | the three mails (customer, rep, sign-up code): `node --experimental-strip-types tools/preview/mail/build.mts` writes them with made-up data to `mail/out/`, and `mail/view.html` shows them at phone and desktop width, light and dark |

`mail/out/` holds the last build, committed so the mails can be looked at without running anything. Rebuild it after a change in `supabase/functions/api/mail.ts`.
