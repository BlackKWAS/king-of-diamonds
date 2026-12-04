# -*- coding: utf-8 -*-
"""Import the Public-Domain-and-CC0-Playing-Cards PNG deck.

Usage:
    python import_cc0_deck.py "C:/path/to/Public-Domain-and-CC0-Playing-Cards-main/png cards"

The 52 faces and the blue back are resized to the project's 750x1050 canvas.
"""
import argparse
import os
import shutil

from PIL import Image

W, H = 750, 1050
SUITS = [
    ("S", "spades"),
    ("H", "hearts"),
    ("D", "diamonds"),
    ("C", "clubs"),
]
RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]
RANK_FILES = {"A": "ace", "J": "jack", "Q": "queen", "K": "king"}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source", help="path to the pack's 'png cards' directory")
    args = parser.parse_args()
    src = os.path.abspath(args.source)
    dst = os.path.dirname(os.path.abspath(__file__))
    written = 0

    for suit_code, suit_dir in SUITS:
        for rank in RANKS:
            rank_file = RANK_FILES.get(rank, rank)
            source = os.path.join(
                src, "card fronts", suit_dir,
                "%s of %s.png" % (rank_file, suit_dir))
            if not os.path.exists(source):
                raise FileNotFoundError(source)
            image = Image.open(source).convert("RGBA").resize((W, H), Image.LANCZOS)
            image.save(os.path.join(dst, rank + suit_code + ".png"), optimize=True)
            written += 1

    back_source = os.path.join(src, "card backs", "card back blue.png")
    Image.open(back_source).convert("RGBA").resize((W, H), Image.LANCZOS).save(
        os.path.join(dst, "card_back.png"), optimize=True)
    written += 1

    # Keep a small contact sheet for quick visual checks.
    names = ["card_back.png", "AS.png", "AH.png", "10D.png",
             "JC.png", "QH.png", "KS.png", "card_template.png"]
    thumb_w, thumb_h, margin = 170, 238, 12
    cols, rows = 4, 2
    sheet = Image.new("RGB", (cols * thumb_w + (cols + 1) * margin,
                              rows * thumb_h + (rows + 1) * margin),
                      (244, 244, 244))
    for i, name in enumerate(names):
        path = os.path.join(dst, name)
        if not os.path.exists(path):
            continue
        thumb = Image.open(path).convert("RGBA").resize(
            (thumb_w, thumb_h), Image.LANCZOS)
        x = margin + (i % cols) * (thumb_w + margin)
        y = margin + (i // cols) * (thumb_h + margin)
        sheet.paste(thumb, (x, y), thumb)
    sheet.save(os.path.join(dst, "preview.png"), optimize=True)

    license_source = os.path.join(src, "..", "LICENSE")
    if os.path.exists(license_source):
        shutil.copyfile(license_source, os.path.join(dst, "LICENSE-CC0.txt"))

    print("imported %d card images and refreshed preview.png" % written)


if __name__ == "__main__":
    main()
