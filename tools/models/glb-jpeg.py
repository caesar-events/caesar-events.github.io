#!/usr/bin/env python3
"""Make a 3D model (.glb) lighter for slow phones: its PNG pictures (textures) become JPEG.

Why JPEG and not Draco or meshopt: our models have a few hundred points each (under 10 KB of shape), and almost all
of their weight is the wood picture. Draco or meshopt would shrink the shape a little, but the phone would then have to
download a decoder from Google's or unpkg's servers (an outside request the site does not allow, and 100 KB or more).
JPEG is part of the glTF standard, so model-viewer reads it with nothing extra.

Only a picture with no see-through parts is changed (RGB, and no material using it with alphaMode MASK or BLEND).
Quality 90 with full colour detail (4:4:4) looks the same as the PNG (checked 14.12: about 46 dB, at most 9 of 255 per
colour on any pixel) at about a tenth of the size.

Run:  python3 tools/models/glb-jpeg.py viz/models/m-oak.glb [more.glb ...]
The file is rewritten in place. Running it again on a converted file changes nothing. Needs Pillow (pip install Pillow).
The .usdz copies for iPhone are left as they are: they are fetched only when an iPhone opens the camera view.
"""
import io, json, struct, sys
from PIL import Image

QUALITY = 90


def pad(b: bytes, fill: bytes) -> bytes:
    return b + fill * ((4 - len(b) % 4) % 4)


def convert(path: str) -> None:
    data = open(path, "rb").read()
    magic, version, _ = struct.unpack("<4sII", data[:12])
    if magic != b"glTF" or version != 2:
        raise SystemExit(f"{path}: not a glTF 2 binary file")
    jlen, jtype = struct.unpack("<I4s", data[12:20])
    gltf = json.loads(data[20:20 + jlen])
    rest = data[20 + jlen:]
    blen, btype = struct.unpack("<I4s", rest[:8]) if rest else (0, b"BIN\0")
    if btype != b"BIN\0":
        raise SystemExit(f"{path}: no binary part")
    binary = rest[8:8 + blen]
    views = gltf.get("bufferViews", [])
    # pictures that a see-through material uses keep their PNG
    see_through = set()
    for m in gltf.get("materials", []):
        if m.get("alphaMode") in ("MASK", "BLEND"):
            for key in ("baseColorTexture",):
                t = m.get("pbrMetallicRoughness", {}).get(key)
                if t is not None:
                    see_through.add(gltf["textures"][t["index"]]["source"])
    new_parts = {}  # bufferView index -> new bytes
    for i, img in enumerate(gltf.get("images", [])):
        if img.get("mimeType") != "image/png" or "bufferView" not in img or i in see_through:
            continue
        v = views[img["bufferView"]]
        raw = binary[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]
        pic = Image.open(io.BytesIO(raw))
        if pic.mode not in ("RGB", "L", "P") or (pic.mode == "P" and "transparency" in pic.info):
            continue
        out = io.BytesIO()
        pic.convert("RGB").save(out, "JPEG", quality=QUALITY, subsampling=0, optimize=True)
        if out.tell() < len(raw):
            new_parts[img["bufferView"]] = out.getvalue()
            img["mimeType"] = "image/jpeg"
            print(f"{path}: picture {i} {pic.size[0]}x{pic.size[1]} PNG {len(raw)} B -> JPEG {out.tell()} B")
    if not new_parts:
        print(f"{path}: nothing to change")
        return
    # rebuild the binary part in the same order, each piece starting on a 4-byte boundary
    order = sorted(range(len(views)), key=lambda k: views[k].get("byteOffset", 0))
    nb = b""
    for k in order:
        v = views[k]
        piece = new_parts.get(k) or binary[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]
        nb = pad(nb, b"\0")
        v["byteOffset"] = len(nb)
        v["byteLength"] = len(piece)
        nb += piece
    nb = pad(nb, b"\0")
    gltf["buffers"][0]["byteLength"] = len(nb)
    js = pad(json.dumps(gltf, separators=(",", ":")).encode(), b" ")
    total = 12 + 8 + len(js) + 8 + len(nb)
    out = struct.pack("<4sII", b"glTF", 2, total) + struct.pack("<I4s", len(js), b"JSON") + js + struct.pack("<I4s", len(nb), b"BIN\0") + nb
    open(path, "wb").write(out)
    print(f"{path}: {len(data)} B -> {len(out)} B")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    for p in sys.argv[1:]:
        convert(p)
