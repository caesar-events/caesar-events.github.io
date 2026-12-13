# assets/fonts/

The typefaces the pages use, served from the site itself (no font service, so each page's CSP stays closed).

| File | What it is | Who loads it |
|---|---|---|
| `heebo-*.woff2` | Heebo, the text of the customer app, the back office and the accessibility statement, split by script (hebrew, latin, latin-ext, math, symbols) so a phone downloads only what a page shows | `@font-face` rules in the `<style>` at the top of `index.html`, `admin.html` and `accessibility.html` |
| `rubik-*.woff2` | Rubik, used only by the CEO questionnaire | `@font-face` in `brief.html` |
| `OFL.txt`, `OFL-Rubik.txt` | the SIL Open Font License of each typeface; it must ship with the fonts | nobody (licence text) |

To add a script or a weight, add the file here and a matching `@font-face` with its `unicode-range` in each page that needs it.
