# ui/v2-app.css, notes

The comments that used to sit in ui/v2-app.css (direction 2 applied to the real screens), kept here so the customer's download stays small.

- ===================================================================== Caesar Studio, direction 2 on the real screens (UI design, night 27-28.12.2026) Loaded after ui.css and v2.css, before dark.css. It moves the app's existing screens to the new look without changing what they do: the old tokens point at the new ones, the shared components (buttons, chips, cards, the list, the sheet) are restyled, and the computer gets its own layout instead of a phone in a frame. dark.css still wins in dark mode (it comes later and swaps the same tokens). Preview of the target: tools/preview/direction/index.html =====================================================================
- 1. the old tokens, pointed at the new ones (light mode)
- = --v2-paper
- secondary text, 7.5:1 on the page
- gold words, 5.9:1
- 2. base
- 3. buttons: one shape, calmer shadow
- 4. the opening
- the small line over the headline: plain words, no pill
- the three short lines read as one quiet sentence, not a numbered strip
- the drawing: an empty garden in gold lines, where their place will be (no example picture, Noam 26.12)
- the order on a phone: logo, drawing, words, button, languages at the bottom (no empty band over the drawing)
- 5. the computer: its own layout, not a phone in a frame (Caesar's site, 1024px and up) ---------- The opening is two columns (the words, the drawing). From the photo on, forms keep one calm column, and the result puts the picture large on the left with the list beside it; the chat opens as a panel on the right with their place beside it. Phones, tablets and the demo link are untouched.
- the opening: words on the right, the drawing on the left, the languages at the bottom
- one calm column for forms, the result split in two, sheets as a centred window (as on Caesar's site from 1100px)
- the result: the picture large on the left, pinned; the list and the button on the right
- 6. the chat: the studio speaks in plain large lines, the customer's answers are soft gold notes ---------- Fewer boxes: the studio's line has no bubble, only the answers they gave do. Ready answers are pills that wrap to their words (not a grid of tall boxes), the field is one calm row with an ink send button.
- on a computer the chat is a panel on the right; the screen behind slides left and stays readable, not hidden under a grey cover
- 7. forms: the photo, sign-up and the code, on the page itself (no card around the fields)
