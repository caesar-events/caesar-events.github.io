#!/usr/bin/env python3
"""The product cards under the picture (coordinator 28.12, for design): the best few site pieces to offer in each row, per kind
of event, and a check of the pictures. Reads engine/site-catalog.json and assets/products/site/*.jpg, writes
engine/card-picks.json. Needs Python 3 with Pillow. Run: python3 tools/card-picks.py

Our own ranking, not the CEO's: it follows his "most ordered" pieces and kits where they say something (rules.json kits,
advise's "most ordered" line), the white set as the default (contract.md, 28.12), and plain sense per kind of event.
A pick never repeats what the list already holds: each pick carries "covers" (the app or engine ids it stands for), and the
page skips a pick when its id or any id in covers is already chosen. No prices (Noam 22.12)."""
import hashlib, json, os, re
from collections import defaultdict
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
items = json.load(open('engine/site-catalog.json', encoding='utf8'))['items']
html = open('index.html', encoding='utf8').read()
APP = set(a or b for a, b in re.findall(r"(?:'([a-z0-9-]+)'|\b([a-z][a-z0-9]*)):\{n:'", html))  # the app's own pieces (index.html P)

# --- 1. the picture check ---------------------------------------------------------------------------------------------------
def look(i):
    p = i.get('img')
    if not p or not os.path.exists(p):
        return {'photo': 'none'}
    b = open(p, 'rb').read()
    im = Image.open(p)
    w, h = im.size
    g = im.convert('L').resize((64, 64))
    px = list(g.getdata()) if not hasattr(g, 'get_flattened_data') else list(g.get_flattened_data())
    m = sum(px) / len(px)
    var = sum((x - m) ** 2 for x in px) / len(px)
    out = {'w': w, 'h': h, 'md5': hashlib.md5(b).hexdigest()}
    if min(w, h) < 300:
        out['photo'] = 'small'           # under 300 px on its short side: soft on a card
    elif var < 60:
        out['photo'] = 'faint'           # a white or clear piece on white: reads weakly on a white card
    else:
        out['photo'] = 'good'
    return out

shown = [i for i in items if not any(a in APP for a in (i.get('app_ids') or []))]
seen = {}
for i in shown:
    i['_look'] = look(i)
    h = i['_look'].get('md5')
    if h:
        seen.setdefault(h, []).append(i['id'])
for i in shown:
    h = i['_look'].get('md5')
    if h and len(seen[h]) > 1:
        i['_look']['same_photo_as'] = [x for x in seen[h] if x != i['id']]

# --- 2. the rows and what each kind of event wants first --------------------------------------------------------------------
def row_of(i):
    n, g, sc = i['name'], i['group'], i.get('site_category', '')
    if g == 'seating' and re.match(r'^(הדום|שרפרף|פוף)', n): return 'lounge'
    if g == 'tables' and 'סלון' in n: return 'lounge'
    if g == 'service' and sc.startswith('מזנונים, ברי משקאות ודלפקים'): return 'buffet'
    if re.search(r'קיסר קד"מ|במות ובינויים', sc): return None          # stages and building work: never a card
    return g if g in ROWS else None

ROWS = ['lounge', 'bar', 'buffet', 'comfort', 'decor', 'textile', 'tableware', 'service', 'kitchen']
KINDS = ['wedding', 'mitzvah', 'brit', 'henna', 'birthday', 'family', 'company', 'enlist', 'bachelorette', 'toast', 'mimouna', 'holiday', 'other']

# words a row wants first, for every kind; then the kind's own words on top
BASE = {
    'lounge': [(r'^סט ספות|^מערכת ישיבה|^ספ[הת]', 3), (r'^כורס', 2.5), (r'^סט|פינת', 1.5), (r'^הדום', 0.5), (r'^שולחן', -0.5)],
    'bar': [(r'^בר', 3), (r'^שולחן', 2), (r'^כיסא', 1)],
    'buffet': [(r'^מזנון', 3), (r'^דלפק|^עגלת', 1.5), (r'^דיספלי', 1)],
    'comfort': [(r'שמשי', 2.5), (r'מאוורר|מצנן', 2), (r'פטריי|מנורת', 2), (r'גזיבו', 1.5)],
    'decor': [(r'עששית|פמוט', 2.5), (r'ואזה|אגרטל|כד', 2), (r'מגש', 1.5), (r'^סט|פינת', 1.5), (r'בקבוק', 0.5)],
    'textile': [(r'מפ[הות]', 3), (r'שטיח', 2), (r'כריות', 1.5)],
    'tableware': [(r'צלחת|צלחות', 3), (r'כוס יין|כוס מים|כוסות|גביע', 2.5), (r'סכו"ם|מזלג|סכין|כף', 2), (r'קערה|קערת', 1.5), (r'אספרסו|טקילה|וויסקי|ברנדי|קוניאק|שוט|ליקר', -2)],
    'service': [(r'עמדת|דוכן|קאונטר|דלפק', 2.5), (r'קרון', 2), (r'מעמד|תיבת', 1.5)],
    'kitchen': [(r'תנור|טאבון', 2.5), (r'מקרר|גסטרונום', 2), (r'פלאנצ|שפינג|סיר', 1.5)],
}
KIDS = r'פוף|הדום|ילד|ישיבה נמוכה|מחצלת|כרית'
KIND = {
    'wedding': [(r'לבן|שמנת|לואי|זהב|קטיפה', 1.5), (r'שמפניי?רה|גביע', 1)],
    'mitzvah': [(KIDS, 1.5), (r'לבן|שמנת', 1)],
    'brit': [(r'לבן|שמנת', 1.5), (r'מגש|אירוח', 1)],
    'henna': [(r'מרוקאי|נחושת|עששית|פליז|כריות|קטיפה|שטיח', 2)],
    'birthday': [(KIDS, 1.5), (r'בר', 0.5)],
    'family': [(r'עץ|אלון|כפרי|ספסל', 1.5), (r'שמשי', 1)],
    'company': [(r'מונקו|בית קפה|אלון', 2), (r'^שולחן בר|^כיסא בר', 1.5), (r'שחור|לבן', 0.5)],   # the CEO's company kit (rules.json company-100)
    'enlist': [(r'^שולחן בר|^כיסא בר|פוף', 1.5)],
    'bachelorette': [(r'ורוד|זהב|קטיפה|שמפניי?רה', 1.5)],
    'toast': [(r'^שולחן בר|^כיסא בר|גביע|כוס', 1.5)],
    'mimouna': [(r'מרוקאי|נחושת|מגש|פליז|עששית', 2)],
    'holiday': [(r'עץ|אלון|כפרי|לבן', 1)],
    'other': [],
}
SKIP_KIND = {  # never first in that kind's rows
    'brit': r'כוס טקילה|וויסקי|שוט',
    'mitzvah': r'כוס טקילה|וויסקי|שוט',
    'birthday': r'כוס טקילה|וויסקי|שוט',
}

def stem(n):   # one card per piece, not one per colour: "ספת לונה לבנה" and "ספת לונה אפורה" are one stem
    w = n.split()
    return ' '.join(w[:2]) if len(w) > 1 else n

def score(i, kind, row):
    n = i['name']
    s = sum(v for r, v in BASE[row] if re.search(r, n)) + sum(v for r, v in KIND.get(kind, []) if re.search(r, n))
    q = i['_look'].get('photo')
    s += {'good': 1.0, 'faint': 0.2}.get(q, -10)
    if i['_look'].get('same_photo_as'): s -= 1
    if i.get('size'): s += 0.3
    if kind in SKIP_KIND and re.search(SKIP_KIND[kind], n): s -= 10
    return s

pool = defaultdict(list)
for i in shown:
    r = row_of(i)
    if r: pool[r].append(i)

N = 6
picks = {}
for kind in KINDS:
    picks[kind] = {}
    for row in ROWS:
        ranked = sorted(pool[row], key=lambda i: (-score(i, kind, row), i['name']))
        out, stems = [], set()
        for i in ranked:
            if score(i, kind, row) < 1 or stem(i['name']) in stems: continue
            stems.add(stem(i['name']))
            out.append({'id': i['id'], 'name': i['name'], 'thumb': i.get('thumb'), 'covers': i.get('app_ids') or [], 'photo': i['_look']['photo']})
            if len(out) == N: break
        picks[kind][row] = out

photo = []
for i in shown:
    L = i['_look']
    if L.get('photo') != 'good' or L.get('same_photo_as'):
        photo.append({'id': i['id'], 'name': i['name'], 'row': row_of(i), 'photo': L.get('photo'), **({'size': f"{L['w']}x{L['h']}"} if 'w' in L else {}), **({'same_photo_as': L['same_photo_as']} if L.get('same_photo_as') else {})})
count = {k: sum(1 for i in shown if i['_look'].get('photo') == k) for k in ('good', 'faint', 'small', 'none')}

json.dump({
    'version': 1,
    'note': 'Built by tools/card-picks.py from engine/site-catalog.json (28.12). picks[kind][row]: up to 6 site pieces, most relevant first, each a different piece (not a colour of one already listed). Skip a pick whose id or any id in covers is already on the list. photo: good, faint (a white or clear piece on white), small (under 300 px), none. Our ranking, not the CEO\'s; no prices.',
    'shown': len(shown), 'photo_count': count, 'rows': ROWS, 'kinds': KINDS,
    'picks': picks, 'photo_check': photo,
}, f := open('engine/card-picks.json', 'w', encoding='utf8'), ensure_ascii=False, indent=1)
f.write('\n'); f.close()
print('shown', len(shown), count, 'issues', len(photo))
