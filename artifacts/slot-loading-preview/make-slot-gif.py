"""把老虎机 screencast 帧裁成聚焦镜头的 GIF 预览。"""

import json
import sys
from pathlib import Path

from PIL import Image


def main() -> None:
    manifest_path = Path(sys.argv[1])
    frame_dir = Path(sys.argv[2])
    output_path = Path(sys.argv[3])
    frames = json.loads(manifest_path.read_text(encoding="utf-8"))
    if not frames:
        raise RuntimeError("没有捕获到老虎机帧")

    step = 3 if len(frames) > 250 else 2
    selected = frames[::step] if len(frames) > 90 else frames
    images = []
    durations = []
    for index, frame in enumerate(selected):
        image = Image.open(frame_dir / frame["filename"]).convert("RGB")
        width, height = image.size
        crop_width = min(700, width)
        crop_height = min(560, height)
        left = (width - crop_width) // 2
        top = max(0, (height - crop_height) // 2)
        image = image.crop((left, top, left + crop_width, top + crop_height))
        image = image.resize((520, 416), Image.Resampling.LANCZOS)
        images.append(image.quantize(colors=112, method=Image.Quantize.MEDIANCUT))

        if index + 1 < len(selected):
            gap = selected[index + 1]["timestamp"] - frame["timestamp"]
            durations.append(max(40, min(140, round(gap * 1000))))
        else:
            durations.append(120)

    images[0].save(
        output_path,
        save_all=True,
        append_images=images[1:],
        duration=durations,
        loop=0,
        optimize=True,
        disposal=2,
    )
    print(f"GIF frames={len(images)} size={output_path.stat().st_size}")


if __name__ == "__main__":
    main()
