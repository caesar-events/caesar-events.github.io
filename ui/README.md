# ui/

- `ui.css`: every style of `index.html`, `admin.html` and `brief.html` (colours, type, components, screens).
- `dark.css`: the same tokens for a phone in dark mode; `index.html` loads it only when the phone asks for dark (`media="(prefers-color-scheme: dark)"`). The rep desk keeps its own dark block inside `admin.html`.
- `ui-notes.md`: the longer "why it looks this way" notes for parts of `ui.css`. They live here, not in the CSS, so the phone downloads less; each has a one-line pointer in `ui.css`.
- `catalog.js` and `catalog.css`: the "all of Caesar's equipment" sheet and "דגם אחר" (another chair or table model), loaded only on the event screen. They read the site catalog in `assets/products/site/`.

The screen flow itself is the script inside `index.html`.

Look and words: `docs/style-guide.md` and `docs/ux-glossary.md`. Every state can be seen without the server in `tools/preview/states.html`. The design tests are `tests/design-*.test.js` (the same piece looks the same everywhere: `tests/design-same-everywhere.test.js`). Speed and accessibility are checked on every PR (`.github/workflows/speed.yml`).
