#!/usr/bin/env python3
"""Generate Markdown Clipper icon set (a download glyph on a rounded indigo tile).

Renders each size on a supersampled canvas and downsamples with LANCZOS for
crisp antialiased edges. Re-run after tweaking colors/shape:

    python3 generate_icons.py
"""
from PIL import Image, ImageDraw

SIZES = [16, 32, 48, 64, 128, 256, 512, 1024]
SS = 4  # supersample factor
BG = (79, 70, 229, 255)   # indigo
FG = (255, 255, 255, 255)  # white glyph
OUT = "extension/images"


def make(size: int) -> Image.Image:
    s = size * SS
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # Rounded background tile.
    d.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=BG)

    cx = s / 2
    # Arrow stem.
    stem_w = s * 0.12
    d.rounded_rectangle(
        [cx - stem_w / 2, s * 0.22, cx + stem_w / 2, s * 0.55],
        radius=stem_w / 2, fill=FG,
    )
    # Arrow head (chevron triangle).
    cw = s * 0.20
    d.polygon([(cx - cw, s * 0.48), (cx + cw, s * 0.48), (cx, s * 0.70)], fill=FG)
    # Tray / baseline (the "save" surface).
    tray_w = s * 0.46
    tray_h = s * 0.085
    d.rounded_rectangle(
        [cx - tray_w, s * 0.78, cx + tray_w, s * 0.78 + tray_h],
        radius=tray_h / 2, fill=FG,
    )

    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    import os
    os.makedirs(OUT, exist_ok=True)
    for size in SIZES:
        path = f"{OUT}/icon-{size}.png"
        make(size).save(path)
        print("wrote", path)


if __name__ == "__main__":
    main()
