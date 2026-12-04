"""编码大厅推筹码背景视频并生成海报图。"""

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
frames = json.loads((root / "frames.json").read_text(encoding="utf-8"))
lines = []
for index, frame in enumerate(frames):
    duration = (
        frames[index + 1]["timestamp"] - frame["timestamp"]
        if index + 1 < len(frames)
        else 1 / 60
    )
    lines.append(f"file '{root / 'frames' / frame['filename']}'")
    lines.append(f"duration {max(1 / 240, duration):.6f}")
lines.append(f"file '{root / 'frames' / frames[-1]['filename']}'")
(root / "concat.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")

output = project / "assets" / "animation" / "lobby-chip-push.mp4"
subprocess.run([
    str(ffmpeg),
    "-y",
    "-hide_banner",
    "-loglevel", "error",
    "-f", "concat",
    "-safe", "0",
    "-i", str(root / "concat.txt"),
    "-t", "10",
    "-vf",
    "fps=60,scale=1920:1200:flags=lanczos," +
    "hqdn3d=1.0:0.8:1.5:1.5,format=yuv420p",
    "-c:v", "libx264",
    "-preset", "slow",
    "-crf", "22",
    "-maxrate", "12M",
    "-bufsize", "24M",
    "-movflags", "+faststart",
    "-an",
    str(output),
], check=True)

poster_frame = frames[min(len(frames) - 1, 10)]
poster = project / "assets" / "animation" / "lobby-chip-push-poster.jpg"
subprocess.run([
    str(ffmpeg),
    "-y",
    "-hide_banner",
    "-loglevel", "error",
    "-i", str(root / "frames" / poster_frame["filename"]),
    "-q:v", "2",
    str(poster),
], check=True)
print(output)
print(poster)
