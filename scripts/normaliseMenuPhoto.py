#!/usr/bin/env python3
"""Make a menu photo look the same size as the others on the menu.

Removes a plain background, trims to the product, scales it to a fixed share of an
800 x 800 transparent square (one rule per kind of item), centres it and saves WebP.

    python3 scripts/normaliseMenuPhoto.py --kind sauce new-photo.jpg public/menuImages/My-Sauce.webp

Kinds: pizza, sauce, drink, wide (bricks, baguettes, sides, combos).
Needs Pillow and numpy (pip install pillow numpy).
"""
import argparse

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CANVAS = 800
# Largest product width and height, as a share of the square. Tune here.
FIT = {
    "pizza": (0.90, 0.90),
    "sauce": (0.70, 0.70),
    "drink": (0.80, 0.84),
    "wide": (0.92, 0.80),
}
BG_TOLERANCE = 16


def cut_out(im):
    """Return the photo as RGBA with its plain background made transparent."""
    rgba = im.convert("RGBA")
    if (np.asarray(rgba)[..., 3] < 16).mean() > 0.02:
        return rgba  # already transparent
    rgb = np.asarray(rgba)[..., :3].astype(int)
    border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    bg_colour = np.median(border, axis=0)
    near_bg = np.abs(rgb - bg_colour).max(axis=2) <= BG_TOLERANCE
    mask = Image.fromarray((near_bg * 255).astype("uint8"), "L")
    # Flood from the outside only, so white inside the product (cheese, labels) stays.
    framed = Image.new("L", (mask.width + 2, mask.height + 2), 255)
    framed.paste(mask, (1, 1))
    ImageDraw.floodfill(framed, (0, 0), 128)
    background = np.asarray(framed)[1:-1, 1:-1] == 128
    alpha = Image.fromarray(((~background) * 255).astype("uint8"), "L")
    blur = max(1, round(max(im.size) / 700)) * 0.8
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(blur))
    rgba.putalpha(alpha)
    return rgba


def product_box(rgba):
    mask = np.asarray(rgba)[..., 3] > 40
    h, w = mask.shape
    cols = np.where(mask.sum(axis=0) > max(2, 0.004 * h))[0]
    rows = np.where(mask.sum(axis=1) > max(2, 0.004 * w))[0]
    return int(cols.min()), int(rows.min()), int(cols.max()) + 1, int(rows.max()) + 1


def normalise(src, dst, kind):
    cut = cut_out(Image.open(src))
    product = cut.crop(product_box(cut))
    fit_w, fit_h = FIT[kind]
    scale = min(CANVAS * fit_w / product.width, CANVAS * fit_h / product.height)
    size = (max(1, round(product.width * scale)), max(1, round(product.height * scale)))
    product = product.resize(size, Image.LANCZOS)
    canvas = Image.new("RGBA", (CANVAS, CANVAS), (255, 255, 255, 0))
    canvas.alpha_composite(product, ((CANVAS - size[0]) // 2, (CANVAS - size[1]) // 2))
    canvas.save(dst, "WEBP", quality=86, method=6)
    return scale


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--kind", required=True, choices=sorted(FIT))
    p.add_argument("src")
    p.add_argument("dst")
    a = p.parse_args()
    s = normalise(a.src, a.dst, a.kind)
    print(f"{a.dst}: scaled x{s:.2f}" + ("  (upscaled: a bigger source photo would look sharper)" if s > 1.15 else ""))
