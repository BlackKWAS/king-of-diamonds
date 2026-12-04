"""把老虎机录屏帧转换成游戏内使用的无音轨 MP4。"""

import json
import subprocess
from pathlib import Path


root = Path(__file__).resolve().parent
video_root = Path(
    r"C:\Users\35314\Documents\ChatGPT\纸牌游戏制作\assets\animation"
)
video_root.mkdir(parents=True, exist_ok=True)
ffmpeg = next(
    (root.parent / "video-review" / "tools" /
      "imageio_ffmpeg" / "binaries").glob("ffmpeg-*.exe")
)
manifest = json.loads(
    (root / "frame-manifest.json").read_text(encoding="utf-8")
)
# 第 0 帧仍是牌桌；从第 1 帧开始是已经出现的加载机器。
frames = manifest[1:]
lines = []
for index, frame in enumerate(frames):
    if index + 1 < len(frames):
        duration = frames[index + 1]["timestamp"] - frame["timestamp"]
    else:
        duration = 1 / 30
    lines.append(f"file 'frames/{frame['filename']}'")
    lines.append(f"duration {max(1 / 120, duration):.6f}")
lines.append(f"file 'frames/{frames[-1]['filename']}'")

concat_path = root / "slot-video-concat.txt"
concat_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
output_path = video_root / "slot-loader.mp4"
subprocess.run([
    str(ffmpeg),
    "-y",
    "-hide_banner",
    "-loglevel", "error",
    "-f", "concat",
    "-safe", "0",
    "-i", str(concat_path),
    "-filter_complex",
    "[0:v]trim=start=0:end=3.3,setpts=(PTS-STARTPTS)/2.2[v0];" +
    "[0:v]trim=start=3.3:end=4.1,setpts=(PTS-STARTPTS)/0.267[v1];" +
    "[0:v]trim=start=4.1:end=4.9,setpts=PTS-STARTPTS[v2];" +
    "[v0][v1][v2]concat=n=3:v=1:a=0,fps=30,format=yuv420p[out]",
    "-map", "[out]",
    "-c:v", "libx264",
    "-preset", "medium",
    "-crf", "19",
    "-movflags", "+faststart",
    "-an",
    str(output_path),
], check=True)

poster_source = root / "frames" / frames[0]["filename"]
poster_output = video_root / "slot-loader-poster.jpg"
subprocess.run([
    str(ffmpeg),
    "-y",
    "-hide_banner",
    "-loglevel", "error",
    "-i", str(poster_source),
    "-q:v", "2",
    str(poster_output),
], check=True)
print(output_path)
print(poster_output)
