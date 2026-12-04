"""把高清实时渲染帧编码为 1920×1200、60 FPS 的 H.264 视频。"""

import json
import subprocess
import sys
from pathlib import Path


root = Path(sys.argv[1]).resolve()
project = root.parents[1]
ffmpeg = next(
    (project / "artifacts" / "video-review" / "tools" /
      "imageio_ffmpeg" / "binaries").glob("ffmpeg-*.exe")
)

for mode, output_name in (
    ("normal", "slot-loader.mp4"),
    ("admin", "slot-loader-admin.mp4"),
):
    frame_dir = root / f"hq-{mode}-frames"
    manifest = json.loads(
        (root / f"hq-{mode}.json").read_text(encoding="utf-8")
    )
    concat_path = root / f"hq-{mode}-concat.txt"
    lines = []
    for index, frame in enumerate(manifest):
        duration = (
            manifest[index + 1]["timestamp"] - frame["timestamp"]
            if index + 1 < len(manifest)
            else 1 / 60
        )
        lines.append(f"file '{frame_dir / frame['filename']}'")
        lines.append(f"duration {max(1 / 240, duration):.6f}")
    lines.append(f"file '{frame_dir / manifest[-1]['filename']}'")
    concat_path.write_text("\n".join(lines) + "\n", encoding="utf-8")

    output = project / "assets" / "animation" / output_name
    subprocess.run([
        str(ffmpeg),
        "-y",
        "-hide_banner",
        "-loglevel", "error",
        "-f", "concat",
        "-safe", "0",
        "-i", str(concat_path),
        "-vf",
        "fps=60,scale=1920:1200:flags=lanczos,format=yuv420p",
        "-c:v", "libx264",
        "-preset", "slow",
        "-crf", "16",
        "-profile:v", "high",
        "-level", "4.2",
        "-movflags", "+faststart",
        "-an",
        str(output),
    ], check=True)

    poster_frame = manifest[min(len(manifest) - 1, 90)]
    poster_source = frame_dir / poster_frame["filename"]
    poster = project / "assets" / "animation" / (
        "slot-loader-poster.jpg" if mode == "normal"
        else "slot-loader-admin-poster.jpg"
    )
    subprocess.run([
        str(ffmpeg),
        "-y",
        "-hide_banner",
        "-loglevel", "error",
        "-i", str(poster_source),
        "-vf", "scale=1920:1200:flags=lanczos",
        "-q:v", "2",
        str(poster),
    ], check=True)
    print(output)
