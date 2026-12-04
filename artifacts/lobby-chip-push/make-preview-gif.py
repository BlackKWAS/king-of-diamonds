"""从推筹码录像帧生成便于在对话中查看的 GIF 预览。"""

import json
from pathlib import Path

from PIL import Image


root = Path(__file__).resolve().parent
frames = json.loads((root / "frames.json").read_text(encoding="utf-8"))
selected = frames[::6]
images = []
for frame in selected:
    image = Image.open(root / "frames" / frame["filename"]).convert("RGB")
    image = image.resize((560, 350), Image.Resampling.LANCZOS)
    images.append(image.quantize(colors=88, method=Image.Quantize.MEDIANCUT))
images[0].save(
    root / "pusher-neat-to-broken-preview.gif",
    save_all=True,
    append_images=images[1:],
    duration=100,
    loop=0,
    optimize=True,
    disposal=2,
)
print(root / "pusher-neat-to-broken-preview.gif")
