"""生成女荷官宣布赢家的三种更有精神感的试听版本。

正式接线前先试听，避免把不合适的语气直接覆盖到游戏里。
三种版本保留 Libby 声线，只调整措辞、语速、音高和动态。
"""

import asyncio
import subprocess
from pathlib import Path

import edge_tts


ROOT = Path(__file__).resolve().parent.parent
RAW_ROOT = ROOT / ".tools" / "dealer-winner-energy-raw"
OUTPUT_ROOT = ROOT / "artifacts" / "dealer-winner-audition" / "audio"
FFMPEG = Path(r"C:\Program Files\File Converter\ffmpeg.exe")
VOICE = "en-GB-LibbyNeural"

# 每种方案对应一种宣布气质，方便用户直接听感选择。
VARIANTS = {
    "winner-energy-classic": {
        "text": "And the winner is...",
        "rate": "+2%",
        "pitch": "+5Hz",
        "volume": "+2%",
        "label": "稳健有力",
    },
    "winner-energy-bright": {
        "text": "We have a winner!",
        "rate": "+3%",
        "pitch": "+7Hz",
        "volume": "+3%",
        "label": "明快兴奋",
    },
    "winner-energy-drama": {
        "text": "What a hand! And the winner is...",
        "rate": "+2%",
        "pitch": "+5Hz",
        "volume": "+2%",
        "label": "先抑后扬",
    },
}


def normalize(raw_path, output_path):
    """统一响度，并稍微提亮咬字和压缩动态。"""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    filters = ",".join([
        "highpass=f=70",
        "equalizer=f=3200:width_type=o:width=1.2:g=1.0",
        "acompressor=threshold=-19dB:ratio=2.4:attack=4:release=80",
        "loudnorm=I=-14.7:TP=-1.3:LRA=8",
        "aresample=32000",
    ])
    subprocess.run([
        str(FFMPEG),
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(raw_path),
        "-af",
        filters,
        "-ac",
        "1",
        "-ar",
        "32000",
        "-codec:a",
        "libmp3lame",
        "-b:a",
        "128k",
        str(output_path),
    ], check=True)


async def synthesize(name, settings):
    raw_path = RAW_ROOT / f"{name}.mp3"
    output_path = OUTPUT_ROOT / f"{name}.mp3"
    raw_path.parent.mkdir(parents=True, exist_ok=True)
    communicator = edge_tts.Communicate(
        settings["text"],
        VOICE,
        rate=settings["rate"],
        pitch=settings["pitch"],
        volume=settings["volume"],
    )
    await communicator.save(str(raw_path))
    normalize(raw_path, output_path)
    print(
        f"DONE {settings['label']}: {settings['text']} -> {output_path}",
        flush=True,
    )


async def main():
    if not FFMPEG.exists():
        raise SystemExit(f"找不到 ffmpeg：{FFMPEG}")
    for name, settings in VARIANTS.items():
        await synthesize(name, settings)


if __name__ == "__main__":
    asyncio.run(main())
