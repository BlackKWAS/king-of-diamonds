from pathlib import Path
from math import cos, radians, sin

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont


SIZE = 1000
SCALE = 2
CENTER = SIZE // 2
OUTER_RADIUS = 256
INNER_RADIUS = 184
SPOT_INNER_RADIUS = 190
SPOT_HALF_ANGLE = 14

BASE_RED = (169, 53, 66, 255)
INNER_BURGUNDY = (89, 24, 34, 255)
IVORY = (242, 231, 201, 255)
GOLD = (212, 175, 55, 255)


def highres_layer() -> tuple[Image.Image, ImageDraw.ImageDraw]:
    image = Image.new("RGBA", (SIZE * SCALE, SIZE * SCALE), (0, 0, 0, 0))
    return image, ImageDraw.Draw(image)


def save_layer(image: Image.Image, path: Path) -> None:
    image.resize((SIZE, SIZE), Image.Resampling.LANCZOS).save(path, optimize=True)


def circle_mask(radius: int) -> Image.Image:
    mask = Image.new("L", (SIZE * SCALE, SIZE * SCALE), 0)
    draw = ImageDraw.Draw(mask)
    c = CENTER * SCALE
    r = radius * SCALE
    draw.ellipse((c - r, c - r, c + r, c + r), fill=255)
    return mask.resize((SIZE, SIZE), Image.Resampling.LANCZOS)


def solid_layer(color: tuple[int, int, int, int], mask: Image.Image) -> Image.Image:
    solid = Image.new("RGBA", (SIZE, SIZE), color)
    return Image.composite(solid, Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0)), mask)


def sector_layer(angle_index: int) -> Image.Image:
    image, draw = highres_layer()
    c = CENTER * SCALE
    outer = OUTER_RADIUS * SCALE
    inner = SPOT_INNER_RADIUS * SCALE
    center_angle = -90 + angle_index * 45
    start = center_angle - SPOT_HALF_ANGLE
    end = center_angle + SPOT_HALF_ANGLE
    draw.pieslice((c - outer, c - outer, c + outer, c + outer),
                  start=start, end=end, fill=IVORY)
    draw.ellipse((c - inner, c - inner, c + inner, c + inner), fill=(0, 0, 0, 0))
    return image.resize((SIZE, SIZE), Image.Resampling.LANCZOS)


def build_layers(output: Path) -> list[Path]:
    output.mkdir(parents=True, exist_ok=True)
    transparent = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    circle = circle_mask(OUTER_RADIUS)
    paths: dict[str, Path] = {}

    # 投影单独成层，方便移动和调整模糊。
    shadow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    shadow_mask = circle_mask(OUTER_RADIUS + 8)
    shadow = solid_layer((0, 0, 0, 105), shadow_mask)
    shadow = shadow.filter(ImageFilter.GaussianBlur(12))
    shadow = Image.alpha_composite(
        Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0)),
        Image.fromarray(np.roll(np.asarray(shadow), 12, axis=0), "RGBA"),
    )

    # 黏土底色与轻微边缘暗部。
    base = solid_layer(BASE_RED, circle)
    shade = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    shade_mask = circle_mask(OUTER_RADIUS)
    rim_only = Image.new("L", (SIZE, SIZE), 0)
    rim_draw = ImageDraw.Draw(rim_only)
    rim_draw.ellipse((CENTER - OUTER_RADIUS, CENTER - OUTER_RADIUS,
                      CENTER + OUTER_RADIUS, CENTER + OUTER_RADIUS), fill=180)
    rim_draw.ellipse((CENTER - OUTER_RADIUS + 15, CENTER - OUTER_RADIUS + 15,
                      CENTER + OUTER_RADIUS - 15, CENTER + OUTER_RADIUS - 15), fill=0)
    rim_only = Image.composite(rim_only, Image.new("L", (SIZE, SIZE), 0), shade_mask)
    rim_shade = Image.new("RGBA", (SIZE, SIZE), (67, 14, 21, 140))
    base = Image.alpha_composite(base, Image.composite(
        rim_shade, transparent, rim_only))

    inner_mask = circle_mask(INNER_RADIUS)
    inner = solid_layer(INNER_BURGUNDY, inner_mask)

    ring_draw_img, ring_draw = highres_layer()
    c = CENTER * SCALE
    r = INNER_RADIUS * SCALE
    ring_draw.ellipse((c - r, c - r, c + r, c + r),
                      outline=GOLD, width=10 * SCALE)
    ring = ring_draw_img.resize((SIZE, SIZE), Image.Resampling.LANCZOS)

    # 面值文字单独成层，Photoshop 中可隐藏后重新输入。
    value_img, value_draw = highres_layer()
    font = ImageFont.truetype(
        "assets/fonts/LeagueGothic-Regular.ttf", 230 * SCALE)
    text = "5"
    box = value_draw.textbbox((0, 0), text, font=font)
    width = box[2] - box[0]
    height = box[3] - box[1]
    value_draw.text(
        (c - width / 2 - box[0], c - height / 2 - box[1] - 8 * SCALE),
        text, font=font, fill=IVORY,
    )
    value = value_img.resize((SIZE, SIZE), Image.Resampling.LANCZOS)

    # 可独立调节透明度的黏土噪点。
    rng = np.random.default_rng(1936)
    noise = rng.normal(127, 34, (SIZE, SIZE)).clip(0, 255).astype(np.uint8)
    noise_rgba = np.zeros((SIZE, SIZE, 4), dtype=np.uint8)
    noise_rgba[..., :3] = noise[..., None]
    noise_rgba[..., 3] = np.asarray(circle, dtype=np.uint8) * 55 // 255
    texture = Image.fromarray(noise_rgba, "RGBA")

    # 左上到右下的柔和受光层。
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    distance = np.sqrt((xx - 320) ** 2 + (yy - 250) ** 2)
    light = np.clip(1 - distance / 680, 0, 1)
    highlight_rgba = np.zeros((SIZE, SIZE, 4), dtype=np.uint8)
    highlight_rgba[..., :3] = 255
    highlight_rgba[..., 3] = (
        light * 62 * (np.asarray(circle) / 255)
    ).astype(np.uint8)
    highlight = Image.fromarray(highlight_rgba, "RGBA")

    ordered = {
        "00_Shadow": shadow,
        "10_Base_Red": base,
        "20_Inner_Face": inner,
        "21_Inner_Ring_Gold": ring,
        "30_Value_5": value,
        "80_Clay_Texture": texture,
        "90_Soft_Highlight": highlight,
    }
    for i in range(8):
        ordered[f"11_Edge_Spot_{i + 1:02d}"] = sector_layer(i)

    for name, image in ordered.items():
        path = output / f"{name}.png"
        save_layer(image, path)
        paths[name] = path
    return paths


def annular_sector_path(center_angle: float) -> str:
    half = SPOT_HALF_ANGLE
    a1 = radians(center_angle - half)
    a2 = radians(center_angle + half)
    outer = OUTER_RADIUS
    inner = SPOT_INNER_RADIUS
    ox1, oy1 = CENTER + outer * cos(a1), CENTER + outer * sin(a1)
    ox2, oy2 = CENTER + outer * cos(a2), CENTER + outer * sin(a2)
    ix2, iy2 = CENTER + inner * cos(a2), CENTER + inner * sin(a2)
    ix1, iy1 = CENTER + inner * cos(a1), CENTER + inner * sin(a1)
    large = 1 if half * 2 > 180 else 0
    return (
        f"M {ix1:.2f} {iy1:.2f} L {ox1:.2f} {oy1:.2f} "
        f"A {outer} {outer} 0 {large} 1 {ox2:.2f} {oy2:.2f} "
        f"L {ix2:.2f} {iy2:.2f} "
        f"A {inner} {inner} 0 {large} 0 {ix1:.2f} {iy1:.2f} Z"
    )


def write_svg(path: Path) -> None:
    spots = "\n".join(
        f'    <path id="Edge_Spot_{i + 1:02d}" d="{annular_sector_path(-90 + i * 45)}" '
        'fill="#F2E7C9"/>'
        for i in range(8)
    )
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000"
  viewBox="0 0 1000 1000">
  <title>Clay Poker Chip 5 - editable master</title>
  <defs>
    <radialGradient id="feltGlow" cx="34%" cy="28%" r="78%">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".22"/>
      <stop offset="1" stop-color="#000000" stop-opacity=".16"/>
    </radialGradient>
    <filter id="softShadow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="12" result="blur"/>
      <feOffset in="blur" dy="12" result="offset"/>
      <feComponentTransfer in="offset" result="shadow">
        <feFuncA type="linear" slope=".35"/>
      </feComponentTransfer>
      <feMerge><feMergeNode in="shadow"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <g id="10_Base_Red" filter="url(#softShadow)">
    <circle cx="500" cy="500" r="256" fill="#A93542"/>
  </g>
  <g id="11_Edge_Spots">
{spots}
  </g>
  <g id="20_Inner">
    <circle cx="500" cy="500" r="184" fill="#591822"/>
    <circle cx="500" cy="500" r="184" fill="none" stroke="#D4AF37" stroke-width="5"/>
    <circle cx="500" cy="500" r="250" fill="url(#feltGlow)"/>
    <text x="500" y="588" text-anchor="middle" fill="#F2E7C9"
      font-family="League Gothic, Arial Narrow, sans-serif" font-size="230">5</text>
  </g>
</svg>
"""
    path.write_text(svg, encoding="utf-8")


def build_preview(layers: dict[str, Path], path: Path) -> None:
    composite = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    order = ["00_Shadow", "10_Base_Red"]
    order += [f"11_Edge_Spot_{i + 1:02d}" for i in range(8)]
    order += ["20_Inner_Face", "21_Inner_Ring_Gold", "30_Value_5",
              "80_Clay_Texture", "90_Soft_Highlight"]
    for name in order:
        composite = Image.alpha_composite(composite, Image.open(layers[name]).convert("RGBA"))
    composite.save(path, optimize=True)


def main() -> None:
    output = Path("artifacts/chip-template")
    layers_dir = output / "layers"
    paths = build_layers(layers_dir)
    build_preview(paths, output / "chip-template-preview.png")
    write_svg(output / "chip-template.svg")
    print(f"created {len(paths)} layers in {layers_dir}")


if __name__ == "__main__":
    main()
