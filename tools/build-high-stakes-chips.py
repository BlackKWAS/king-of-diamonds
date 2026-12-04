"""以当前在用的 500 点筹码为母版，生成五种高端对局材质筹码。"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageColor, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets" / "ui" / "chips" / "chip-purple-500.png"
OUTPUT = ROOT / "assets" / "ui" / "chips" / "high-stakes"
SIZE = 512
# 以旧版 50K 的字高作为全套统一基准，避免数字占满中心圆面。
NUMERAL_FONT_SIZE = 136

CHIPS = [
    {
        "file": "chip-marble-white-1000.png",
        "value": "1K",
        "label": "1,000",
        "material": "white-marble",
        "numeral": "#172327",
        "outline": None,
        "note": "WHITE MARBLE / GOLD",
    },
    {
        "file": "chip-emerald-2000.png",
        "value": "2K",
        "label": "2,000",
        "material": "emerald",
        "numeral": "#F3E8D1",
        "outline": "#06271F",
        "note": "EMERALD / GOLD",
    },
    {
        "file": "chip-ultramarine-5000.png",
        "value": "5K",
        "label": "5,000",
        "material": "ultramarine",
        "numeral": "#F1EBDA",
        "outline": "#071845",
        "note": "ULTRAMARINE / GOLD",
    },
    {
        "file": "chip-deep-red-10000.png",
        "value": "10K",
        "label": "10,000",
        "material": "deep-red",
        "numeral": "#F3E4C7",
        "outline": "#2D060F",
        "note": "DEEP RED / GOLD",
    },
    {
        "file": "chip-marble-black-50000.png",
        "value": "50K",
        "label": "50,000",
        "material": "black-marble",
        "numeral": "#F0D998",
        "outline": "#050708",
        "note": "BLACK MARBLE / GOLD",
    },
]


def hex_rgb(value):
    """把十六进制颜色转换成浮点 RGB 数组。"""
    value = value.lstrip("#")
    return np.array([
        int(value[index:index + 2], 16)
        for index in (0, 2, 4)
    ], dtype=np.float32)


def mix_color(first, second, amount):
    """按 0–1 比例混合两种颜色。"""
    return first + (second - first) * amount[:, :, None]


def fractal_noise(seed, size=SIZE):
    """叠加多个尺度的噪声，形成大理石和宝石所需的自然纹理。"""
    rng = np.random.default_rng(seed)
    result = np.zeros((size, size), dtype=np.float32)
    for grid, weight, blur in [
        (8, .42, 3),
        (16, .25, 2),
        (32, .17, 1),
        (64, .10, 1),
        (128, .06, 0),
    ]:
        raw = rng.integers(0, 256, (grid, grid), dtype=np.uint8)
        layer = Image.fromarray(raw, "L").resize(
            (size, size),
            Image.Resampling.BICUBIC,
        )
        if blur:
            layer = layer.filter(ImageFilter.GaussianBlur(blur))
        result += np.asarray(layer, dtype=np.float32) / 255 * weight
    result -= result.min()
    return result / max(float(result.max()), .001)


def marble_texture(seed, base, vein, secondary, contrast=1.0):
    """生成柔和的石纹底色与两层错落脉络。"""
    yy, xx = np.mgrid[:SIZE, :SIZE].astype(np.float32)
    noise = fractal_noise(seed)
    warp = fractal_noise(seed + 1)
    gate = fractal_noise(seed + 2)

    first_wave = np.sin(
        xx * .018 + yy * .004 + warp * 9.5 + noise * .55
    )
    second_wave = np.sin(
        xx * -.006 + yy * .015 + warp * 12.0 + 1.8
    )
    first_vein = np.exp(-(first_wave / .085) ** 2)
    second_vein = np.exp(-(second_wave / .052) ** 2)
    cloud = np.clip((gate - .42) * .20, 0, .08)
    first_alpha = np.clip(
        first_vein * (.14 + warp * .32) * (.58 + gate * .42) * contrast,
        0,
        .48,
    )
    second_alpha = np.clip(
        second_vein * .19 * (.48 + gate * .52) * contrast,
        0,
        .30,
    )

    stone = hex_rgb(base)
    grain = (noise - .5) * 14
    texture = stone + grain[:, :, None]
    texture = mix_color(texture, hex_rgb(secondary), cloud)
    texture = mix_color(
        texture,
        hex_rgb(vein),
        first_alpha,
    )
    texture = mix_color(
        texture,
        hex_rgb(secondary),
        second_alpha,
    )
    return np.clip(texture, 0, 255)


def jewel_texture(seed, base, light, dark):
    """生成带放射状切面和细晶线的宝石内部纹理。"""
    yy, xx = np.mgrid[:SIZE, :SIZE].astype(np.float32)
    noise = fractal_noise(seed)
    fine = fractal_noise(seed + 1)
    halo = np.clip(
        1 - np.sqrt((xx - 168) ** 2 + (yy - 148) ** 2) / 430,
        0,
        1,
    )
    angle = np.arctan2(yy - 256, xx - 256)
    radius = np.sqrt((xx - 256) ** 2 + (yy - 256) ** 2)
    facets = .5 + .5 * np.cos(angle * 8 + (noise - .5) * 1.8)
    facet_edges = np.exp(
        -(np.sin(angle * 8) / .10) ** 2
    )
    striations = (
        np.sin(radius * .085 + angle * 3 + fine * 3.2) * .5 + .5
    )
    amount = np.clip(
        .50
        + halo * .20
        + (facets - .5) * .13
        + (striations - .5) * .045
        + (noise - .5) * .09,
        .24,
        .86,
    )
    texture = mix_color(hex_rgb(dark), hex_rgb(base), amount)
    glint = np.clip(
        facet_edges * .10
        + (striations - .72) * .11
        + (fine - .68) * .12,
        0,
        .20,
    )
    return mix_color(texture, hex_rgb(light), glint)


def ultramarine_texture(seed):
    """生成群青底、青金石色带和细金矿物点。"""
    yy, xx = np.mgrid[:SIZE, :SIZE].astype(np.float32)
    noise = fractal_noise(seed)
    fine = fractal_noise(seed + 1)
    wave = np.sin(xx * .024 + yy * .012 + noise * 8.5)
    bands = np.exp(-(wave / .14) ** 2)
    amount = np.clip(.58 + (noise - .5) * .16, .36, .78)
    texture = mix_color(
        hex_rgb("#0C205C"),
        hex_rgb("#294DA2"),
        amount,
    )
    texture = mix_color(texture, hex_rgb("#4C70C3"), bands * .16)
    flecks = np.clip((fine - .82) / .18, 0, 1)
    return mix_color(texture, hex_rgb("#C6A75A"), flecks * .24)


def deep_red_texture(seed):
    """生成深红底与低对比放射刻线。"""
    yy, xx = np.mgrid[:SIZE, :SIZE].astype(np.float32)
    noise = fractal_noise(seed)
    angle = np.arctan2(yy - 256, xx - 256)
    radius = np.sqrt((xx - 256) ** 2 + (yy - 256) ** 2)
    rays = .5 + .5 * np.cos(angle * 16 + noise * 1.4)
    arcs = .5 + .5 * np.sin(radius * .075 + noise * 4.0)
    amount = np.clip(
        .54 + (rays - .5) * .055 + (arcs - .5) * .045
        + (noise - .5) * .10,
        .36,
        .72,
    )
    texture = mix_color(
        hex_rgb("#360711"),
        hex_rgb("#7A192C"),
        amount,
    )
    return mix_color(texture, hex_rgb("#A83A4C"), rays * .055)


def gold_texture(seed):
    """生成带斜向高光和细密反射纹的金属金色。"""
    yy, xx = np.mgrid[:SIZE, :SIZE].astype(np.float32)
    noise = fractal_noise(seed)
    top_left = (
        .52
        + (1 - yy / SIZE) * .18
        + (1 - xx / SIZE) * .10
        + noise * .12
    )
    brushed = np.sin(xx * .22 + yy * .035 + noise * 4.8) * .045
    specular = np.exp(
        -((yy - (xx * .28 + 64)) / 34) ** 2
    ) * .16
    amount = np.clip(top_left + brushed + specular, 0, 1)

    dark = hex_rgb("#4D2D08")
    middle = hex_rgb("#A96C16")
    light = hex_rgb("#E6BE57")
    first = mix_color(dark, middle, np.clip(amount / .62, 0, 1))
    second = mix_color(middle, light, np.clip((amount - .55) / .45, 0, 1))
    return np.where(amount[:, :, None] < .62, first, second)


def material_texture(chip):
    """按材质名称返回对应筹码正面的颜色纹理。"""
    material = chip["material"]
    if material == "white-marble":
        return marble_texture(
            101,
            "#F0EDE5",
            "#858784",
            "#C3B6AA",
            contrast=1.0,
        )
    if material == "black-marble":
        return marble_texture(
            505,
            "#101318",
            "#7D8184",
            "#B5B1A7",
            contrast=1.16,
        )
    if material == "emerald":
        return jewel_texture(202, "#0E674D", "#2A9B76", "#052F24")
    if material == "ultramarine":
        return ultramarine_texture(303)
    return deep_red_texture(404)


def marking_alpha(source_rgb):
    """从当前筹码的紫色底面和白色彩边关系提取金色印刷覆盖。"""
    source_base = hex_rgb("#5B1665")
    source_mark = hex_rgb("#E8DBCC")
    direction = source_base - source_mark
    divisor = float(np.sum(direction * direction)) or 1
    coverage = np.clip(
        np.sum((source_rgb - source_mark) * direction, axis=2) / divisor,
        0,
        1,
    )
    brightness = np.max(source_rgb, axis=2)
    bright_marks = np.clip((brightness - 112) / 100, 0, 1)
    return np.maximum(1 - coverage, bright_marks)[:, :, None]


def compose(chip):
    """保留当前筹码外轮廓，替换正面材质、边值和中心面额。"""
    source = Image.open(SOURCE).convert("RGBA")
    pixels = np.asarray(source, dtype=np.float32).copy()
    alpha = pixels[:, :, 3]
    texture = material_texture(chip)
    gold = gold_texture(606)

    luminance = np.mean(pixels[:, :, :3], axis=2, keepdims=True)
    shade = np.clip(.68 + luminance / 255 * .38, .65, 1.08)
    surface = np.clip(texture * shade, 0, 255)
    marks = marking_alpha(pixels[:, :, :3])
    composed = surface * (1 - marks) + gold * marks
    yy, xx = np.mgrid[:SIZE, :SIZE].astype(np.float32)
    radius = np.sqrt((xx - 256) ** 2 + (yy - 256) ** 2)

    # 中心补面使用独立的柔和光照，不再读取旧数字的亮度，避免 500 残影。
    clean_light = .76 + np.clip(1 - radius / 420, 0, 1)[:, :, None] * .06
    clean_center = np.clip(texture * clean_light, 0, 255)
    center_blend = np.clip((146 - radius) / 22, 0, 1)[:, :, None]
    pixels[:, :, :3] = (
        composed * (1 - center_blend)
        + clean_center * center_blend
    )
    image = Image.fromarray(
        np.uint8(np.clip(pixels, 0, 255)),
        "RGBA",
    )

    # 面值在 4 倍画布上排版后缩小，避免偏移阴影造成双影和发虚。
    # 所有面值使用旧版 50K 的相同字高，不再逐级缩放。
    scale = 4
    text_layer = Image.new(
        "RGBA",
        (SIZE * scale, SIZE * scale),
        (0, 0, 0, 0),
    )
    draw = ImageDraw.Draw(text_layer)
    font = ImageFont.truetype(
        "C:/Windows/Fonts/timesbd.ttf",
        NUMERAL_FONT_SIZE * scale,
    )
    outline = chip["outline"]
    draw.text(
        (256 * scale, 258 * scale),
        chip["value"],
        anchor="mm",
        font=font,
        fill=ImageColor.getrgb(chip["numeral"]) + (255,),
        stroke_width=scale if outline else 0,
        stroke_fill=(
            ImageColor.getrgb(outline) + (220,)
            if outline
            else None
        ),
    )
    text_layer = text_layer.resize(
        (SIZE, SIZE),
        Image.Resampling.LANCZOS,
    )
    image = Image.alpha_composite(image, text_layer)

    # 透明区域必须保持完全透明，不能带出材质底色。
    output = np.asarray(image, dtype=np.uint8).copy()
    output[:, :, 3] = alpha.astype(np.uint8)
    return Image.fromarray(output, "RGBA")


def add_game_size_chips(preview, chips):
    """在预览右上角放入 51px 实机尺寸，检查数字与金属边是否可读。"""
    font = ImageFont.truetype(
        str(ROOT / "assets" / "fonts" / "LeagueSpartan-Bold.ttf"),
        18,
    )
    draw = ImageDraw.Draw(preview)
    draw.text(
        (1830, 42),
        "GAME SIZE · 51 PX",
        font=font,
        fill="#78969B",
        anchor="rm",
    )
    items = [Image.open(SOURCE).convert("RGBA"), *[
        Image.open(OUTPUT / chip["file"]).convert("RGBA")
        for chip in chips
    ]]
    for index, image in enumerate(items):
        thumb = image.resize((51, 51), Image.Resampling.LANCZOS)
        preview.alpha_composite(thumb, (1588 + index * 55, 67))


def write_preview(chips):
    width = 1900
    height = 650
    preview = Image.new("RGBA", (width, height), (8, 24, 34, 255))
    glow = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    glow_draw = ImageDraw.Draw(glow)
    glow_draw.ellipse(
        (70, 58, width - 70, height - 8),
        fill=(18, 64, 51, 96),
    )
    glow = glow.filter(ImageFilter.GaussianBlur(58))
    preview = Image.alpha_composite(preview, glow)
    draw = ImageDraw.Draw(preview)

    title_font = ImageFont.truetype(
        str(ROOT / "assets" / "fonts" / "LeagueGothic-Regular.ttf"),
        52,
    )
    label_font = ImageFont.truetype(
        str(ROOT / "assets" / "fonts" / "LeagueGothic-Regular.ttf"),
        34,
    )
    note_font = ImageFont.truetype(
        str(ROOT / "assets" / "fonts" / "LeagueSpartan-Bold.ttf"),
        17,
    )
    body_font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 18)

    draw.text(
        (68, 40),
        "HIGH STAKES",
        font=title_font,
        fill="#E4D4B0",
        anchor="lm",
    )
    draw.text(
        (68, 84),
        "方块K · 当前筹码母版 / 金属金彩边",
        font=body_font,
        fill="#9CB5B7",
        anchor="lm",
    )

    entries = [
        {
            "file": None,
            "label": "CURRENT",
            "note": "500 / ACTIVE SET",
        },
        *chips,
    ]
    centers = [180, 500, 820, 1140, 1460, 1780]
    for center_x, chip in zip(centers, entries):
        source = SOURCE if chip["file"] is None else OUTPUT / chip["file"]
        image = Image.open(source).convert("RGBA")
        thumb = image.resize((270, 270), Image.Resampling.LANCZOS)
        preview.alpha_composite(thumb, (center_x - 135, 155))
        draw.text(
            (center_x, 500),
            chip["label"],
            font=label_font,
            fill="#F2E7C9",
            anchor="mm",
        )
        draw.text(
            (center_x, 540),
            chip["note"],
            font=note_font,
            fill="#8FA9AD",
            anchor="mm",
        )

    add_game_size_chips(preview, chips)
    preview.save(OUTPUT / "preview.png", optimize=True)


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for chip in CHIPS:
        compose(chip).save(OUTPUT / chip["file"], optimize=True)
        print(f"CHIP {chip['file']} {chip['value']}")
    write_preview(CHIPS)
    print(f"PREVIEW {OUTPUT / 'preview.png'}")


if __name__ == "__main__":
    main()
