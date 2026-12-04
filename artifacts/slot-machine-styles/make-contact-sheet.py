"""把四套老虎机外观预览拼成对比图。"""

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    name = "msyhbd.ttc" if bold else "msyh.ttc"
    return ImageFont.truetype(str(Path("C:/Windows/Fonts") / name), size)


def main() -> None:
    root = Path(sys.argv[1])
    items = [
        ("obsidian.png", "A · 黑曜石黄铜", "#d7b45d"),
        ("navy.png", "B · 海军蓝烟熏银", "#b8d0d5"),
        ("walnut.png", "C · 酒红胡桃木", "#c69b59"),
        ("ivory.png", "D · 象牙珐琅", "#ead9b3"),
    ]
    tile_w, tile_h = 600, 548
    margin, gap, caption_h = 28, 22, 54
    width = margin * 2 + tile_w * 2 + gap
    height = margin * 2 + caption_h * 2 + tile_h * 2 + gap
    sheet = Image.new("RGB", (width, height), "#090909")
    draw = ImageDraw.Draw(sheet)
    draw.text(
        (margin, 15),
        "K♦ 老虎机外观方向",
        fill="#f2e7c9",
        font=font(30, True),
    )
    draw.text(
        (width - 500, 24),
        "动画保持不变 · 仅比较机身造型与配色",
        fill="#9d9687",
        font=font(16),
    )

    for index, (filename, label, accent) in enumerate(items):
        image = Image.open(root / filename).convert("RGB")
        image.thumbnail((tile_w, tile_h), Image.Resampling.LANCZOS)
        x = margin + (index % 2) * (tile_w + gap)
        y = 62 + (index // 2) * (tile_h + caption_h + gap)
        image_x = x + (tile_w - image.width) // 2
        sheet.paste(image, (image_x, y))
        draw.rounded_rectangle(
            (x + 10, y + tile_h + 8, x + tile_w - 10, y + tile_h + 48),
            radius=6,
            fill="#11110f",
            outline="#2a2822",
        )
        draw.text(
            (x + 24, y + tile_h + 16),
            label,
            fill=accent,
            font=font(21, True),
        )

    output = root / "slot-machine-style-options.png"
    sheet.save(output, optimize=True)
    print("STYLE SHEET:", output)


if __name__ == "__main__":
    main()
