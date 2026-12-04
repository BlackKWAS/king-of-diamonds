"""生成正式女荷官赢家前导：直接宣布 "Winner is!" 并保留悬念。

去掉剧情铺垫，只保留短而有力的 Winner is；
句后精确留出 0.52 秒，再接赢家姓名。
"""

import asyncio
import shutil
import subprocess
from pathlib import Path

import edge_tts


ROOT = Path(__file__).resolve().parent.parent
RAW_ROOT = ROOT / ".tools" / "dealer-winner-final-raw"
BACKUP_ROOT = ROOT / ".tools" / "dealer-winner-backup-20261028"
AUDITION_OUTPUT = (
    ROOT / "artifacts" / "dealer-winner-audition" / "audio"
    / "winner-direct-final.mp3"
)
FORMAL_OUTPUT = (
    ROOT / "assets" / "audio" / "voice" / "neural" / "dealer" / "winner.mp3"
)
FFMPEG = Path(r"C:\Program Files\File Converter\ffmpeg.exe")
VOICE = "en-GB-LibbyNeural"

async def synthesize(name, text):
    raw_path = RAW_ROOT / f"{name}.mp3"
    raw_path.parent.mkdir(parents=True, exist_ok=True)
    communicator = edge_tts.Communicate(
        text,
        VOICE,
        rate="+5%",
        pitch="+10Hz",
        volume="+6%",
    )
    await communicator.save(str(raw_path))
    return raw_path


def compose(winner_path, output_path):
    """裁掉源文件首尾静音，在句后加入精确的 0.52 秒悬念。"""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    filters = ",".join([
        "aresample=32000",
        "silenceremove=start_periods=1:start_duration=0:"
        "start_threshold=-45dB:detection=peak",
        "areverse",
        "silenceremove=start_periods=1:start_duration=0:"
        "start_threshold=-45dB:detection=peak",
        "areverse",
        "highpass=f=70",
        "equalizer=f=3200:width_type=o:width=1.2:g=1.2",
        "acompressor=threshold=-18dB:ratio=2.8:attack=3:release=75",
        "loudnorm=I=-14.3:TP=-1.2:LRA=8",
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
        str(winner_path),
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

    # 保留上一版戏剧悬停版，便于回退和 A/B 对比。
    BACKUP_ROOT.mkdir(parents=True, exist_ok=True)
    backup_path = BACKUP_ROOT / "winner-drama.mp3"
    if FORMAL_OUTPUT.exists() and not backup_path.exists():
        shutil.copy2(FORMAL_OUTPUT, backup_path)

    winner_path = await synthesize("winner-direct", "Winner is!")
    compose(winner_path, AUDITION_OUTPUT)
    shutil.copy2(AUDITION_OUTPUT, FORMAL_OUTPUT)
    print(f"FINAL {AUDITION_OUTPUT}", flush=True)
    print(f"FORMAL {FORMAL_OUTPUT}", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
