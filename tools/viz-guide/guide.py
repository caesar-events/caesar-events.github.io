# Guide picture experiment (viz, 27.12): the app places every piece on the floor; the model would only render it.
# Free: no model calls. Usage: python3 -I guide.py <case> <out_dir>
import math, sys, json, os
from PIL import Image, ImageDraw
REPO = "/home/claude/caesar-events.github.io"
REAR = "/mnt/project-files/caesar/guide-check/rear/nap-rear.png"  # one-time rear view of the white Napoleon chair (27.12)
P = REPO + "/assets/products/"
# real sizes in metres: (width across the picture, depth, height); widths from engine/floor-sizes.json where known
SIZE = {"tb-oval": (2.4, 1.2, 0.76), "tb-round": (1.6, 1.6, 0.76), "chair": (0.43, 0.43, 0.95),
        "bar": (1.8, 0.6, 1.1), "buffet": (2.0, 0.7, 0.95), "sofa": (2.4, 0.9, 0.75), "arm": (0.8, 0.8, 0.75), "coffee": (0.5, 0.5, 0.5)}
CUT = {"tb-oval": "f-oval-c-sun", "tb-round": "f-round-c-sun", "chair-f": "f-nap-f-sun", "chair-b": REAR if os.path.exists(REAR) else "f-nap-b-sun", "chair-q": "f-nap-q-sun",
       "bar": "f-bar-sun", "buffet": "f-counter-sun", "sofa": "f-sofa-sun", "arm": "f-arm-sun", "coffee": "f-coffee-sun"}
COL = {"tb-oval": (230, 60, 60), "tb-round": (230, 60, 60), "chair": (60, 110, 230), "bar": (240, 170, 30), "buffet": (40, 170, 90),
       "sofa": (170, 70, 200), "arm": (170, 70, 200), "coffee": (120, 70, 40)}
CASES = {
  # floor: the floor's outline in the photo (pixels), marked by hand here; the app would need the customer's taps or a check for it
  "S1": {"photo": "/mnt/project-files/caesar/real-place-check/sample-empty/venue-empty.jpg", "horizon": 640, "floor": [(0, 712), (560, 716), (896, 806), (896, 1200), (0, 1200)],
         "lounge_floor": [(0, 712), (896, 712), (896, 1200), (0, 1200)], "tables": 3, "table": "tb-oval", "chairs": 21, "extras": ["bar", "bar", "buffet", "sofa", "arm", "arm", "coffee"]},
  "S3": {"photo": "/mnt/project-files/caesar/chat-test/lawn.jpg", "horizon": 748, "floor": [(170, 862), (1400, 862), (1400, 1400), (0, 1400), (0, 1110), (440, 1080), (440, 900)],
         "tables": 3, "table": "tb-oval", "chairs": 20, "extras": ["bar", "buffet"]},
  "S4": {"photo": "/mnt/project-files/caesar/real-place-check/sample-empty/venue-empty.jpg", "horizon": 640, "floor": [(0, 712), (560, 716), (896, 806), (896, 1200), (0, 1200)],
         "lounge_floor": [(0, 712), (896, 712), (896, 1200), (0, 1200)], "tables": 5, "table": "tb-oval", "chairs": 40, "extras": ["bar", "buffet", "sofa", "arm", "arm", "coffee"]},
  "S60": {"photo": "/mnt/project-files/caesar/real-place-check/sample-empty/venue-empty.jpg", "horizon": 640, "floor": [(0, 712), (560, 716), (896, 806), (896, 1200), (0, 1200)],
         "lounge_floor": [(0, 712), (896, 712), (896, 1200), (0, 1200)], "tables": 6, "table": "tb-round", "chairs": 60, "extras": ["bar", "buffet", "buffet"]},
  "S5": {"photo": "/mnt/project-files/caesar/real-place-check/sample-empty/venue-empty.jpg", "horizon": 640, "floor": [(0, 712), (560, 716), (896, 806), (896, 1200), (0, 1200)],
         "tables": 12, "table": "tb-round", "chairs": 120, "extras": ["bar", "bar", "buffet", "buffet", "buffet"]},
}
class Cam:
    # a phone held level at 1.5 m; focal length about 0.6 x the picture's diagonal (a 26 mm main lens); horizon at mid height unless given
    def __init__(s, W, H, horizon=None, h=1.5, fdiag=0.6):
        s.W, s.H, s.cx = W, H, W / 2; s.f = fdiag * math.hypot(W, H); s.yh = H / 2 if horizon is None else horizon; s.h = h
    def to_img(s, X, Z, Y=0.0):  # world: X right, Z forward, Y up from the floor
        return (s.cx + s.f * X / Z, s.yh + s.f * (s.h - Y) / Z)
    def to_floor(s, x, y):
        Z = s.f * s.h / (y - s.yh); return ((x - s.cx) * Z / s.f, Z)
def inside(pt, poly):
    x, y = pt; c = False
    for i in range(len(poly)):
        (x1, y1), (x2, y2) = poly[i], poly[(i + 1) % len(poly)]
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1): c = not c
    return c
def fits(cam, poly, X, Z, w, d, past_edge=False):
    def on(p):
        x, y = p
        if past_edge and (x < 0 or x > cam.W - 1):
            if abs(X) * cam.f / Z > cam.W * 0.3: return False  # the piece's centre stays well inside the frame
            x = min(max(x, 0), cam.W - 1)
        return inside((x, y), poly)
    return all(Zc > 0.5 and on(cam.to_img(Xc, Zc)) for Xc in (X - w / 2, X + w / 2) for Zc in (Z - d / 2, Z + d / 2))
TUCK = 0.22  # a chair's centre from the table's edge: tucked in, as set for dinner
def chairs_for(kind, n, X, Z):
    w, d, _ = SIZE[kind]; out = []
    # view: f = faces the camera (chair behind the table), b = its back to the camera, q = a side view that faces left (mirrored when it must face right)
    if kind == "tb-round":
        r = w / 2 + TUCK
        for i in range(n):
            a = 2 * math.pi * i / n + math.pi / n; dx, dz = r * math.sin(a), -r * math.cos(a)
            view = "b" if dz < -0.45 * r else "f" if dz > 0.45 * r else "q"
            out.append((X + dx, Z + dz, view, view == "q" and dx < 0))
        return out
    ends = 2 if n >= 6 else 0; side = n - ends; far = (side + 1) // 2; near = side - far
    for cnt, dz, view in ((far, d / 2 + TUCK, "f"), (near, -d / 2 - TUCK, "b")):
        for i in range(cnt): out.append((X - w * 0.38 + w * 0.76 * (i + 0.5) / cnt, Z + dz, view, False))
    if ends: out += [(X - w / 2 - TUCK + 0.05, Z, "q", True), (X + w / 2 + TUCK - 0.05, Z, "q", False)]
    return out
def bbox(cam, X, Z, w, d, h):
    pts = [cam.to_img(X + sx * w / 2, Z + sz * d / 2, sy * h) for sx in (-1, 1) for sz in (-1, 1) for sy in (0, 1)]
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]; return (min(xs), min(ys), max(xs), max(ys))
def hidden(b, others):
    # the share of b hidden by boxes nearer the camera (rough: the largest single overlap)
    area = max(1e-6, (b[2] - b[0]) * (b[3] - b[1])); worst = 0
    for o in others:
        ix = max(0, min(b[2], o[2]) - max(b[0], o[0])); iy = max(0, min(b[3], o[3]) - max(b[1], o[1])); worst = max(worst, ix * iy / area)
    return worst
def spread(cam, poly, n, w, d, h, taken, zmin, zmax, step=0.25, walk=0.9):
    """Up to n spots for a block w x d (metres, its chairs and a walkway included): near first, each clearly separate in the picture."""
    out = []
    cands = [(x / 4, z / 4) for z in range(int(zmin * 4), int(zmax * 4)) for x in range(-160, 161)]
    cands = [(X, Z) for X, Z in cands if fits(cam, poly, X, Z, w - walk, d - walk)]  # the piece itself on the visible floor; its walkway may run out of the frame
    for _ in range(n):
        best = None
        for X, Z in cands:
            if any(abs(X - a) < (w + aw) / 2 and abs(Z - b) < (d + ad) / 2 for a, b, aw, ad, _ in taken): continue
            bb = bbox(cam, X, Z, w * 0.8, d * 0.8, h)
            hid = hidden(bb, [t[4] for t in taken if t[1] < Z])  # only what stands in front can hide it
            if hid > 0.5: continue
            if any(hidden(t[4], [bb]) > 0.3 for t in taken if t[1] > Z): continue  # and it may not hide what already stands behind it (the bar hid the sofa)
            score = Z + 6 * hid + 0.15 * abs(X)
            if best is None or score < best[0]: best = (score, X, Z, bb)
        if not best: break
        _, X, Z, bb = best; taken.append((X, Z, w, d, bb)); out.append((X, Z))
    return out
def plan(c, cam):
    poly = c["floor"]; kind = c["table"]; tw, td, _ = SIZE[kind]; n = c["tables"]; zmin = c.get("zmin", 5.5)
    per = [c["chairs"] // n + (1 if i < c["chairs"] % n else 0) for i in range(n)]
    gw, gd = tw + 2 * (TUCK + 0.45) + 1.5, td + 2 * (TUCK + 0.45) + 1.5  # the table, its chairs and a 1.5 m aisle
    fw, fd = tw + 2 * (TUCK + 0.45), td + 2 * (TUCK + 0.45)  # the table with its chairs
    taken = []; placed = []; Z = zmin; row = 0
    # rows from near to far; each row's tables spread over the visible floor, and every other row shifted by half a place,
    # so a table behind shows between the two in front (the 120-guest spread)
    while len(placed) < n and Z < 40:
        ok = [x / 10 for x in range(-300, 301) if fits(cam, poly, x / 10, Z, fw, fd, past_edge=True)]
        if ok:
            lo, hi = min(ok), max(ok); k = min(n - len(placed), int((hi - lo) // gw) + 1)
            xs = [(lo + hi) / 2 + (i - (k - 1) / 2) * gw for i in range(k)]
            if row % 2: xs = [x + gw / 2 for x in xs] if k > 1 else [min(hi, xs[0] + gw / 2) if row % 4 == 1 else max(lo, xs[0] - gw / 2)]
            xs = [x for x in xs if lo <= x <= hi]
            for x in xs:
                placed.append((x, Z)); taken.append((x, Z, gw, gd, bbox(cam, x, Z, fw * 0.8, fd * 0.8, 0.95)))
            row += 1; Z += gd
        else: Z += 0.25
    pieces = []
    for i, (X, Z) in enumerate(placed):
        pieces.append((kind, X, Z, None, False)); pieces += [("chair", x, z, v, fl) for x, z, v, fl in chairs_for(kind, per[i], X, Z)]
    zmax_t = max((Z for _, Z in placed), default=zmin)
    zfar = cam.f * cam.h / max(1, min(y for _, y in poly) - cam.yh)  # where the visible floor ends
    # the lounge stays together: a sofa at the back facing the camera, armchairs at its sides, the coffee table in the middle
    lounge = [e for e in c["extras"] if e in ("sofa", "arm", "coffee")]
    if lounge:
        lp = c.get("lounge_floor", poly)  # a lounge may stand on the lawn beside a paved floor
        spot = spread(cam, lp, 1, 4.6, 2.8, 0.8, taken, zmin + 1, 10) or spread(cam, lp, 1, 4.6, 2.8, 0.8, taken, zmin + 1, 13) or spread(cam, lp, 1, 4.6, 2.8, 0.8, taken, zmin + 2, zfar - 2)
        if spot:
            X, Z = spot[0]; arms = 0
            for e in lounge:
                if e == "sofa": pieces.append(("sofa", X, Z + 0.8, None, False))
                elif e == "coffee": pieces.append(("coffee", X, Z - 0.1, None, False))
                elif e == "arm": pieces.append(("arm", X + (-1.6 if arms == 0 else 1.6), Z - 0.3, None, arms == 0)); arms += 1
        else: print("no room for the lounge")
    # bars and buffets: behind the dining area, where they stay visible
    for e in [e for e in c["extras"] if e not in ("sofa", "arm", "coffee")]:
        w, d, h = SIZE[e]
        twin = next((p for p in reversed(pieces) if p[0] == e), None)  # a second bar or buffet stands in line beside the first, same depth
        if twin:
            done = False
            for dx in (w + 0.5, -(w + 0.5)):
                X, Z = twin[1] + dx, twin[2]
                if fits(cam, poly, X, Z, w, d) and not any(abs(X - t[0]) < (w + 0.4 + t[2]) / 2 and abs(Z - t[1]) < (d + 0.8 + t[3]) / 2 for t in taken):
                    pieces.append((e, X, Z, None, False)); taken.append((X, Z, w + 0.4, d + 0.8, bbox(cam, X, Z, w, d, h))); done = True; break
            if done: continue
        lp = c.get("lounge_floor", poly); spot = spread(cam, poly, 1, w + 0.4, d + 0.8, h, taken, zmax_t, min(zfar - 2.5, zfar * 0.8), walk=0.4) or spread(cam, poly, 1, w + 0.4, d + 0.8, h, taken, zmin, min(zfar - 2.5, zfar * 0.8), walk=0.4) or spread(cam, lp, 1, w + 0.4, d + 0.8, h, taken, zmin, min(zfar - 2.5, zfar * 0.8), walk=0.4)  # behind the tables, not against the far edge
        if spot: pieces.append((e, spot[0][0], spot[0][1], None, False))
        else: print("no room for", e)
    return pieces, len(placed)
def cut(name):
    im = Image.open(name if name.startswith("/") else P + name + ".webp").convert("RGBA")
    # some catalog photos show a pair (armchairs, side tables): keep the left one
    a = im.getchannel("A"); W = im.width; cols = [a.crop((x, 0, x + 1, im.height)).getextrema()[1] for x in range(W)]
    gaps = [x for x in range(W // 4, 3 * W // 4) if cols[x] < 10]
    return im.crop((0, 0, gaps[0], im.height)) if gaps else im
def render(c, cam, pieces, style, base):
    im = base.convert("RGBA"); ov = Image.new("RGBA", im.size, (0, 0, 0, 0)); dr = ImageDraw.Draw(ov)
    for kind, X, Z, view, flip in sorted(pieces, key=lambda p: -p[2]):  # far first
        k = "chair" if kind == "chair" else kind; w, d, h = SIZE[k]; col = COL[k]
        if style == "flat":  # the footprint on the floor
            if kind == "tb-round" or kind == "tb-oval":
                pts = [cam.to_img(X + w / 2 * math.cos(a), Z + d / 2 * math.sin(a)) for a in [i * math.pi / 18 for i in range(36)]]
            else:
                pts = [cam.to_img(X + sx * w / 2, Z + sz * d / 2) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            dr.polygon(pts, fill=col + (170,), outline=(255, 255, 255, 255))
        elif style == "box":  # a solid block of the real size
            def P3(sx, sz, sy): return cam.to_img(X + sx * w / 2, Z + sz * d / 2, sy * h)
            for face in (((-1, 1, 0), (1, 1, 0), (1, 1, 1), (-1, 1, 1)), ((-1, -1, 0), (-1, 1, 0), (-1, 1, 1), (-1, -1, 1)), ((1, -1, 0), (1, 1, 0), (1, 1, 1), (1, -1, 1)),
                         ((-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)), ((-1, -1, 0), (1, -1, 0), (1, -1, 1), (-1, -1, 1))):
                dr.polygon([P3(*q) for q in face], fill=col + (235,), outline=(255, 255, 255, 255))
        elif style == "cut":  # the catalog photo itself, scaled to its real width at that depth, standing on the floor
            name = CUT.get(kind) or CUT["chair-" + (view or "f")]
            img = cut(name); px = max(2, int(cam.f * w / Z)); ph = max(2, int(img.height * px / img.width))
            if kind not in ("tb-oval", "tb-round"):  # scaled by real height: the photos' widths don't match our sizes (a table is scaled by width, its top shows)
                ph = max(2, int(cam.f * h / Z)); px = max(2, int(img.width * ph / img.height))
            if flip: img = img.transpose(Image.FLIP_LEFT_RIGHT)
            img = img.resize((px, ph), Image.LANCZOS)
            fx, fy = cam.to_img(X, Z - d / 2 if kind != "chair" else Z)
            ov.alpha_composite(img, (int(fx - px / 2), int(fy - ph)))
    im.alpha_composite(ov); return im.convert("RGB")
if __name__ == "__main__":
    name, out = sys.argv[1], sys.argv[2]; c = CASES[name]; base = Image.open(c["photo"]); W, H = base.size
    cam = Cam(W, H, c.get("horizon")); pieces, nt = plan(c, cam)
    os.makedirs(out, exist_ok=True)
    for st in ("flat", "box", "cut"): render(c, cam, pieces, st, base).save(f"{out}/{name}-guide-{st}.jpg", quality=88)
    cnt = {}
    for p in pieces: cnt[p[0]] = cnt.get(p[0], 0) + 1
    near = min(p[2] for p in pieces); far = max(p[2] for p in pieces)
    json.dump({"case": name, "placed": cnt, "tables_asked": c["tables"], "tables_placed": nt, "depth_m": [round(near, 1), round(far, 1)], "focal_px": round(cam.f), "horizon_px": cam.yh}, open(f"{out}/{name}-plan.json", "w"))
    print(name, cnt, "tables", nt, "/", c["tables"], "depth", round(near, 1), round(far, 1))
