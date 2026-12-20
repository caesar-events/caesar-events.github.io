# assets/logo/

Every version of the Caesar logo, made from one place: the two files in `source/` and the script
`tools/logo/make-logos.py`. To see them all on their backgrounds, open `tools/preview/logos.html`.

**All of these are placeholders.** We only have the small logo from the old site (174 px wide), so every file here is
made from it and looks soft when large. When Caesar sends the original (SVG, AI, EPS or PDF, or a PNG at least 1000 px
wide with a transparent background), swap it in as described below and every file is made again.

| File | Used for | Status |
|---|---|---|
| `caesar-logo-light.png` / `.webp` | the logo on light backgrounds (app, emails, PDF) | placeholder |
| `caesar-logo-dark.png` / `.webp` | the logo in dark mode (`ui/dark.css`, the dark block in `admin.html`) | placeholder |
| `caesar-logo-mono-black.png` | one colour, black: printing, stamps | placeholder |
| `caesar-logo-mono-white.png` | one colour, white: on a photo or on gold | placeholder |
| `caesar-emblem.png` | the emblem alone (C in a laurel) | placeholder |
| `caesar-emblem-mono-black.png`, `caesar-emblem-mono-white.png` | the emblem in one colour | placeholder |
| `../caesar-logo.png` / `.webp` | the logo the pages load today (same picture as the light one) | live file, left as it is |
| `../icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `favicon-32.png` | home-screen and tab icons (see `../icons/README.md`) | live files, left as they are |
| `/apple-touch-icon.png` (180), `/favicon.ico` (16, 32, 48) | iPhone home screen, browser tab | live files, left as they are |

The script can also make the live files again; this branch kept the current ones so nothing customers see changes until
the original logo arrives.

## Swapping in the original

1. Put the wordmark (letters and laurel, transparent background) in `source/wordmark.png`, and the emblem on white in
   `source/emblem-on-white.png`. A vector file is turned into a PNG first, at least 1000 px wide.
2. Run `python3 tools/logo/make-logos.py --live` from the repo root (needs Pillow). Without `--live` it only rewrites the variants in `assets/logo/`, never the logo, icons and favicon the site serves, so a test run can't swap them for placeholders.
3. Check `tools/preview/logos.html`, run `sh tools/test.sh`, and open a PR.

The pages always show the logo at 174 × 62, so a new wordmark should keep that shape (about 2.8 : 1), or the `width` and
`height` in the pages change with it.
