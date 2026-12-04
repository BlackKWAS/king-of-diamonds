"""把紫色 500 筹码调整为深皇家紫和金属金环风格。"""

from __future__ import annotations

import shutil
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parent.parent
CANDIDATE = ROOT / "artifacts" / "pokerchip-candidate"
ASSET = ROOT / "assets" / "ui" / "chips" / "chip-purple-500.png"
BACKUP = CANDIDATE / "backup-neon-purple-500.png"


def hex_rgb(value: str) -> np.ndarray:
    value = value.lstrip("#")
    return np.array([
        int(value[index:index + 2], 16)
        for index in (0, 2, 4)
    ], dtype=np.float32)


def draw_gold_ring(image: Image.Image) -> Image.Image:
    """保留旧函数名；正式 500 筹码已改为无金环、无额外高光。"""
    return image


def main():
    CANDIDATE.mkdir(parents=True, exist_ok=True)
    if not BACKUP.exists():
        shutil.copy2(CANDIDATE / "chip-purple-500.png", BACKUP)

    image = Image.open(BACKUP).convert("RGBA")
    pixels = np.asarray(image, dtype=np.float32).copy()
    alpha = pixels[:, :, 3]
    red, green, blue = (
        pixels[:, :, 0],
        pixels[:, :, 1],
        pixels[:, :, 2],
    )

    # 只替换原来的高饱和紫色打印面，保留白色数字、短划和边缘色斑。
    purple_mask = (
        (alpha > 0)
        & (blue > red * 1.25)
        & (blue > green * 1.35)
        & (blue > 70)
    )
    yy, xx = np.mgrid[:512, :512]
    radial = np.sqrt((xx - 256) ** 2 + (yy - 256) ** 2)
    progress = np.clip((radial - 54) / 150, 0, 1)[:, :, None]

    center = hex_rgb("#5B1665")
    middle = hex_rgb("#5B1665")
    edge = hex_rgb("#5B1665")
    near = center * (1 - progress) + middle * progress
    color = near * (1 - np.clip(progress * 1.35, 0, 1)) + edge * np.clip(
        progress * 1.35, 0, 1
    )

    # 左上柔光让颜色更像深色压铸筹码，而不是平面霓虹紫。
    highlight = np.clip(
        1 - np.sqrt((xx - 190) ** 2 + (yy - 178) ** 2) / 300,
        0,
        1,
    )[:, :, None] * 20
    color = np.clip(color + highlight, 0, 255)
    pixels[:, :, :3][purple_mask] = color[purple_mask]

    refined = Image.fromarray(np.uint8(np.clip(pixels, 0, 255)), "RGBA")
    refined = draw_gold_ring(refined)
    refined.save(CANDIDATE / "chip-purple-500.png", optimize=True)
    ASSET.parent.mkdir(parents=True, exist_ok=True)
    refined.save(ASSET, optimize=True)
    print(CANDIDATE / "chip-purple-500.png")
    print(ASSET)


if __name__ == "__main__":
    main()
