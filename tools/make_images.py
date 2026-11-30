#!/usr/bin/env python3
"""Make the share card and favicons from the SIGMAH logo tile (needs Pillow and the DejaVu fonts).

    python3 tools/make_images.py

Writes assets/og-card.png (1200x630), assets/favicon-32.png, assets/apple-touch-icon.png (180x180) and favicon.svg.
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SITE = json.loads((ROOT / "data" / "site.json").read_text(encoding="utf-8"))
SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
SANS_B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
NAVY, T900, T700, T500, T300, ORANGE = (15, 30, 46), (14, 63, 75), (19, 78, 94), (31, 111, 122), (79, 163, 165), (224, 138, 60)


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(size, stops, angle_x=1.0, angle_y=0.35):
    w, h = size
    img = Image.new("RGB", size)
    px = img.load()
    for y in range(h):
        for x in range(w):
            t = (x / w * angle_x + y / h * angle_y) / (angle_x + angle_y)
            for (p0, c0), (p1, c1) in zip(stops, stops[1:]):
                if t <= p1:
                    px[x, y] = lerp(c0, c1, (t - p0) / (p1 - p0))
                    break
    return img


def accent_bar(draw, x0, y0, x1, y1):
    for x in range(x0, x1):
        draw.line([(x, y0), (x, y1)], fill=lerp(ORANGE, T300, (x - x0) / max(1, x1 - x0 - 1)))


def tile(size, radius_ratio=0.25):
    """The navy logo tile with Σ and the orange-to-teal underline."""
    s = size * 4  # draw large, then downsample for smooth edges
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * radius_ratio), fill=NAVY + (255,))
    f = ImageFont.truetype(SERIF, int(s * 0.62))
    d.text((s / 2, s * 0.47), "Σ", font=f, fill=(255, 255, 255), anchor="mm")
    bar_y = int(s * 0.80)
    accent_bar(d, int(s * 0.2), bar_y, int(s * 0.8), bar_y + max(4, int(s * 0.06)))
    return img.resize((size, size), Image.LANCZOS)


def og_card():
    w, h = 1200, 630
    img = gradient((w, h), [(0, T900), (0.55, T700), (1, T500)])
    d = ImageDraw.Draw(img, "RGBA")
    # Original contour lines + segmentation grid, faint
    for i in range(9):
        o = i * 40
        pts = [(x, 520 - o + 60 * __import__("math").sin(x / 170 + i * 0.4)) for x in range(-20, w + 20, 10)]
        d.line(pts, fill=(255, 255, 255, 22), width=2)
    import random
    rnd = random.Random(7)
    for gy in range(9):
        for gx in range(14):
            if rnd.random() > 0.5:
                x, y = 860 + gx * 24, 60 + gy * 24
                d.rounded_rectangle([x, y, x + 19, y + 19], radius=3, fill=(255, 255, 255, int(rnd.random() * 40)))
    img.paste(tile(150), (90, 150), tile(150))
    d.text((90, 340), SITE["name"], font=ImageFont.truetype(SERIF, 64), fill=(255, 255, 255))
    accent_bar(d, 92, 428, 312, 434)
    tag = SITE["tagline"]
    f = ImageFont.truetype(SANS, 28)
    words, lines, cur = tag.split(), [], ""
    for wd in words:
        test = (cur + " " + wd).strip()
        if d.textlength(test, font=f) > 940:
            lines.append(cur); cur = wd
        else:
            cur = test
    lines.append(cur)
    for i, line in enumerate(lines):
        d.text((90, 462 + i * 40), line, font=f, fill=(255, 255, 255, 215))
    d.text((90, 92), "RESEARCH LAB  ·  DHAKA, BANGLADESH", font=ImageFont.truetype(SANS_B, 20), fill=(245, 172, 102))
    out = ROOT / "assets" / "og-card.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, optimize=True)
    return out


def main():
    print("wrote", og_card().relative_to(ROOT))
    tile(32, 0.22).save(ROOT / "assets" / "favicon-32.png")
    apple = Image.new("RGB", (180, 180), NAVY)
    t = tile(180, 0.0)
    apple.paste(t, (0, 0), t)
    apple.save(ROOT / "assets" / "apple-touch-icon.png")
    (ROOT / "favicon.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
        '<defs><linearGradient id="a" x1="0" x2="1"><stop offset="0" stop-color="#E08A3C"/><stop offset="1" stop-color="#4FA3A5"/></linearGradient></defs>'
        '<rect width="64" height="64" rx="14" fill="#0F1E2E"/>'
        '<text x="32" y="42" font-family="Georgia,serif" font-size="36" font-weight="700" fill="#fff" text-anchor="middle">&#931;</text>'
        '<rect x="13" y="50" width="38" height="4" rx="2" fill="url(#a)"/></svg>\n', encoding="utf-8")
    print("wrote assets/favicon-32.png, assets/apple-touch-icon.png, favicon.svg")


if __name__ == "__main__":
    main()
