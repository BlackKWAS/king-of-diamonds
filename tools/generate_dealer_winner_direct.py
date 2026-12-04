"""试听女荷官直接宣布 "Winner is..." 的情绪版本。

Edge 当前不接受 Libby 的情绪 SSML，因此改用整句语速、音高和动态组合。
只生成试听文件，选定后才替换正式 winner.mp3。
"""

import asyncio
import subprocess
from pathlib import Path

import edge_tts


ROOT = Path(__file__).resolve().parent.parent
RAW_ROOT = ROOT / ".tools" / "dealer-winner-direct-raw"
OUTPUT_ROOT = ROOT / "artifacts" / "dealer-winner-audition" / "audio"
FFMPEG = Path(r"C:\Program Files\File Converter\ffmpeg.exe")
VOICE = "en-GB-LibbyNeural"

VARIANTS = {
    "winner-direct-crisp": {
        "text": "Winner is...",
        "rate": "+5%",
        "pitch": "+8Hz",
        "volume": "+5%",
    },
    "winner-direct-bright": {
        "text": "Winner is!",
        "rate": "+5%",
        "pitch": "+10Hz",
        "volume": "+6%",
    },
    "winner-direct-lift": {
        "text": "Winner is...",
        "rate": "+1%",
        "pitch": "+12Hz",
        "volume": "+5%",
    },
}


async def synthesize(name, settings):
    raw_path = RAW_ROOT / f"{name}.mp3"
    raw_path.parent.mkdir(parents=True, exist_ok=True)
    communicator = edge_tts.Communicate(
        settings["text"],
        VOICE,
        rate=settings["rate"],
        pitch=settings["pitch"],
        volume=settings["volume"],
    )
    await communicator.save(str(raw_path))
    return raw_path


def normalize_with_pause(raw_path, output_path):
    """归一化响度，并在“is...”之后精确留出 0.52 秒悬念。"""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    filters = ",".join([
        "highpass=f=70",
        "equalizer=f=3200:width_type=o:width=1.2:g=1.2",
        "acompressor=threshold=-18dB:ratio=2.8:attack=3:release=75",
        "loudnorm=I=-14.3:TP=-1.2:LRA=8",
        "silenceremove=start_periods=1:start_duration=0:"
        "start_threshold=-45dB:detection=peak",
        "areverse",
        "silenceremove=start_periods=1:start_duration=0:"
        "start_threshold=-45dB:detection=peak",
        "areverse",
        "apad=pad_dur=0.52",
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


async def main():
    if not FFMPEG.exists():
        raise SystemExit(f"找不到 ffmpeg：{FFMPEG}")
    for name, settings in VARIANTS.items():
        raw_path = await synthesize(name, settings)
        normalize_with_pause(raw_path, OUTPUT_ROOT / f"{name}.mp3")
        print(f"DONE {name}: {settings['text']}", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
