# Option 4 sample (viz, 27.12): no picture model at all. Our own cut-outs on the emptied photo, with contact shadows,
# a cast shadow in the photo's sun direction, colour matched to the photo, and a little haze with distance. Free, local.
import sys, math
sys.path.insert(0, "/home/user/guide")
import guide
from PIL import Image, ImageFilter, ImageEnhance, ImageStat, ImageChops
def match(img, ref_rgb, strength=0.35, bright=1.0):
    # pull the cut-out's colours toward the photo's light: a tint from the floor's mean colour, and its brightness
    rgb = img.convert("RGB"); a = img.getchannel("A")
    m = ImageStat.Stat(rgb, a).mean; tint = [ref_rgb[i] / max(1, m[i]) for i in range(3)]
    tint = [1 + (t - 1) * strength for t in tint]
    r, g, b = rgb.split(); r = r.point(lambda v: min(255, int(v * tint[0] * bright))); g = g.point(lambda v: min(255, int(v * tint[1] * bright))); b = b.point(lambda v: min(255, int(v * tint[2] * bright)))
    out = Image.merge("RGB", (r, g, b)).convert("RGBA"); out.putalpha(a); return out
def compose(name, out, sun=(-0.55, -0.35)):
    c = guide.CASES[name]; base = Image.open(c["photo"]).convert("RGBA"); W, H = base.size
    cam = guide.Cam(W, H, c.get("horizon")); pieces, _ = guide.plan(c, cam)
    floor_crop = base.crop((0, int(H * 0.8), W, H)).convert("RGB"); fl = ImageStat.Stat(floor_crop).mean
    sky = ImageStat.Stat(base.crop((0, 0, W, int(H * 0.2))).convert("RGB")).mean
    light = [(fl[i] * 0.5 + sky[i] * 0.2 + 255 * 0.3) for i in range(3)]  # daylight: floor bounce, sky and white
    shadows = Image.new("L", (W, H), 0); layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for kind, X, Z, view, flip in sorted(pieces, key=lambda p: -p[2]):
        k = "chair" if kind == "chair" else kind; w, d, h = guide.SIZE[k]
        nm = guide.CUT.get(kind) or guide.CUT["chair-" + (view or "f")]
        img = guide.cut(nm)
        if kind in ("tb-oval", "tb-round"): px = max(2, int(cam.f * w / Z)); ph = max(2, int(img.height * px / img.width))
        else: ph = max(2, int(cam.f * h / Z)); px = max(2, int(img.width * ph / img.height))
        if flip: img = img.transpose(Image.FLIP_LEFT_RIGHT)
        img = img.resize((px, ph), Image.LANCZOS)
        img = match(img, light, 0.2, 1.0)
        haze = min(0.35, max(0.0, (Z - 6) / 40))  # far pieces lose a little contrast toward the sky's colour
        if haze > 0:
            fog = Image.new("RGBA", img.size, tuple(int(v) for v in sky) + (0,)); fa = img.getchannel("A").point(lambda v: int(v * haze)); fog.putalpha(fa)
            img = Image.alpha_composite(img, fog)
        fx, fy = cam.to_img(X, Z - d / 2 if kind != "chair" else Z); x0, y0 = int(fx - px / 2), int(fy - ph)
        # contact shadow: a soft dark ellipse on the floor under the footprint
        pts = [cam.to_img(X + 0.55 * w * math.cos(a), Z + 0.55 * d * math.sin(a)) for a in [i * math.pi / 16 for i in range(32)]]
        sh = Image.new("L", (W, H), 0); from PIL import ImageDraw; ImageDraw.Draw(sh).polygon(pts, fill=150)
        sh = sh.filter(ImageFilter.GaussianBlur(max(1.5, 60 / Z))); shadows = ImageChops.lighter(shadows, sh)
        # cast shadow: the piece's own outline laid flat on the floor toward the sun's side, soft
        a = img.getchannel("A").resize((px, max(1, int(ph * 0.35))))
        cast = Image.new("L", (W, H), 0); dx = int(sun[0] * ph * 0.6)
        cast.paste(a.point(lambda v: int(v * 0.8)), (x0 + dx, y0 + ph - a.height // 2))
        cast = cast.filter(ImageFilter.GaussianBlur(max(1.5, 30 / Z))); shadows = ImageChops.lighter(shadows, cast)
        layer.alpha_composite(img, (x0, y0))
    dark = Image.new("RGBA", (W, H), (25, 28, 35, 0)); dark.putalpha(shadows.point(lambda v: min(200, int(v * 1.1))))
    outim = Image.alpha_composite(base, dark); outim = Image.alpha_composite(outim, layer)
    # one light grain over everything, so the pasted pieces share the photo's texture
    outim = outim.convert("RGB").filter(ImageFilter.UnsharpMask(radius=1, percent=20, threshold=2))
    outim.save(out, quality=90); print("saved", out)
if __name__ == "__main__":
    import os; os.makedirs("/mnt/project-files/caesar/picture-options", exist_ok=True)
    for n in sys.argv[1:]: compose(n, f"/mnt/project-files/caesar/picture-options/{n}-composite.jpg")
