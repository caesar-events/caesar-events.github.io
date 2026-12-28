# ui.css notes

The longer explanations behind parts of `ui/ui.css`, moved here from the CSS so the phone downloads less (home page speed budget, 26.12). Each section has a one-line pointer with the same title in `ui.css`. Nothing here is loaded by the app.

## List pictures fade in on first load

List pictures fade in on first load (with UX #283).
UX #283 marks a list picture .ld when it loads or fails, and marks one
that loaded before right after each redraw, before paint. So only a
picture seen for the first time fades in; a tap never makes the list
blink. If a load is ever missed, the picture still shows after 3s.

## Guests and sign-up spacing

Guests and sign-up spacing (checked at 360 and 430).
Guests: the explainer line was the only right-aligned text on a centred
screen, and the slider left a 70px hole above "more than 100 guests".
Sign-up: the inline "what we keep" link is a button, so its 12px touch
padding made its line 24px taller than the line above it. The negative
margin keeps the 44px tap area but lets the lines sit evenly.

## The full-screen chat keeps its lines at the bottom

**Changed 28.12 (release 12):** the new chat look starts the conversation at the top and grows it down, as in the sketch Noam approved; the opening question sits in the middle. ui/v2-screens.css switches the spacer off for `#sheetBody.full #chat`. Lines still don't move when the answers or the dots under the chat change, because they hang from the top now. What follows is the older reasoning.

The full-screen chat keeps its lines at the bottom without moving them (14.12). Before, the first line's margin-top:auto
pushed the lines down, so every new line, and every time the answer buttons came or went, moved the lines already there
(layout shift 0.141 in the speed walk, chat answers -> event list). Now an empty block as tall as the chat sits above
the first line, the chat always scrolls, and chatPin in chat/chat.js keeps it at the end. A move by scrolling is not a
layout shift, and the screen looks the same as before. The lines flow from the top (flex-start): with flex-end the part
that overflows sits above the chat, where it can't be scrolled to, and the lines kept moving (0.329 in the first try).
The chat can take keyboard focus (tabindex in chat.js), since it always scrolls.

## Home screen small links

design, first 10 seconds (13.12): the home screen's small links ("פרטיות · נגישות", and on a return visit "להתחיל אירוע חדש") share one row under the sentence.
Each was its own block, so with two links the dot stood alone on a line of its own. The paragraph wraps: the sentence takes the full width, the links and dots the next row.

## Loading states on every button kind

Loading states the same on every button kind.
The spinner (aria-busy) now also works on the AR button and the white "3D" button, takes the button's own text colour
(it was white on the white secondary button, so it could not be seen), and a busy button is never faded even if it is also disabled.
With reduced motion the ring stays still. Other loading states already match: the arranging screen's gold step circles,
the picture wait card, the chat typing dots, and pictures that fade in (#257).

## Sample venue thumbnail

Sample venue thumbnail (UX #272).
UX put a small picture of the sample venue inside the "מקום לדוגמה"
button on the photo screen. Shown as a 32px round photo beside the
words, so the button reads as "try it with this place" at a glance
without growing taller than the gallery button next to it.

## Later fixes found at 375, 768 and 1280

Later fixes found at 375, 768 and 1280:
- the waiting list: a finished step carries the class "done", which also matched the sent screen's own rule (centred, 28px on top),
so the gap under a finished step was twice the gap under the others; the steps keep one even gap and start at the right
- the sent screen: the line about the rep under the next steps reads from the right like the steps above it, not centred
- the seating plan on the spec screen is a card like the cards around it (white, the same corners and soft edge) and spans
the column on a tablet; the drawing keeps its own size in the middle, so its words do not grow
- a short centred note (the guests screen, under the picture) breaks into even lines instead of leaving one word on the last

## The order line when the season changes

design 13.12 (with UX #340): when the event date changes the season, the order list redraws and the line under the date
(#ckupd, "hint upd") says what changed; its "לראות ברשימה" link marks the new row with .just.
- the row gets the same soft gold ring as a just-changed product card, and a still ring with reduced motion
- the line stays in the page empty (so a screen reader hears it when it fills) and takes no room until then
- with text it reads in ink at medium weight, a little stronger than a plain hint, with a small gold mark; no warning colour

## Accessibility walk, 13.12

design 13.12 (accessibility walk with UX #343):
- the guests − / + buttons look 36px but answer a 44px tap, like the zoom and compare buttons on the picture
- a screen title that gets focus when the screen changes (tabindex=-1) shows no ring: it is not something to press,
and a ring around a title after every step would read as a fault

## Left-to-right screens

Left-to-right screens (design 14.12). After the chat the customer's screens follow the chat's language, so English and
Russian run left to right (dir="ltr" on <html> or on any wrapper). Spacing and placement above use start/end
(padding-inline, inset-inline...) and mirror by themselves; what can't be written that way is here:
- arrows that point "forward" or "back" turn around (scale, so it adds to any transform or animation on them)
- sweeps that run "the way the page reads" run the other way, bars fill from the other side
- fields typed left to right (email, phone, code) line up with the page's start
Not mirrored on purpose: the event picture and anything drawn on it in place (the pieces in the scene, the seating
plan), since those show the real room; the decorative photos on the home hero; the up arrow that sends in the chat.
Check with tools/preview/ltr.html.

## Result screen: the picture strip

Result screen (design 20.12): the picture scrolls away and a small strip takes its place at the top (vMini in index.html).
top:-10px covers the screen's 10px top padding, as .stick does.
With the picture no longer pinned, the drawing on the photo can use the full width (UX walk: it was ~235 px wide at 360).

## The floating items bar

the floating "פריטים ברשימה" bar: the page fades out at the bottom of the screen behind it, so no line of text shows
half-cut around the pill or between it and the phone's own bottom bar (Noam's phone 25.12). The fade sticks to the
screen's bottom edge just under the bar, takes no room of its own and lets taps through

## The take-the-photo-again notice

the "take the photo again" notice (photo check 25.12). On the photo screen the big camera tile right under it is the way to
take another photo, so the notice keeps only "continue without a picture". On the guests screen its button is the white one
with a line, so the gold "continue" stays the one main button there
