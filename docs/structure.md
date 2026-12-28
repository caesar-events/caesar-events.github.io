# Folder plan (done: every move below was merged by 12.12.2026)

Kept as the record of where each file came from. The current map is in `docs/handover.md`, section 1a.

Goal: a folder per subject, so a developer who opens the repo for the first time knows where each part lives.
Rules for every move: no behaviour change, `sh tools/test.sh` green after every PR, one subject per PR,
PRs go into `integration` only (never `main`), and the engine team (owner of `integration`) picks the quiet moment to merge.

## Target layout

```
/                     what GitHub Pages and phones need at the root (stays where it is)
  index.html          the customer app (address of the live site, cannot move)
  admin.html          back office
  brief.html          the CEO's quantity questionnaire
  accessibility.html  the accessibility statement
  accessibility-en.html, -ru, -ar  its translations (the Hebrew page is the binding text)
  manifest.webmanifest, favicon.ico, apple-touch-icon.png, share.jpg (link preview, absolute URL), .nojekyll
  README.md           Hebrew + English: what each folder is, tests, test vs live deploy, secret names
  package.json        only the test command
engine/               quantity engine and its data
spec/                 spec page, download and sending the order to the rep
viz/                  visualization, seat plan, 3D models
chat/                 the matching chat: words.js (reading what was typed), questions.js (the fixed questions), lang.js (English, Russian and Arabic lines, loaded only for a chat in another language), chat.js (the conversation)
ui/                   styles (ui.css); the screen flow is still the script inside index.html
assets/               pictures used by the pages
  products/           f-*.webp (one picture per product, "sun" and "far" light)
  icons/              app icons
supabase/
  functions/          edge functions (already here, unchanged: deploy names stay api, advise, visualize, pano)
  migrations/         database changes (already here)
  sql/                one-off SQL files
tests/                all tests (already here)
tools/                test.sh and helper pages for developers
  preview/            preview and measuring pages
docs/                 contract.md, crm.md, this file, deploy.md
```

## Every current file and its new home

| Now | Moves to | Phase | Paths that change with it |
|---|---|---|---|
| index.html, admin.html, brief.html, accessibility.html, accessibility-en/ru/ar.html | stay | - | - |
| manifest.webmanifest, favicon.ico, apple-touch-icon.png, share.jpg, .nojekyll | stay | - | - |
| README.md, package.json | stay (README rewritten) | 1 | - |
| docs/contract.md, docs/crm.md | stay | - | - |
| engine.js | engine/engine.js | 3 | script tag in index.html and tools/preview pages; tests' require paths; engine.js loads rules/catalog from engine/ |
| rules.json, catalog.json | engine/ | 3 | same as engine.js; index.html line that names rules.json |
| spec.js, order-send.js | spec/ | 4 | script tags; tests' require paths |
| viz.js, seatplan.js | viz/ | 5 | script tags; seatplan.js `require('./viz.js')` stays (same folder); tests |
| model-viewer.min.js | viz/ | 5 | `import('./model-viewer.min.js')` in index.html |
| m-*.glb, m-*.usdz (10 files) | viz/models/ | 5 | the `'m-'` base URL in index.html |
| f-*.webp (148 files) | assets/products/ | 6 | `src()` in index.html, `pic()` in admin.html, `img` in catalog.json |
| caesar-logo.png, venue.jpg, keisar-event.jpg (t-9f3k2q.jpg deleted 25.12) | assets/ | 6 | their src in index.html (checked: the products table holds no image paths, and functions name none) |
| icons/ | assets/icons/ | 6 | index.html and manifest.webmanifest |
| ui.css | ui/ui.css | 6 | link in index.html and tools/preview pages |
| sql/2026-12-11-catalog.sql | supabase/sql/ | 2 | none |
| supabase/functions/*, supabase/migrations/* | stay | - | - |
| tests/* | stay | - | require paths updated in the phase of the file they test |
| tools/test.sh, tools/sweep.js, tools/rules-from-brief.mjs, tools/chat-regression.json | stay | - | - |
| tools/*.html (chat-live, frames-preview, phone375, seatplan-measure, seatplan-preview) | tools/preview/ | 2 | their `../` paths become `../../` |
| models.js, before.jpg | deleted 25.12 (unused; Noam said yes) | - | - |
| the chat block inside index.html | chat/words.js, chat/questions.js, chat/lang.js, chat/chat.js | 7 | three script tags in index.html, loaded before the page script; tests/chat-unit.js and tests/chat-regression.js load the three files |
| the rest of the script inside index.html (screens, flow) | stays in index.html for now (a later ui/app.js) | later | - |

## Order of PRs

1. Docs only: this file, README in Hebrew and English, docs/deploy.md. No code touched.
2. Small tidy: sql/ into supabase/sql/, tool pages into tools/preview/, and the code of the `admin` and `brief`
   functions (running on Supabase, not in git today) copied into supabase/functions/ as it runs now.
3. engine/  4. spec/  5. viz/  6. assets/ and ui/  (each with short header comments on its main files)
7. chat/: the chat block cut into three files with no edits inside. Later, the screen flow may move to ui/app.js, owned by the UI team. The chat team's plan for that split is in the project notes (caesar/chat-folder.md).

Each move PR also adds a one-line comment at the top of every file it moves: what the file does and who calls it.

## Risks and how each is handled

- Open branches of other teams: git follows a moved file, so their edits still merge. A branch that adds a new
  reference to an old path (for example a new picture at the root) needs a rebase; each team gets a note when its
  subject moves.
- Live site: nothing reaches `main` from these PRs. When integration goes live, all paths move in one release.
  A phone that holds the old page in cache (GitHub Pages caches about 10 minutes) could miss a file in that window;
  the go-live merge is the moment to accept that, not a separate release.
- Edge functions: deployed by name from supabase/functions, which does not move.

## The chat's contract with the page

chat/chat.js uses these from index.html, and the chat tests give the same stand-ins: `$`, `esc`, `toast`, `track`, `stash`, `keep`, `analyze`, `closeSheet`, `nBar`, `jpegOf`, `S`, `P`, `CHAIRS`, `TABLES`, `EXTRAS`, `STYLES`, `COLORS`, `LAY`, `LIVE`, `TICKET`, `SID`, `MING`, `MAXG`, and optionally `specNow` with `window.CaesarSpec`. The page calls `openChat()`. Nothing in chat/ runs page code while it loads, so the three files can load before the page script.

The server prompt (supabase/functions/advise/index.ts) repeats the seating words of `seatingOf` in chat/words.js. Keep the two lists in step.
