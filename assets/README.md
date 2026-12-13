# assets/

Files the pages show.

- `products/` has one picture per product (`f-*.webp`), named in `engine/catalog.json`.
- `icons/` has the app icons (favicon, home-screen icons, maskable icon), named in `manifest.webmanifest`.
- `fonts/` has Heebo and Rubik, self-hosted, with their licences (OFL).
- The logo, the sample venue photo and the other page pictures sit at this level.

The pages' security policy loads fonts and pictures only from this site, so a new file goes here, not on another host.
