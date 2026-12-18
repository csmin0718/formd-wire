#!/usr/bin/env python3
"""Render assets/og-image.png (1200x630) for social sharing.

Uses only local fonts so the build stays reproducible offline.
Run from revenue-project/:  python3 scripts/make_og_image.py
"""
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
PAPER = (244, 241, 233)
INK = (17, 22, 27)
INK2 = (56, 66, 75)
MUTED = (109, 119, 128)
RULE = (217, 210, 194)
ACCENT = (11, 107, 79)

SERIF = "/usr/share/fonts/pickle-hwp/NotoSerifCJKkr-Regular.otf"
SANS = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
SANS_B = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
MONO = "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf"
MONO_B = "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf"

M = 76  # margin


def f(path, size):
    return ImageFont.truetype(path, size)


def tracked(draw, xy, text, font, fill, tracking=0.0):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill)
        x += draw.textlength(ch, font=font) + tracking
    return x


def tracked_width(draw, text, font, tracking=0.0):
    w = sum(draw.textlength(ch, font=font) + tracking for ch in text)
    return max(w - tracking, 0) if text else 0


def main():
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)

    # ---- brand row -------------------------------------------------------
    bx, by, bs = M, 60, 34
    d.rounded_rectangle([bx, by, bx + bs, by + bs], radius=7, fill=INK)
    fmark = f(MONO_B, 21)
    d.text((bx + bs / 2 - d.textlength("F", font=fmark) / 2, by + 5), "F", font=fmark, fill=(255, 253, 247))
    d.rectangle([bx + 9, by + bs - 9, bx + bs - 9, by + bs - 6], fill=(15, 138, 102))

    tracked(d, (bx + bs + 14, by + 9), "FORMD WIRE", f(SANS_B, 16), INK, tracking=1.6)

    dom = "FORMDWIRE.COM"
    fd = f(MONO, 13)
    d.text((W - M - d.textlength(dom, font=fd), by + 11), dom, font=fd, fill=MUTED)
    d.line([M, 130, W - M, 130], fill=RULE, width=1)

    # ---- eyebrow ---------------------------------------------------------
    tracked(d, (M, 168), "SEC EDGAR  ·  FORM D & D/A  ·  UPDATED EVERY WEEKDAY",
            f(MONO, 15), MUTED, tracking=1.4)
    d.rectangle([M, 194, M + 46, 197], fill=ACCENT)

    # ---- headline --------------------------------------------------------
    head = f(SERIF, 64)
    lines = [
        [("Every new private fund,", INK, False)],
        [("decoded", ACCENT, True), (" from the filing", INK, False)],
        [("that announces it.", INK, False)],
    ]
    y = 208
    for parts in lines:
        x = M
        for text, color, italic in parts:
            w = d.textlength(text, font=head)
            if italic:
                pad = 40
                layer = Image.new("RGBA", (int(w) + pad * 2, 130), (0, 0, 0, 0))
                ld = ImageDraw.Draw(layer)
                ld.text((pad, 0), text, font=head, fill=color + (255,))
                # shear the layer around its baseline for a true italic slant
                shear = 0.19
                layer = layer.transform(
                    layer.size, Image.AFFINE,
                    (1, shear, -shear * 110, 0, 1, 0), resample=Image.BICUBIC)
                img.paste(layer, (int(x) - pad, y - 8), layer)
                x += w + d.textlength(" ", font=head) * 0.55
            else:
                d.text((x, y), text, font=head, fill=color)
                x += w
        y += 76

    # ---- sub line --------------------------------------------------------
    fs = f(SANS, 21)
    d.text((M, 472), "1,200 Form D filings a week, parsed into a ranked feed of new funds,",
           font=fs, fill=INK2)
    d.text((M, 502), "first-time managers and capital still to be raised.",
           font=fs, fill=INK2)

    # ---- footer ----------------------------------------------------------
    d.line([M, 554, W - M, 554], fill=RULE, width=1)
    ff = f(MONO, 13)
    tracked(d, (M, 580), "PUBLIC RECORDS ONLY", ff, MUTED, tracking=1.2)
    note = "NOT INVESTMENT ADVICE"
    tracked(d, (W - M - tracked_width(d, note, ff, 1.2), 580), note, ff, MUTED, tracking=1.2)

    img.save("assets/og-image.png", optimize=True)
    print("wrote assets/og-image.png", img.size)

    # ---- apple-touch-icon (180x180, opaque, iOS applies its own mask) ----
    S = 180
    icon = Image.new("RGB", (S, S), INK)
    di = ImageDraw.Draw(icon)
    fi = f(MONO_B, 112)
    di.text((S / 2 - di.textlength("F", font=fi) / 2, 18), "F", font=fi, fill=PAPER)
    di.rectangle([52, 148, 128, 158], fill=(15, 138, 102))
    icon.save("assets/apple-touch-icon.png", optimize=True)
    print("wrote assets/apple-touch-icon.png", icon.size)


if __name__ == "__main__":
    main()
