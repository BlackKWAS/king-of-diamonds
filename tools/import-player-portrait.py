from pathlib import Path
import argparse

from PIL import Image, ImageOps


def automatic_crop(source: Image.Image) -> tuple[int, int, int, int]:
    """按铅笔线范围自动裁掉大片白边，并给四周保留呼吸空间。"""
    ink = source.convert("L").point(lambda value: 255 if value < 245 else 0)
    bounds = ink.getbbox()
    if bounds is None:
        return (0, 0, source.width, source.height)

    left, top, right, bottom = bounds
    margin = round(max(right - left, bottom - top) * 0.055)
    return (
        max(0, left - margin),
        max(0, top - margin),
        min(source.width, right + margin),
        min(source.height, bottom + margin),
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="把玩家铅笔半身像导入为 512×620 矩形肖像")
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--preset", choices=("player", "opponent"), default="player")
    parser.add_argument(
        "--auto-crop",
        action="store_true",
        help="按铅笔线范围自动去除白边，适合人物在画面中央的大尺寸手绘稿",
    )
    args = parser.parse_args()

    source = ImageOps.exif_transpose(Image.open(args.source)).convert("RGB")
    # 保留整张半身像，只裁掉人物周围大块空白。
    if args.auto_crop:
        crop_box = automatic_crop(source)
        center = (0.5, 0.5)
    elif args.preset == "opponent":
        crop_box = (55, 235, 945, 1000)
        center = (0.5, 0.5)
    else:
        crop_box = (40, 340, 1020, 1390)
        center = (0.5, 0.46)
    portrait = ImageOps.pad(
        source.crop(crop_box),
        (512, 620),
        method=Image.Resampling.LANCZOS,
        color=(255, 255, 255),
        centering=center,
    )

    args.output.parent.mkdir(parents=True, exist_ok=True)
    portrait.save(args.output, format="PNG", optimize=True)
    print(f"saved {args.output} ({args.output.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
