from pathlib import Path
from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "artifacts" / "user-assets" / "cigarette-pack-source.png"
OUTPUT = ROOT / "assets" / "ui" / "cigarette-pack.png"


image = Image.open(SOURCE).convert("RGBA")
height, width = image.height, image.width
scale = 4
mask = Image.new("L", (width * scale, height * scale), 0)
draw = ImageDraw.Draw(mask)
# 手工轮廓比颜色阈值更稳定：保留上盖、露出的香烟和完整包装，
# 同时排除照片中的米色、棕色和右上角蓝色背景。
outline = [
    (25, 23), (32, 15), (326, 15), (326, 7), (351, 7),
    (352, 21), (438, 21), (452, 29), (449, 275), (434, 286),
    (418, 676), (410, 696), (22, 706), (24, 300), (28, 286),
]
draw.polygon([(x * scale, y * scale) for x, y in outline], fill=255)
mask = mask.resize((width, height), Image.Resampling.LANCZOS)
image.putalpha(mask)
image = image.crop(image.getbbox())
image.save(OUTPUT, optimize=True)
print(f"Saved transparent smoke pack: {OUTPUT} ({image.width}x{image.height})")
