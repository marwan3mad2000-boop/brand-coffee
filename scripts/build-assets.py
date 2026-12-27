#!/usr/bin/env python3
"""Turn the generated studio photography into web assets for HABBA.

- cut the objects out of their flat studio background (background connected to
  the border only, so an enclosed cream label survives)
- grade the bag into three roast variants and print the real label on it
- export compressed WebP into public/assets/img
"""
import os
from collections import deque

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

SRC = "/downloads"
OUT = "/workspace/brand-coffee/public/assets/img"
LABELS = "/tmp/labels"
os.makedirs(OUT, exist_ok=True)


def bg_color(a):
    h, w, _ = a.shape
    patches = [a[:6, :6], a[:6, -6:], a[-6:, :6], a[-6:, -6:]]
    return np.median(np.concatenate([p.reshape(-1, 3) for p in patches]), axis=0)


def largest_component(mask, scale=4):
    small = mask[::scale, ::scale]
    seen = np.zeros_like(small, dtype=bool)
    best = []
    for y in range(small.shape[0]):
        row = small[y]
        for x in range(small.shape[1]):
            if row[x] and not seen[y, x]:
                q = deque([(y, x)])
                seen[y, x] = True
                pts = []
                while q:
                    cy, cx = q.popleft()
                    pts.append((cy, cx))
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < small.shape[0] and 0 <= nx < small.shape[1] and small[ny, nx] and not seen[ny, nx]:
                            seen[ny, nx] = True
                            q.append((ny, nx))
                if len(pts) > len(best):
                    best = pts
    out = np.zeros_like(mask)
    for y, x in best:
        out[y * scale:(y + 1) * scale, x * scale:(x + 1) * scale] = True
    return out


def fill_holes(mask):
    h, w = mask.shape
    outside = np.zeros_like(mask, dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if not mask[y, x]:
                outside[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if not mask[y, x] and not outside[y, x]:
                outside[y, x] = True
                q.append((y, x))
    while q:
        cy, cx = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h and 0 <= nx < w and not mask[ny, nx] and not outside[ny, nx]:
                outside[ny, nx] = True
                q.append((ny, nx))
    return mask | ~outside


def cutout(path, tol=45, feather=1.4, protect_bright=False, erode=0):
    rgb = Image.open(path).convert("RGB")
    a = np.asarray(rgb).astype(np.float32)
    bg = bg_color(a)
    d = np.abs(a - bg).max(axis=2)
    solid = d > tol
    if protect_bright:
        solid |= a.mean(axis=2) > 200
    solid = largest_component(solid)
    solid = fill_holes(solid)
    alpha = Image.fromarray((solid * 255).astype(np.uint8), "L")
    if erode:
        for _ in range(erode):
            alpha = alpha.filter(ImageFilter.MinFilter(3))
    alpha = alpha.filter(ImageFilter.GaussianBlur(feather))
    al = np.asarray(alpha).astype(np.float32) / 255.0
    safe = np.clip(al, 0.08, 1.0)[..., None]
    fg = np.clip((a - (1 - al[..., None]) * bg) / safe, 0, 255)
    rgba = Image.fromarray(np.dstack([fg, al * 255]).astype(np.uint8), "RGBA")
    bbox = alpha.getbbox()
    return rgba, bbox, solid


def trim(im, pad=4):
    b = im.split()[-1].getbbox()
    if not b:
        return im
    x0, y0, x1, y1 = b
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


def fit(im, height=None, width=None):
    r = (height / im.height) if height else (width / im.width)
    return im.resize((max(1, round(im.width * r)), max(1, round(im.height * r))), Image.LANCZOS)


def save_webp(im, name, quality=86, height=None, width=None):
    if height or width:
        im = fit(im, height, width)
    p = os.path.join(OUT, name)
    im.save(p, "WEBP", quality=quality, method=6)
    print(f"{name:22s} {im.size[0]}x{im.size[1]}  {os.path.getsize(p)//1024}KB")


def grade(im, factor, tint, sat=1.0):
    r, g, b = im.convert("RGB").split()
    r = r.point(lambda v: min(255, int(v * factor * tint[0])))
    g = g.point(lambda v: min(255, int(v * factor * tint[1])))
    b = b.point(lambda v: min(255, int(v * factor * tint[2])))
    out = Image.merge("RGB", (r, g, b))
    return ImageEnhance.Color(out).enhance(sat)


def label_box(a, bg):
    """Bounding box of the cream label panel inside the bag."""
    d = np.abs(a - bg).max(axis=2)
    lum = a.mean(axis=2)
    h, w = lum.shape
    cand = (lum > 165) & (d <= 80)
    cand[: int(h * 0.18)] = False
    cand[int(h * 0.9):] = False
    cand[:, : int(w * 0.28)] = False
    cand[:, int(w * 0.78):] = False
    comp = largest_component(cand, scale=4)
    ys, xs = np.where(comp)
    return (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)


def main():
    bag_path = os.path.join(SRC, "bag-v2.png")
    raw = np.asarray(Image.open(bag_path).convert("RGB")).astype(np.float32)
    box = label_box(raw, bg_color(raw))
    print("label box", box)

    bag_full, bbox, _ = cutout(bag_path, tol=42, feather=1.5)
    pad = 2
    ox, oy = max(0, bbox[0] - pad), max(0, bbox[1] - pad)
    bag = bag_full.crop((ox, oy, min(bag_full.width, bbox[2] + pad), min(bag_full.height, bbox[3] + pad)))
    box = (box[0] - ox, box[1] - oy, box[2] - ox, box[3] - oy)
    print("bag", bag.size, "box local", box)

    variants = [
        ("bag-light", 1.5, (1.05, 1.0, 0.9), 0.86, "light"),
        ("bag-mid", 1.0, (1.0, 1.0, 1.0), 1.0, "mid"),
        ("bag-dark", 0.5, (0.96, 0.92, 0.9), 0.72, "dark"),
    ]
    for name, fac, tint, sat, lid in variants:
        body = grade(bag, fac, tint, sat).convert("RGBA")
        body.putalpha(bag.split()[-1])
        # keep the original printed panel untouched by the grade
        panel = bag.crop(box)
        body.paste(panel, box[:2], panel)
        label = Image.open(os.path.join(LABELS, f"label-{lid}.png")).convert("RGBA")
        label = label.resize((box[2] - box[0], box[3] - box[1]), Image.LANCZOS)
        body.alpha_composite(label, box[:2])
        save_webp(body, name + ".webp", quality=88, height=1000)

    # cup, photographed on espresso so the cream ceramic cuts cleanly
    cup, _, _ = cutout(os.path.join(SRC, "cup-darkbg.png"), tol=42, feather=1.1, erode=1)
    save_webp(trim(cup), "cup.webp", quality=88, height=760)

    for src, name, h in [("bean-dark.png", "bean-dark", 260), ("bean-mid.png", "bean-mid", 260),
                         ("obj-spoon.png", "spoon", 300), ("obj-orange.png", "orange", 280),
                         ("obj-cardamom.png", "cardamom", 260), ("obj-cherry.png", "cherry", 260)]:
        obj, _, _ = cutout(os.path.join(SRC, src), tol=46, feather=1.0)
        save_webp(trim(obj), name + ".webp", quality=88, height=h)

    roaster = Image.open(os.path.join(SRC, "story-roaster.png")).convert("RGB")
    roaster = ImageEnhance.Color(roaster).enhance(0.92)
    save_webp(roaster, "roaster.webp", quality=76, width=1400)
    pour = Image.open(os.path.join(SRC, "story-pour.png")).convert("RGB")
    save_webp(pour, "pour.webp", quality=76, width=1000)


if __name__ == "__main__":
    main()
