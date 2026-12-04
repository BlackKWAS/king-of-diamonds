"""把双色 3D 打印筹码转换成游戏使用的 2D PNG。

5、10、100 直接使用 3MF 自带俯视图的原始像素，不重画外圈、色斑、
白色短划和面值字体。20、50、500 也只使用源图里的真实数字字形，
外圈和面值都不是用系统字体重新绘制的。

游戏原有面额是 5、10、20、50、100、500，因此保留这套经济面额；
其中 20 使用真实的 25 筹码造型，50 使用真实的蓝色 10 筹码造型，
500 使用真实的黑色 100 筹码造型并染成紫色。
"""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont


SIZE = 512
SCALE = 4
CANVAS = SIZE * SCALE
MARGIN = 32
CHIP_DIAMETER = SIZE - MARGIN * 2

# 3MF 顶部预览中的真实筹码包围盒。故意写死像素坐标，方便逐枚核对；
# 相邻筹码之间有透明空隙，不能用一个统一半径去猜。
SOURCE_CHIPS = {
    "1": {
        "file": "top_1.png",
        "box": (90, 90, 170, 170),
        "color": "#2549C9",
    },
    "5": {
        "file": "top_1.png",
        "box": (258, 90, 338, 170),
        "color": "#DC1F1F",
    },
    "10": {
        "file": "top_1.png",
        "box": (90, 258, 170, 338),
        "color": "#2448C8",
    },
    "25": {
        "file": "top_1.png",
        "box": (258, 258, 338, 338),
        "color": "#09B632",
    },
    "100": {
        "file": "top_2.png",
        "box": (169, 174, 250, 254),
        "color": "#000000",
    },
}

GAME_CHIPS = [
    {
        "value": "5",
        "file": "chip-red-5.png",
        "label": "CYAN 5 / SOURCE EDGE",
        "source": "5",
        "recolor": ("#DC1F1F", "#00C9E8"),
    },
    {
        "value": "10",
        "file": "chip-cyan-10.png",
        "label": "BLUE 10 / SOURCE",
        "source": "10",
        "recolor": ("#2448C8", "#2E4D8F"),
    },
    {
        "value": "20",
        "file": "chip-green-20.png",
        "label": "GREEN 20 / SOURCE EDGE",
        "source": "25",
        "replace_value": True,
        "recolor": ("#09B632", "#176347"),
    },
    {
        "value": "50",
        "file": "chip-blue-50.png",
        "label": "RED 50 / SOURCE EDGE",
        "source": "5",
        "replace_value": True,
        "recolor": ("#DC1F1F", "#8A2638"),
    },
    {
        "value": "100",
        "file": "chip-black-100.png",
        "label": "BLACK 100 / SOURCE",
        "source": "100",
        "recolor": ("#000000", "#171A1D"),
    },
    {
        "value": "500",
        "file": "chip-purple-500.png",
        "label": "PURPLE 500 / SOURCE EDGE",
        "source": "100",
        "replace_value": True,
        "recolor": ("#000000", "#5B1665"),
    },
]

SOURCE_PREVIEW = [
    ("BLUE 1", "1"),
    ("RED 5", "5"),
    ("BLUE 10", "10"),
    ("GREEN 25", "25"),
    ("BLACK 100", "100"),
]

# 这些包围盒来自源图里的实际白色数字。先用最小包围盒裁出字形，
# 再放到目标筹码上，因此 20、50、500 的字形和衬线都与源文件一致。
GLYPHS = {
    "2_two_digit": ("25", (283, 287, 297, 308)),
    "5_two_digit": ("25", (299, 287, 313, 308)),
    "0_two_digit": ("10", (130, 287, 145, 308)),
    "5_three_digit": ("5", (289, 117, 306, 143)),
    "0_three_digit": ("100", (203, 205, 216, 223)),
}


def rgb(hex_color, alpha=255):
    value = hex_color.lstrip("#")
    return tuple(int(value[index:index + 2], 16) for index in (0, 2, 4)) + (alpha,)


def source_chip_image(source_dir, source_name):
    """裁出原始俯视图中的一枚筹码，并补成正方形以避免比例失真。"""
    style = SOURCE_CHIPS[source_name]
    source = Image.open(source_dir / style["file"]).convert("RGBA")
    crop = source.crop(style["box"])

    square_size = max(crop.size)
    square = Image.new("RGBA", (square_size, square_size), (0, 0, 0, 0))
    square.alpha_composite(
        crop,
        ((square_size - crop.width) // 2, (square_size - crop.height) // 2),
    )
    return square


def resize_chip(image):
    chip = image.resize(
        (CHIP_DIAMETER, CHIP_DIAMETER),
        Image.Resampling.LANCZOS,
    )
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    canvas.alpha_composite(chip, (MARGIN, MARGIN))
    return canvas


def extract_glyph_mask(source_dir, glyph_name):
    """从彩色筹码中央提取真实文字的抗锯齿灰度蒙版。"""
    source_name, box = GLYPHS[glyph_name]
    style = SOURCE_CHIPS[source_name]
    source = Image.open(source_dir / style["file"]).convert("RGBA")
    glyph = np.asarray(source.crop(box), dtype=np.float32)
    base = np.asarray(rgb(style["color"])[:3], dtype=np.float32)
    luminance = glyph[:, :, :3].mean(axis=2)
    base_luminance = float(base.mean())
    white_luminance = 228.0
    strength = (luminance - base_luminance) / (
        white_luminance - base_luminance
    )
    strength = np.clip(strength * 255, 0, 255).astype(np.uint8)
    strength[strength < 9] = 0
    mask = Image.fromarray(strength, "L")
    bounds = mask.getbbox()
    if bounds is None:
        raise ValueError(f"没有找到字形：{glyph_name}")
    return mask.crop(bounds)


def dominant_surface_color(image):
    """取筹码中央出现次数最多的不透明颜色，保留源文件的真实色值。"""
    pixels = np.asarray(image, dtype=np.uint8)
    yy, xx = np.mgrid[:pixels.shape[0], :pixels.shape[1]]
    radius = pixels.shape[0] * .22
    center = (
        (xx - pixels.shape[1] / 2) ** 2
        + (yy - pixels.shape[0] / 2) ** 2
    ) <= radius ** 2

    visible = pixels[:, :, 3] > 200
    colors, counts = np.unique(
        pixels[center & visible, :3],
        axis=0,
        return_counts=True,
    )
    return tuple(int(channel) for channel in colors[counts.argmax()]) + (255,)


def recolor_source(image, source_color, target_color):
    """只给深色打印面换色，保留源图里的白色字、短划和边缘锯齿。"""
    source = np.asarray(rgb(source_color), dtype=np.float32)
    target = np.asarray(rgb(target_color), dtype=np.float32)
    pixels = np.asarray(image, dtype=np.float32).copy()
    alpha = pixels[:, :, 3]
    rgb_pixels = pixels[:, :, :3]

    if source[:3].max() < 60:
        # 黑色源筹码：浅灰文字和白色装饰不应被染色。
        mask = (alpha > 0) & (rgb_pixels.max(axis=2) < 170)
    else:
        # 彩色源图按色相识别主体，不碰白色部分。
        channel = int(source[:3].argmax())
        other_channels = [index for index in range(3) if index != channel]
        mask = (
            (alpha > 0)
            & (rgb_pixels[:, :, channel] > 55)
            & (
                rgb_pixels[:, :, channel]
                > rgb_pixels[:, :, other_channels[0]] * 1.18
            )
            & (
                rgb_pixels[:, :, channel]
                > rgb_pixels[:, :, other_channels[1]] * 1.10
            )
        )

    # 彩色打印面是平面色；保留少量灰度只用于抗锯齿，不额外生成噪点。
    luminance = rgb_pixels.mean(axis=2, keepdims=True) / 255
    shade = .88 + luminance * .12
    for channel in range(3):
        pixels[:, :, channel][mask] = np.clip(
            target[channel] * shade[:, :, 0][mask],
            0,
            255,
        )
    return Image.fromarray(np.uint8(np.clip(pixels, 0, 255)), "RGBA")


def paste_glyph(canvas, glyph, target_box):
    """把原始字形蒙版放到目标坐标；坐标以源筹码的正方形为准。"""
    scale = canvas.width / 80
    left, top, right, bottom = target_box
    mask = glyph.resize(
        (
            max(1, round((right - left) * scale)),
            max(1, round((bottom - top) * scale)),
        ),
        Image.Resampling.LANCZOS,
    )
    ink = Image.new("RGBA", mask.size, (228, 228, 228, 255))
    canvas.paste(
        ink,
        (round(left * scale), round(top * scale)),
        mask,
    )


def make_game_chip(source_dir, style):
    source = source_chip_image(source_dir, style["source"])

    if style.get("recolor"):
        source = recolor_source(source, *style["recolor"])

    if not style.get("replace_value"):
        return resize_chip(source)

    # 在 4 倍画布上处理中央面值；填色只覆盖文字附近，
    # 外围白环、12 段白色短划和六个边缘色块完全保留源图像素。
    image = source.resize(
        (CHIP_DIAMETER * SCALE, CHIP_DIAMETER * SCALE),
        Image.Resampling.LANCZOS,
    )
    surface = dominant_surface_color(source)
    if style.get("recolor"):
        target = rgb(style["recolor"][1])
        surface = tuple(round(channel * .88) for channel in target[:3]) + (255,)

    draw = ImageDraw.Draw(image)
    center = image.width / 2
    clean_radius = image.width * .285
    draw.ellipse(
        (
            center - clean_radius,
            center - clean_radius,
            center + clean_radius,
            center + clean_radius,
        ),
        fill=surface,
    )

    if style["value"] == "20":
        paste_glyph(
            image,
            extract_glyph_mask(source_dir, "2_two_digit"),
            (26, 30, 38, 49),
        )
        paste_glyph(
            image,
            extract_glyph_mask(source_dir, "0_two_digit"),
            (41, 30, 54, 49),
        )
    elif style["value"] == "50":
        paste_glyph(
            image,
            extract_glyph_mask(source_dir, "5_two_digit"),
            (25, 30, 38, 49),
        )
        paste_glyph(
            image,
            extract_glyph_mask(source_dir, "0_two_digit"),
            (41, 30, 54, 49),
        )
    elif style["value"] == "500":
        paste_glyph(
            image,
            extract_glyph_mask(source_dir, "5_three_digit"),
            (23, 32, 33, 48),
        )
        paste_glyph(
            image,
            extract_glyph_mask(source_dir, "0_three_digit"),
            (35, 32, 46, 48),
        )
        paste_glyph(
            image,
            extract_glyph_mask(source_dir, "0_three_digit"),
            (48, 32, 59, 48),
        )
    canvas = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    canvas.alpha_composite(image, (MARGIN * SCALE, MARGIN * SCALE))
    return canvas.resize((SIZE, SIZE), Image.Resampling.LANCZOS)


def paste_chip(canvas, chip, x, y):
    canvas.alpha_composite(chip, (x, y))


def make_preview(source_dir, output_dir, preview_path):
    """上方展示原始俯视图，下方展示游戏内六枚资产，方便逐项核对。"""
    width = 1800
    height = 720
    preview = Image.new("RGBA", (width, height), (15, 53, 40, 255))
    draw = ImageDraw.Draw(preview)
    font_path = Path(r"C:\Windows\Fonts\arial.ttf")
    label_font = ImageFont.truetype(str(font_path), 24)
    small_font = ImageFont.truetype(str(font_path), 18)

    draw.text(
        (54, 20),
        "3MF SOURCE TOP VIEW",
        font=label_font,
        fill=(228, 228, 228, 255),
    )
    draw.text(
        (54, 48),
        "Exact pixels from the supplied 3MF preview",
        font=small_font,
        fill=(164, 193, 177, 255),
    )
    for index, (label, source_name) in enumerate(SOURCE_PREVIEW):
        chip = resize_chip(source_chip_image(source_dir, source_name)).resize(
            (220, 220),
            Image.Resampling.LANCZOS,
        )
        x = 48 + index * 345
        paste_chip(preview, chip, x, 76)
        draw.text(
            (x + 110, 312),
            label,
            font=small_font,
            fill=(228, 228, 228, 255),
            anchor="mm",
        )

    draw.text(
        (54, 356),
        "APPROVAL CANDIDATES - NOT INSTALLED",
        font=label_font,
        fill=(228, 228, 228, 255),
    )
    draw.text(
        (54, 388),
        "Cyan 5 and vivid purple 500 are recolored; all edges come from the source",
        font=small_font,
        fill=(164, 193, 177, 255),
    )
    for index, style in enumerate(GAME_CHIPS):
        chip = Image.open(output_dir / style["file"]).convert("RGBA").resize(
            (230, 230),
            Image.Resampling.LANCZOS,
        )
        x = 38 + index * 292
        paste_chip(preview, chip, x, 420)
        draw.text(
            (x + 115, 676),
            style["label"],
            font=small_font,
            fill=(228, 228, 228, 255),
            anchor="mm",
        )

    preview.save(preview_path, optimize=True)


def save_source_references(source_dir, reference_dir):
    reference_dir.mkdir(parents=True, exist_ok=True)
    for source_name in SOURCE_CHIPS:
        image = resize_chip(source_chip_image(source_dir, source_name))
        image.save(
            reference_dir / f"source-chip-{source_name}.png",
            optimize=True,
        )


def parse_args():
    parser = argparse.ArgumentParser(description="从 3MF 俯视图生成 2D 筹码")
    parser.add_argument(
        "--top-source-dir",
        required=True,
        help="包含 top_1.png、top_2.png 的 3MF Metadata 目录",
    )
    parser.add_argument(
        "--output-dir",
        default="artifacts/pokerchip-candidate",
        help="六枚审批稿的输出目录；审批前不要指向 assets/ui/chips",
    )
    parser.add_argument(
        "--reference-dir",
        default="artifacts/pokerchip-2d-reference",
        help="原始面额 1、5、10、25、100 的参考输出目录",
    )
    parser.add_argument(
        "--preview",
        default="artifacts/pokerchip-candidate/preview.png",
        help="源图与游戏资产并排预览的路径",
    )
    return parser.parse_args()


def main():
    args = parse_args()
    source_dir = Path(args.top_source_dir)
    output_dir = Path(args.output_dir)
    reference_dir = Path(args.reference_dir)
    preview_path = Path(args.preview)

    output_dir.mkdir(parents=True, exist_ok=True)
    preview_path.parent.mkdir(parents=True, exist_ok=True)

    for style in GAME_CHIPS:
        chip = make_game_chip(source_dir, style)
        chip.save(output_dir / style["file"], optimize=True)
        print(f"CHIP {style['file']} {style['value']}", flush=True)

    save_source_references(source_dir, reference_dir)
    make_preview(source_dir, output_dir, preview_path)
    print(f"PREVIEW {preview_path}", flush=True)


if __name__ == "__main__":
    main()
