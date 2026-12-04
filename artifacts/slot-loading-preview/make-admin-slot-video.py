"""生成管理员专属老虎机视频，三张 K♦ 按左中右顺序滑入。"""

import subprocess
from pathlib import Path

from PIL import Image, ImageDraw


project = Path(r"C:\Users\35314\Documents\ChatGPT\纸牌游戏制作")
root = project / "artifacts" / "slot-loading-preview"
ffmpeg = next(
    (project / "artifacts" / "video-review" / "tools" /
      "imageio_ffmpeg" / "binaries").glob("ffmpeg-*.exe")
)

# 先生成新的普通版，确保管理员版使用完全相同的旋转节奏。
subprocess.run([
    str(Path(r"C:\Users\35314\.cache\codex-runtimes")
        / "codex-primary-runtime" / "dependencies" / "python"
        / "python.exe"),
    str(root / "make-slot-video.py"),
], check=True)

generic_video = project / "assets" / "animation" / "slot-loader.mp4"
source_dir = root / "admin-source-frames"
processed_dir = root / "admin-frames"
source_dir.mkdir(parents=True, exist_ok=True)
processed_dir.mkdir(parents=True, exist_ok=True)
for old_frame in source_dir.glob("frame-*.jpg"):
    old_frame.unlink()
for old_frame in processed_dir.glob("admin-*.jpg"):
    old_frame.unlink()
subprocess.run([
    str(ffmpeg),
    "-y",
    "-hide_banner",
    "-loglevel", "error",
    "-i", str(generic_video),
    "-vf", "fps=30",
    "-q:v", "2",
    str(source_dir / "frame-%04d.jpg"),
], check=True)

king_width, king_height = 82, 112
king = Image.open(project / "assets" / "cards" / "KD.png").convert("RGBA")
king = king.resize((king_width, king_height), Image.Resampling.LANCZOS)
slots = [(482, 332), (598, 332), (715, 332)]
starts = [1.35, 2.10, 4.55]
slide_duration = .40

for index, source in enumerate(sorted(source_dir.glob("frame-*.jpg"))):
    elapsed = index / 30
    image = Image.open(source).convert("RGBA")
    draw = ImageDraw.Draw(image, "RGBA")

    for (x, y), start in zip(slots, starts):
        if elapsed < start:
            continue
        progress = min(1.0, (elapsed - start) / slide_duration)
        draw.rectangle(
            (x, y, x + king_width, y + king_height),
            fill=(8, 3, 5, 228),
        )
        travel = round((1 - progress) ** 2 * (king_height - 2))
        visible_top = y + travel
        if visible_top < y + king_height:
            crop_height = y + king_height - visible_top
            tile = king.crop((0, 0, king_width, crop_height))
            image.alpha_composite(tile, (x, visible_top))

    image.convert("RGB").save(
        processed_dir / f"admin-{index:04d}.jpg",
        quality=94,
    )

output_path = project / "assets" / "animation" / "slot-loader-admin.mp4"
subprocess.run([
    str(ffmpeg),
    "-y",
    "-hide_banner",
    "-loglevel", "error",
    "-framerate", "30",
    "-i", str(processed_dir / "admin-%04d.jpg"),
    "-c:v", "libx264",
    "-preset", "medium",
    "-crf", "19",
    "-movflags", "+faststart",
    "-an",
    str(output_path),
], check=True)
print(output_path)
