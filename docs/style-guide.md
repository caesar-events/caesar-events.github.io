# Visual style guide · מדריך סגנון

Written by the UI design team on 13.12.2026 for the developer who takes over the Caesar Events app.
Everything here lives in one file, `ui/ui.css`. Its first block (`:root`) holds the tokens below, and its header comment lists the sections in order.
Rule of thumb: use a token (`var(--…)`) or an existing component class. Don't add a new colour, size or shadow.

The look follows caesarevents.com: light grey page, gold buttons, near-black ink, Heebo for Hebrew, softly rounded photos.
The app is Hebrew, right to left, and built for phones first.

| Phone: opening page | Phone: result | Phone: product cards | Phone: spec |
|---|---|---|---|
| ![](style-guide/phone-home.jpg) | ![](style-guide/phone-result.jpg) | ![](style-guide/phone-cards.jpg) | ![](style-guide/phone-checkout.jpg) |

Computer (1280 px wide, inside Caesar's site):

![](style-guide/desktop-result.jpg)

---

## 1. Colours

| Token | Value | Use |
|---|---|---|
| `--c-gold` | `#B18E66` | Primary buttons, selected marks, the one accent. **Fills only**, always with dark text on it. |
| `--c-gold-press` | `#A07D56` | Pressed gold, selected card border, focus marks. |
| `--c-gold-deep` | `#7E6039` | Gold **words** on light backgrounds (5.8:1 on white). |
| `--c-gold-light` | `#E0C39C` | Gold words on dark backgrounds (cart bar, dark sheets). |
| `--c-gold-soft` | `#F3ECE2` | Selected backgrounds, quiet badges, the pressed state of white buttons. |
| `--c-sand` | `#DED7C7` | Background behind the demo phone. |
| `--c-ink` | `#1F1F1F` | Text, dark buttons, cart bar, toast. |
| `--c-on-gold` | `#1E1710` | Text on a gold fill. |
| `--c-page` | `#F6F6F6` | Screen background. |
| `--c-paper` | `#FFFFFF` | Cards, sheets, white buttons. |
| `--c-mute` | `#6B6863` | Secondary text (4.9:1 on the page). |
| `--c-line` / `--c-line-strong` | `#E6E2DB` / `#D3CEC5` | Hairlines and dividers; outline of white buttons. |
| `--c-field` | `#8A857E` | Form field border (passes 3:1 for a field edge). |
| `--c-ok` / `--c-warn` | `#2E7D57` / `#B3452C` | Success and error text; `--c-warn` is also the border of a field whose error message shows under it. |
| `--c-scrim` | `rgba(20,19,21,.5)` | Behind an open sheet. |

Contrast rule (WCAG AA): gold `#B18E66` is only 3:1 on white, so it is never used for text. Gold text uses `--c-gold-deep`, or `--c-gold-light` on dark.
Older names (`--accent`, `--bg`, `--ink`, `--stage` and so on) are aliases that point at these tokens. Prefer the `--c-…` names in new code.

## 2. Type

Font: `--font-ui` = Heebo, then Rubik, then Arial (files in `assets/fonts`). Body text is `--t-md` at line height 1.5.

| Token | Size | Typical use |
|---|---|---|
| `--t-xs` | 12.5 px | Notes, captions, small print, badges' neighbours |
| `--t-sm` | 14 px | Secondary lines, product descriptions, toast, links |
| `--t-md` | 15.5 px | Body text, chips' bold, chat bubbles |
| `--t-lg` | 17 px | Buttons, cart bar, lead paragraphs |
| `--t-xl` | 20 px | Tile titles, card prices |
| `--t-2xl` | 26 px | Sheet titles, totals label |
| `--t-3xl` | 32 px | The big total |

Weights: `--w-reg` 400, `--w-med` 500, `--w-semi` 600, `--w-bold` 700, `--w-black` 800 (screen titles and the brand).
Kept off the scale on purpose: 11 px badges, 16 px form fields (iPhone zooms in below 16 px), icon glyphs on round buttons, and the hero titles.
The "type scale" section near the end of `ui.css` maps every text selector to one of these seven sizes. Add a new selector there rather than writing a pixel size.

## 3. Spacing, size and shape

| Spacing | `--s-1` 4 · `--s-2` 8 · `--s-3` 12 · `--s-4` 16 · `--s-5` 20 · `--s-6` 24 · `--s-8` 32 px |
|---|---|
| Heights | `--h-control` 52 px (buttons, fields) · `--h-touch` 44 px (smallest tap target) |
| Radii | `--r-sm` 12 · `--r-md` 16 · `--r-lg` 20 (photos, cards, cart bar) · `--r-xl` 28 (sheets, tiles) · `--r-pill` 999 (buttons, chips) |
| Shadows | `--sh-card` (hairline, cards) · `--sh-float` (dark buttons, bars, toast) · `--sh-gold` (gold buttons) |
| Focus | `:focus-visible` = 3 px `--c-gold-deep` outline; fields use `--ring` (soft gold glow) |

Screen side padding on a phone is 22 px. Every tappable thing is at least 44 × 44 px.

## 4. Components

**Buttons.** One system, four kinds. All press the same way (a little smaller, a shade darker) and are disabled the same way (faded, flat).

| Kind | Classes | Look |
|---|---|---|
| Primary | `.btn`, `.vb.go`, `.vzb.go`, `.arb` | Gold pill, dark label, gold shadow. One per screen. |
| Dark | `.btn.dark`, `.vb` | Ink pill, white label ("לשמור או לשתף"). |
| Secondary | `.vb.alt`, `.alt .lnk`, `.b3d` | White pill with a 1.5 px line ("הדמיה נוספת"). |
| Text | `.lnk`, `.chipb.ghost` | Grey, underlined ("פרטיות", "מהתחלה"). |

Small button: add `.sm`. Busy: set `aria-busy="true"` on the button, and the label is replaced by a spinner. Disabled: the `disabled` attribute.

**Chips** (`.chipb`): white pill, 44 px high, thin line; answers in the chat and filters. Bold words inside a chip are gold-deep.

**Product cards** (`.rail .it`, `.list .itm`): white card, `--r-lg`, product photo on a light tile, name in bold, one grey line, quantity at the bottom.
Selected card: 2 px `--c-gold-press` border and a gold round check (✓). Not selected: a white round "+".
Category headings carry a short gold bar at the start, and a grey hint ("בוחרים אחד").

**Badges** ("הוספנו", "לאישורכם"): small `--c-gold-soft` pill with gold-deep text.

**Fields** (`.f input`, `select`): 52 px, radius 14, `--c-field` border on the page grey; on focus, a white fill, gold-press border and `--ring`.

**The picture** (`.shot`): `--r-lg` corners and a deep soft shadow. Labels on the photo ("הדמיה להמחשה", "הגדלה") are dark translucent pills; the compare switch is a dark pill with a white thumb.

**Cart bar** (`.cartbar`): ink, `--r-lg`, 58 px, gold count circle on the right, gold-light arrow. It stays at the bottom of the screen.

**Swipe to send** (`.swipe`, `.knob`): ink track, gold knob. Used only for sending the spec to the rep.

**Sheets** (`.sheet`): white panel with `--r-xl` top corners sliding up over the scrim. The chat is a full sheet (`.sheet>div.full`).
- A piece's sheet shows its picture in a panel on top (`.sheet .big`): a drawing on the page grey, a photo from Caesar's site (`img[data-lg]`) on white with a hairline, so a photo shot on white never looks like a small square on grey.
- The tablecloth is the only piece with colour swatches (`COLORED` in index.html). Add a piece there only when Caesar's site sells it in those colours.

**Toast** (`.toast`): ink, radius 14, short message near the bottom. It sits above the cart bar or the swipe control when the screen has one, and low at the bottom when it doesn't, so it never covers the screen's main button. A warning toast (`data-k=warn`) is deep brick `#6B2A20` with a white "!" and is kept for things that stopped working right now (no connection, the chat didn't open). Toasts are for passing news; anything the person has to act on is a notice.

**Notices** (`notice()` in index.html, `.notice`): a white card with a round icon on the right, a bold title and one short muted line, with any buttons under them.
- Gold (tone `''`) is information. Warm red (tone `prob`) means something went wrong. A clock icon on gold means "wait": the daily picture limit is gold with a clock, not red, because nothing went wrong.
- The title says what happened ("ההדמיה לא נוצרה", "המפרט עוד לא נשלח"); the line under it says what to do and never repeats the title.
- The notice sits next to the thing it is about: under the picture for the picture, on the photo screen for the photo, right above the swipe control for a spec that didn't send. A failed send is not a mistake in a field, so it never paints a field red.
- Lines in notices, the picture's wait card and toasts use `text-wrap:pretty`, so no single word sits alone on the last line.
- On Caesar's site (wide layout) the pinned picture gives up height when a notice is under it, so the notice and its buttons stay on screen.
- An empty search ("לא מצאנו ציוד בשם הזה") is the same card with a gold magnifier (`.lnone.lempty`), in the whole catalog, "דגם אחר" and the list search. No bare grey lines for an empty state.

**Waiting**: the picture keeps its frame and blurs under a white card (`.vwait`) with a gold progress line, the step it is on, and one muted line on how long it usually takes. The swipe control turns gold while the spec sends and says "שולחים לנציג…" in ink beside the spinner. No-connection is the warm strip at the top (`#offbar`) that stays until the connection is back.

Every state can be seen without the server: open `tools/preview/states.html` (on a pushed branch, through raw.githack.com) and pick it from the list; "מחשב" shows Caesar's wide layout.

**Step bar** (`.stepbar`): five thin segments under the logo, gold for done.

**Loading** (`.skel`): a soft grey shimmer in the shape of what is coming.

## 5. Motion

Easing for everything: `--ease` = `cubic-bezier(.2,.8,.2,1)`. Durations stay short.

| What | Time |
|---|---|
| Button press (scale .98) | 0.12 s |
| Colour and shadow changes | 0.15 s |
| Toast in | 0.28 s |
| Sheet up / down | about 0.3 s |
| Chat bubble, chip, new picture fade-in | 0.25 – 0.5 s |
| Step done tick | 0.34 s, small overshoot |

Every animation has a `prefers-reduced-motion: reduce` rule that turns it off or makes it instant. Add one for any new animation.

## 6. Screen sizes

| Width | What happens |
|---|---|
| up to 639 px | The phone layout, full screen. Tiny phones (under 16em) and short screens are handled with `@container` rules near the end of `ui.css`. |
| 640 – 860 px | Tablet: the same layout in a centred column up to 600 px wide; sheets open centred, up to 640 px. |
| 861 px and up | The demo shows a phone frame next to a short pitch (`.stage`, `.pitch`). |
| 1100 px and up, inside Caesar's site (`.hosted`) | Computer layout (from PR #320): no phone frame, a centred 560 px column, sheets and the chat open as a centred window, and on the result screen the picture stays on one side while the product list scrolls on the other. |

Phones and the demo are not affected by the computer rules: they only apply with `.hosted` and at 1100 px or wider.

## 7. Checking changes

- Run `sh tools/test.sh` before every push.
- `tools/preview/` holds small pages for looking at the app at fixed phone sizes (`phone375.html`, `frames-preview.html`), at the computer layout of Caesar's site in demo mode (`hosted-desk.html`, open it in a window 1100 px or wider) and at single parts (seat plan, photo check, email templates in `mail/`).
- Check a change on a small phone (375 px), a large phone (430 px), a tablet (768 px) and a computer (1280 px and 1440 px, in `hosted-desk.html`), with large text on, and once with reduced motion.
