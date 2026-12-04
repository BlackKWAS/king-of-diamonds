"""编码多方向推筹码 MP4 和 GIF 预览。"""

import json
import subprocess
import sys
from pathlib import Path

from PIL import Image


root = Path(sys.argv[1]).resolve()
project = root.parents[1]
ffmpeg = next(
    (project / "artifacts" / "video-review" / "tools" /
      "imageio_ffmpeg" / "binaries").glob("ffmpeg-*.exe")
)
frames = json.loads((root / "frames.json").read_text(encoding="utf-8"))
concat = []
for index, frame in enumerate(frames):
    duration = (
        frames[index + 1]["timestamp"] - frame["timestamp"]
        if index + 1 < len(frames)
        else 1 / 60
    )
    concat.append(f"file '{root / 'frames' / frame['filename']}'")
    concat.append(f"duration {max(1 / 240, duration):.6f}")
concat.append(f"file '{root / 'frames' / frames[-1]['filename']}'")
(root / "concat.txt").write_text("\n".join(concat) + "\n", encoding="utf-8")

output = root / "lobby-chip-row-flow-preview.mp4"
subprocess.run([
    str(ffmpeg), "-y", "-hide_banner", "-loglevel", "error",
    "-f", "concat", "-safe", "0", "-i", str(root / "concat.txt"),
    "-t", "10",
    "-vf",
    "fps=60,scale=1920:1200:flags=lanczos," +
    "hqdn3d=1.0:0.8:1.5:1.5,format=yuv420p",
    "-c:v", "libx264", "-preset", "slow", "-crf", "21",
    "-maxrate", "12M", "-bufsize", "24M",
    "-movflags", "+faststart", "-an", str(output),
], check=True)

selected = frames[::4]
images = []
for frame in selected:
    image = Image.open(root / "frames" / frame["filename"]).convert("RGB")
    image = image.resize((640, 400), Image.Resampling.LANCZOS)
    images.append(image.quantize(colors=128, method=Image.Quantize.MEDIANCUT))
images[0].save(
    root / "lobby-chip-row-flow-preview.gif",
    save_all=True,
    append_images=images[1:],
    duration=67,
    loop=0,
    optimize=True,
    disposal=2,
)
print(output)
