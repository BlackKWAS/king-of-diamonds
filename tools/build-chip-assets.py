from pathlib import Path

from PIL import Image, ImageColor, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "artifacts" / "chip-template" / "layers"
OUTPUT = ROOT / "assets" / "ui" / "chips"
OUTPUT.mkdir(parents=True, exist_ok=True)

CHIPS = [
    ("purple-500", "500", "#5B1665", "#2B0738"),
    ("black-100", "100", "#262832", "#111218"),
    ("blue-50", "50", "#1879C9", "#0B3F78"),
    ("green-20", "20", "#17A867", "#0A5A36"),
    ("cyan-10", "10", "#00C9E8", "#006A82"),
    ("red-5", "5", "#D82B42", "#791225"),
]


def tint_layer(filename, color):
    """保留图层透明度，用目标颜色重绘筹码底色或内面。"""
    source = Image.open(SOURCE / filename).convert("RGBA")
    mask = source.getchannel("A")
    fill = Image.new("RGBA", source.size, ImageColor.getrgb(color) + (255,))
    result = Image.new("RGBA", source.size, (0, 0, 0, 0))
    result.paste(fill, mask=mask)
    return result


def value_layer(text):
    """生成居中面值；三位数自动缩窄以保持在内圈里。"""
    layer = Image.new("RGBA", (1000, 1000), (0, 0, 0, 0))
    font_path = ROOT / "assets" / "fonts" / "LeagueGothic-Regular.ttf"
    size = 230 if len(text) == 1 else (210 if len(text) == 2 else 176)
    font = ImageFont.truetype(str(font_path), size)
    draw = ImageDraw.Draw(layer)
    draw.text((500, 506), text, anchor="mm", font=font, fill="#F2E7C9")
    return layer


def compose(filename, value, base_color, inner_color):
    canvas = Image.new("RGBA", (1000, 1000), (0, 0, 0, 0))
    layers = [
        Image.open(SOURCE / "00_Shadow.png").convert("RGBA"),
        tint_layer("10_Base_Red.png", base_color),
    ]
    layers.extend(
        Image.open(SOURCE / f"11_Edge_Spot_{index:02d}.png").convert("RGBA")
        for index in range(1, 9)
    )
    layers.extend([
        tint_layer("20_Inner_Face.png", inner_color),
        Image.open(SOURCE / "21_Inner_Ring_Gold.png").convert("RGBA"),
        value_layer(value),
        Image.open(SOURCE / "80_Clay_Texture.png").convert("RGBA"),
        Image.open(SOURCE / "90_Soft_Highlight.png").convert("RGBA"),
    ])
    for layer in layers:
        canvas = Image.alpha_composite(canvas, layer)

    # 裁掉 1000×1000 画布的大片透明留白，输出可直接用于 50px 游戏筹码。
    canvas = canvas.crop((195, 205, 815, 825)).resize((512, 512), Image.Resampling.LANCZOS)
    target = OUTPUT / f"chip-{filename}.png"
    canvas.save(target, optimize=True)
    return canvas


preview_width = max(1200, 90 + len(CHIPS) * 290)
preview = Image.new("RGBA", (preview_width, 360), (20, 67, 47, 255))
label_font = ImageFont.truetype(
    str(ROOT / "assets" / "fonts" / "LeagueGothic-Regular.ttf"), 34
)
draw = ImageDraw.Draw(preview)
for index, (filename, value, base_color, inner_color) in enumerate(CHIPS):
    chip = compose(filename, value, base_color, inner_color)
    thumb = chip.resize((220, 220), Image.Resampling.LANCZOS)
    x = 45 + index * 290
    preview.alpha_composite(thumb, (x, 42))
    draw.text((x + 110, 300), f"{filename.upper()}", anchor="mm",
              font=label_font, fill="#F2E7C9")
preview.save(OUTPUT / "preview.png", optimize=True)
print(f"Generated {len(CHIPS)} chips and preview in {OUTPUT}")
