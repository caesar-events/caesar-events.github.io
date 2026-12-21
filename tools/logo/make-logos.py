#!/usr/bin/env python3
"""Every Caesar logo file the site uses, made from the two pictures in assets/logo/source/ (design, 14.12.2026).

When Caesar sends the original logo:
  1. Export it as a PNG with a transparent background, at least 1000 px wide:
       assets/logo/source/wordmark.png        the long logo: CAESAR, the chair and the laurel
     and the round mark alone (the C in the laurel), at least 1024 px, on white or transparent:
       assets/logo/source/emblem-on-white.png
     (An SVG/AI/EPS/PDF file opens in Illustrator, Inkscape or Figma and exports to PNG. Keep the same file names.)
  2. Run:  python3 tools/logo/make-logos.py --live
  3. Open tools/preview/logos.html to see every result on light and dark, then commit.
Without --live it writes only the variants in assets/logo/ (safe for tweaking a variant); the files the site serves
(marked * below) are written only with --live, so a test run never swaps the live icons for placeholders.
No page, mail or PDF needs a change: they all point at the files this script writes.

Needs only Pillow (already on the build machine). Writes:
* assets/caesar-logo.png, assets/caesar-logo.webp           the logo on light backgrounds (pages, mails, PDF)
  assets/logo/caesar-logo-light.png/.webp                   the same, kept beside its variants
  assets/logo/caesar-logo-dark.png/.webp                    light letters, brighter gold, for dark backgrounds
  assets/logo/caesar-logo-mono-black.png, -mono-white.png   one colour, for print, stamps and single-colour use
  assets/logo/caesar-emblem.png, caesar-emblem-mono-black.png, caesar-emblem-mono-white.png
* favicon.ico (16, 32, 48), assets/icons/favicon-32.png     browser tab
* apple-touch-icon.png (180)                                iPhone home screen
* assets/icons/icon-192.png, icon-512.png                   Android home screen (manifest)
* assets/icons/icon-maskable-512.png                        Android shaped icons (mark inside the safe circle)
"""
import colorsys
import os
import sys

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, 'assets', 'logo', 'source')
OUT = os.path.join(ROOT, 'assets', 'logo')

# Colours. Light: as in the source. Dark: off-white letters (#F6F0E6) and a brighter gold (#D6B26E),
# both above 7:1 on the app's dark page (#141312). Mono: plain black / plain white.
DARK_INK = (0xF6, 0xF0, 0xE6)
DARK_GOLD = (0xD6, 0xB2, 0x6E)

# Where the mark sits on the square icons, measured from the icons we had (13.12), so a new source keeps the same look:
# the mark's longer side as a share of the icon, and how far below the middle its centre sits.
ICON_FILL = 0.80        # icon-192, icon-512, apple-touch-icon
MASKABLE_FILL = 0.64    # inside Android's safe circle (80% of the width)
ICON_DROP = 0.044       # the laurel is open at the top, so the mark sits a little low to look centred


def path(*p):
    return os.path.join(ROOT, *p)


def is_gold(r, g, b):
    _, s, _ = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    return s > 0.25


def bolder(a, gold):
    """At 174 px the laurel is a thin, soft line: in one colour or on dark it read as grey, so its edges get a little
    more cover. The letters are solid already and stay as they are."""
    return round(255 * (a / 255) ** 0.45) if gold else a


def recolour(im, ink, gold):
    """Each opaque pixel becomes `ink` (the letters and the chair) or `gold` (the laurel); the edges keep their softness."""
    out = Image.new('RGBA', im.size)
    px = []
    for r, g, b, a in im.getdata():
        if not a:
            px.append((0, 0, 0, 0))
            continue
        gl = is_gold(r, g, b)
        px.append((*(gold if gl else ink), bolder(a, gl)))
    out.putdata(px)
    return out


def one_colour(im, rgb):
    """The whole logo in one colour; the laurel gets the same extra cover as in the dark version."""
    out = Image.new('RGBA', im.size)
    out.putdata([(*rgb, bolder(a, is_gold(r, g, b))) if a else (0, 0, 0, 0) for r, g, b, a in im.getdata()])
    return out


def white_to_alpha(im):
    """A mark drawn on white becomes a mark on transparent. Cover comes from how far a pixel is from white, so the gold
    laurel (about 40% away from white) is fully solid and only the soft edges stay see-through; the edge colour is the
    pixel's own colour taken back off the white it was blended with."""
    im = im.convert('RGB')
    out = []
    for r, g, b in im.getdata():
        dist = max(255 - r, 255 - g, 255 - b)
        a = min(255, round(dist * 255 / 90))
        if a == 0:
            out.append((0, 0, 0, 0))
            continue
        f = a / 255
        un = lambda c: max(0, min(255, round(255 - (255 - c) / f)))
        out.append((un(r), un(g), un(b), a))
    o = Image.new('RGBA', im.size)
    o.putdata(out)
    return o


def trim(im):
    box = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    return im.crop(box) if box else im


def fit(mark, size, fill, drop=0.0, bg=None):
    side = round(size * fill)
    m = mark.copy()
    m.thumbnail((side, side), Image.LANCZOS)
    canvas = Image.new('RGBA', (size, size), bg or (0, 0, 0, 0))
    x = (size - m.width) // 2
    y = round((size - m.height) / 2 + size * drop)
    canvas.alpha_composite(m, (x, y))
    return canvas


def save(im, *p, rgb=False):
    f = path(*p)
    os.makedirs(os.path.dirname(f), exist_ok=True)
    if f.endswith('.webp'):
        im.save(f, 'WEBP', quality=90, alpha_quality=100, method=6)
    elif rgb:
        im.convert('RGB').save(f, optimize=True)
    else:
        im.save(f, optimize=True)
    print('  ' + os.path.relpath(f, ROOT), im.size[0], 'x', im.size[1])


def main():
    live = '--live' in sys.argv[1:]
    wm_file = os.path.join(SRC, 'wordmark.png')
    em_file = os.path.join(SRC, 'emblem-on-white.png')
    for f in (wm_file, em_file):
        if not os.path.exists(f):
            sys.exit('missing ' + os.path.relpath(f, ROOT) + ' (see the top of this file)')

    wm = Image.open(wm_file).convert('RGBA')  # not trimmed: the pages give the logo its width and height
    em_src = Image.open(em_file).convert('RGBA')
    has_alpha = em_src.getchannel('A').getextrema()[0] < 255
    em = trim(em_src if has_alpha else white_to_alpha(em_src))
    if wm.width < 1000:
        print('note: wordmark source is', wm.width, 'px wide; a placeholder until Caesar sends the original (1000 px or more)')

    print('wordmark')
    if live:
        save(wm, 'assets', 'caesar-logo.png'); save(wm, 'assets', 'caesar-logo.webp')
    save(wm, 'assets', 'logo', 'caesar-logo-light.png'); save(wm, 'assets', 'logo', 'caesar-logo-light.webp')
    dark = recolour(wm, DARK_INK, DARK_GOLD)
    save(dark, 'assets', 'logo', 'caesar-logo-dark.png'); save(dark, 'assets', 'logo', 'caesar-logo-dark.webp')
    save(one_colour(wm, (0, 0, 0)), 'assets', 'logo', 'caesar-logo-mono-black.png')
    save(one_colour(wm, (255, 255, 255)), 'assets', 'logo', 'caesar-logo-mono-white.png')

    print('emblem and icons')
    save(em, 'assets', 'logo', 'caesar-emblem.png')
    save(one_colour(em, (0, 0, 0)), 'assets', 'logo', 'caesar-emblem-mono-black.png')
    save(one_colour(em, (255, 255, 255)), 'assets', 'logo', 'caesar-emblem-mono-white.png')
    if not live:
        print('site files (logo, icons, favicon) left as they are: run with --live to write them')
        return
    white = (255, 255, 255, 255)
    save(fit(em, 180, ICON_FILL, ICON_DROP, white), 'apple-touch-icon.png', rgb=True)
    save(fit(em, 192, ICON_FILL, ICON_DROP, white), 'assets', 'icons', 'icon-192.png', rgb=True)
    save(fit(em, 512, ICON_FILL, ICON_DROP, white), 'assets', 'icons', 'icon-512.png', rgb=True)
    save(fit(em, 512, MASKABLE_FILL, ICON_DROP, white), 'assets', 'icons', 'icon-maskable-512.png', rgb=True)
    fav = fit(em, 256, 1.0)
    save(fav.resize((32, 32), Image.LANCZOS), 'assets', 'icons', 'favicon-32.png')
    fav.save(path('favicon.ico'), sizes=[(16, 16), (32, 32), (48, 48)])
    print('  favicon.ico 16, 32, 48')


if __name__ == '__main__':
    main()
