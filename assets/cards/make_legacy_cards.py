# -*- coding: utf-8 -*-
"""Generate a standard poker-size playing-card set.

Outputs (all 750 x 1050 px, i.e. 63.5 x 88.9 mm at 300 DPI, ratio 5:7):
  - 52 French-suited card faces with corner indices and a center pip
  - card_back.png
  - card_template.png (trim line + safe-area guides)
  - preview.png (contact sheet for quick visual check)
"""
import math
import os

from PIL import Image, ImageDraw, ImageFont

W, H = 750, 1050
RADIUS = 38
OUT = os.path.dirname(os.path.abspath(__file__))

RED = (197, 26, 43)
BLACK = (30, 30, 34)

SUITS = {
    "S": ("\u2660", BLACK),  # spade
    "H": ("\u2665", RED),    # heart
    "D": ("\u2666", RED),    # diamond
    "C": ("\u2663", BLACK),  # club
}
RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]

FONT_DIR = r"C:\Windows\Fonts"


def find_font(*names):
    for name in names:
        path = os.path.join(FONT_DIR, name)
        if os.path.exists(path):
            return path
    return None


RANK_FONT_PATH = find_font("arialbd.ttf", "arial.ttf", "segoeuib.ttf", "segoeui.ttf")
SUIT_FONT_PATH = find_font("seguisym.ttf", "arial.ttf", "segoeui.ttf")
LABEL_FONT_PATH = find_font("arial.ttf", "segoeui.ttf")


def load_font(path, size):
    if path is None:
        return ImageFont.load_default()
    return ImageFont.truetype(path, size)


def rr(draw, box, radius, fill=None, outline=None, width=1):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def draw_index(base, rank, suit, color, x, y, flip):
    """Draw a corner index (rank over suit) centered at (x, y)."""
    size = (240, 250)
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    rank_font = load_font(RANK_FONT_PATH, 150)
    suit_font = load_font(SUIT_FONT_PATH, 112)
    d.text((size[0] // 2, 76), rank, font=rank_font, fill=color + (255,), anchor="mm")
    d.text((size[0] // 2, 184), suit, font=suit_font, fill=color + (255,), anchor="mm")
    if flip:
        layer = layer.rotate(180)
    base.paste(layer, (x - size[0] // 2, y - size[1] // 2), layer)


def draw_center(base, suit, color):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    suit_font = load_font(SUIT_FONT_PATH, 460)
    d.text((W // 2, H // 2 + 8), suit, font=suit_font, fill=color + (255,), anchor="mm")
    base.paste(layer, (0, 0), layer)


def make_face(rank, suit_code):
    suit, color = SUITS[suit_code]
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rr(d, (0, 0, W - 1, H - 1), RADIUS, fill=(255, 255, 255, 255),
       outline=(205, 205, 205, 255), width=2)
    draw_index(img, rank, suit, color, 78, 102, flip=False)
    draw_index(img, rank, suit, color, W - 78, H - 102, flip=True)
    draw_center(img, suit, color)
    return img


def make_back():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    navy = (28, 54, 126, 255)
    white = (255, 255, 255, 255)
    rr(d, (0, 0, W - 1, H - 1), RADIUS, fill=navy)
    rr(d, (40, 40, W - 41, H - 41), RADIUS - 12, outline=white, width=10)
    rr(d, (58, 58, W - 59, H - 59), RADIUS - 20, outline=white, width=2)

    cx, cy = W // 2, H // 2
    for r in (150, 92):
        diamond = [(cx, cy - r), (cx + r, cy), (cx, cy + r), (cx - r, cy)]
        d.polygon(diamond, outline=white)
    diamond_inner = [(cx, cy - 92), (cx + 92, cy), (cx, cy + 92), (cx - 92, cy)]
    d.polygon(diamond_inner, fill=navy)

    for px, py in ((78, 78), (W - 78, 78), (78, H - 78), (W - 78, H - 78)):
        d.ellipse([px - 10, py - 10, px + 10, py + 10], fill=white)
    return img


def dash_line(d, p1, p2, color, width=2, dash=20, gap=14):
    x1, y1 = p1
    x2, y2 = p2
    length = math.hypot(x2 - x1, y2 - y1)
    if length == 0:
        return
    dx, dy = (x2 - x1) / length, (y2 - y1) / length
    pos = 0.0
    while pos < length:
        end = min(pos + dash, length)
        d.line([x1 + dx * pos, y1 + dy * pos, x1 + dx * end, y1 + dy * end],
               fill=color, width=width)
        pos += dash + gap


def make_template():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rr(d, (0, 0, W - 1, H - 1), RADIUS, fill=(255, 255, 255, 255),
       outline=(20, 20, 20, 255), width=3)

    m = 60
    pts = [(m, m), (W - m, m), (W - m, H - m), (m, H - m)]
    for i in range(4):
        dash_line(d, pts[i], pts[(i + 1) % 4], (220, 40, 40, 255), width=2)

    label = load_font(LABEL_FONT_PATH, 48)
    small = load_font(LABEL_FONT_PATH, 30)
    d.text((W // 2, H // 2 - 50), "SAFE AREA", font=label,
           fill=(220, 40, 40, 255), anchor="mm")
    d.text((W // 2, H // 2 + 10), "keep text inside", font=small,
           fill=(165, 165, 165, 255), anchor="mm")
    d.text((W // 2, H - 72), "750x1050 px = 63.5x88.9 mm @ 300 dpi", font=small,
           fill=(120, 120, 120, 255), anchor="mm")
    return img


def make_preview(paths, cols=4, thumb_w=190):
    thumb_h = int(thumb_w * H / W)
    margin = 14
    rows = (len(paths) + cols - 1) // cols
    sheet = Image.new("RGBA",
                      (cols * thumb_w + (cols + 1) * margin,
                       rows * thumb_h + (rows + 1) * margin),
                      (244, 244, 244, 255))
    for i, path in enumerate(paths):
        im = Image.open(path).convert("RGBA").resize((thumb_w, thumb_h), Image.LANCZOS)
        r, c = divmod(i, cols)
        sheet.paste(im, (margin + c * (thumb_w + margin),
                         margin + r * (thumb_h + margin)), im)
    return sheet


def main():
    os.makedirs(OUT, exist_ok=True)
    made = []

    back = make_back()
    back.save(os.path.join(OUT, "card_back.png"))
    made.append("card_back.png")

    for suit_code in SUITS:
        for rank in RANKS:
            name = f"{rank}{suit_code}.png"
            make_face(rank, suit_code).save(os.path.join(OUT, name))
            made.append(name)

    make_template().save(os.path.join(OUT, "card_template.png"))
    made.append("card_template.png")

    preview_paths = ["card_back.png", "AS.png", "2H.png", "10D.png",
                     "JC.png", "QH.png", "KS.png", "card_template.png"]
    preview = make_preview([os.path.join(OUT, p) for p in preview_paths])
    preview.save(os.path.join(OUT, "preview.png"))

    print(f"generated {len(made)} files in {OUT}")
    print("fonts -> rank:", RANK_FONT_PATH, "| suit:", SUIT_FONT_PATH)


if __name__ == "__main__":
    main()
