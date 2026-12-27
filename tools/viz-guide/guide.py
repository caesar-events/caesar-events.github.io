# Guide picture experiment (viz, 27.12): the app places every piece on the floor; the model would only render it.
# Free: no model calls. Usage: python3 -I guide.py <case> <out_dir>
import math, sys, json, os
from PIL import Image, ImageDraw
REPO = "/home/claude/caesar-events.github.io"
P = REPO + "/assets/products/"
# real sizes in metres: (width across the picture, depth, height); widths from engine/floor-sizes.json where known
SIZE = {"tb-oval": (2.4, 1.2, 0.76), "tb-round": (1.6, 1.6, 0.76), "chair": (0.43, 0.43, 0.95),
        "bar": (1.8, 0.6, 1.1), "buffet": (2.0, 0.7, 0.95), "sofa": (2.4, 0.9, 0.75), "arm": (0.8, 0.8, 0.75), "coffee": (1.0, 0.6, 0.42)}
CUT = {"tb-oval": "f-oval-c-sun", "tb-round": "f-round-c-sun", "chair-f": "f-nap-f-sun", "chair-b": "f-nap-b-sun", "chair-q": "f-nap-q-sun",
       "bar": "f-bar-sun", "buffet": "f-counter-sun", "sofa": "f-sofa-sun", "arm": "f-arm-sun", "coffee": "f-coffee-sun"}
COL = {"tb-oval": (230, 60, 60), "tb-round": (230, 60, 60), "chair": (60, 110, 230), "bar": (240, 170, 30), "buffet": (40, 170, 90),
       "sofa": (170, 70, 200), "arm": (170, 70, 200), "coffee": (120, 70, 40)}
CASES = {
  # floor: the floor's outline in the photo (pixels), marked by hand here; the app would need the customer's taps or a check for it
  "S1": {"photo": "/mnt/project-files/caesar/real-place-check/sample-empty/venue-empty.jpg", "horizon": 640, "floor": [(0, 712), (560, 716), (896, 806), (896, 1200), (0, 1200)],
         "tables": 3, "table": "tb-oval", "chairs": 21, "extras": ["bar", "bar", "buffet", "sofa", "arm", "arm", "coffee"]},
  "S3": {"photo": "/mnt/project-files/caesar/chat-test/lawn.jpg", "floor": [(170, 862), (1400, 862), (1400, 1400), (0, 1400), (0, 1110), (440, 1080), (440, 900)],
         "tables": 3, "table": "tb-oval", "chairs": 20, "extras": ["bar", "buffet"]},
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
def fits(cam, poly, X, Z, w, d):
    return all(Zc > 0.5 and inside(cam.to_img(Xc, Zc), poly) for Xc in (X - w / 2, X + w / 2) for Zc in (Z - d / 2, Z + d / 2))
def chairs_for(kind, n, X, Z):
    w, d, _ = SIZE[kind]; out = []
    if kind == "tb-round":
        r = w / 2 + 0.3
        for i in range(n):
            a = 2 * math.pi * i / n; out.append((X + r * math.sin(a), Z - r * math.cos(a), "f" if math.cos(a) < -0.3 else "b" if math.cos(a) > 0.3 else "q"))
        return out
    ends = 2 if n >= 6 else 0; side = n - ends; far = (side + 1) // 2; near = side - far
    for k, (cnt, dz, view) in enumerate(((far, d / 2 + 0.3, "f"), (near, -d / 2 - 0.3, "b"))):
        for i in range(cnt): out.append((X - w / 2 + w * (i + 0.5) / cnt, Z + dz, view))
    if ends: out += [(X - w / 2 - 0.35, Z, "q"), (X + w / 2 + 0.35, Z, "q")]
    return out
def plan(c, cam):
    poly = c["floor"]; kind = c["table"]; tw, td, _ = SIZE[kind]; n = c["tables"]
    per = [c["chairs"] // n + (1 if i < c["chairs"] % n else 0) for i in range(n)]
    cw, cd = tw + 0.9 + 1.2, td + 0.9 + 1.3  # a table with its chairs and an aisle
    Zs = [z / 10 for z in range(int(c.get('zmin', 5.0) * 10), 400, 2)]; placed = []  # tables start 5 m out: the near floor stays open, as in a real photo of a set event
    # rows from near to far, each row centred on the free floor at that depth
    for Z in Zs:
        if len(placed) == n: break
        if placed and Z < placed[-1][1] + cd: continue
        xs = [X / 10 for X in range(-300, 301)]
        ok = [X for X in xs if fits(cam, poly, X, Z, tw + 0.9, td + 0.9)]
        if not ok: continue
        lo, hi = min(ok), max(ok); k = min(n - len(placed), int((hi - lo) // cw) + 1)
        if k < 1: continue
        mid = (lo + hi) / 2; row = [mid + (i - (k - 1) / 2) * cw for i in range(k)]
        row = [X for X in row if fits(cam, poly, X, Z, tw + 0.9, td + 0.9)]
        placed += [(X, Z) for X in row][: n - len(placed)]
    pieces = []
    for i, (X, Z) in enumerate(placed):
        pieces.append((kind, X, Z, None)); pieces += [("chair", x, z, v) for x, z, v in chairs_for(kind, per[i], X, Z)]
    # extras behind the dining tables, along the back of the free floor, then to the sides
    zmax = max((Z for _, Z in placed), default=4) + cd
    for e in c["extras"]:
        w, d, _ = SIZE[e]; done = False
        for Z in [zmax + j * 0.5 for j in range(40)] + [zmax - j * 0.5 for j in range(1, 60)]:
            for X in sorted([x / 10 for x in range(-300, 301)], key=abs):
                if fits(cam, poly, X, Z, w + 0.4, d + 0.4) and all(abs(X - p[1]) > (w + SIZE[p[0]][0]) / 2 + 0.4 or abs(Z - p[2]) > (d + SIZE[p[0]][1]) / 2 + 0.4 for p in pieces if p[0] != "chair"):
                    pieces.append((e, X, Z, None)); done = True; break
            if done: break
        if not done: print("no room for", e)
    return pieces, len(placed)
def cut(name):
    return Image.open(P + name + ".webp").convert("RGBA")
def render(c, cam, pieces, style, base):
    im = base.convert("RGBA"); ov = Image.new("RGBA", im.size, (0, 0, 0, 0)); dr = ImageDraw.Draw(ov)
    for kind, X, Z, view in sorted(pieces, key=lambda p: -p[2]):  # far first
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
            if kind == "chair":
                ph = max(2, int(cam.f * h / Z)); px = max(2, int(img.width * ph / img.height))
                if view == "q" and X > 0: img = img.transpose(Image.FLIP_LEFT_RIGHT)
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
