"""用英式 Libby 女声生成荷官牌型与详细赢家播报。"""

import asyncio
import subprocess
import sys
from pathlib import Path

import edge_tts

from generate_edge_dealer_details import jobs as detail_jobs
from generate_edge_voice_pack import DEALER_LINES
from generate_edge_winner_names import NAMES


if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent
RAW_ROOT = ROOT / ".tools" / "edge-libby-dealer-v2-raw"
OUTPUT_ROOT = ROOT / "assets" / "audio" / "voice" / "neural"
FFMPEG = Path(r"C:\Program Files\File Converter\ffmpeg.exe")
VOICE = "en-GB-LibbyNeural"
TIMER_LINES = {
    "timer-10": "Ten seconds. Please make your decision.",
    "timer-5": "Five seconds. Please decide now.",
}
WINNER_WORD = {"winner": "Winner."}

# 保留旧彩蛋姓名播报，确保任何历史牌桌姓名也由女荷官朗读。
EXTRA_WINNER_NAMES = {
    "winner-name-aces-malone": "Aces Malone",
    "winner-name-cincinnati-jack": "Cincinnati Jack",
    "winner-name-cool-hand-cain": "Cool Hand Cain",
    "winner-name-dead-man-dalton": "Dead Man Dalton",
    "winner-name-lone-star-mccoy": "Lone Star McCoy",
    "winner-name-maverick-cole": "Maverick Cole",
    "winner-name-pocket-king": "Pocket King",
    "winner-name-riverboat-reed": "Riverboat Reed",
    "winner-name-the-mechanic": "The Mechanic",
}


def without_winner_prefix(text):
    return text.removeprefix("Winner, ").strip()


def winner_intro_jobs():
    jobs = {"winner-you": "You."}
    for seat in range(1, 11):
        jobs[f"winner-player-{seat}"] = f"Player {seat}."
    for name, text in {**NAMES, **EXTRA_WINNER_NAMES}.items():
        if name.startswith("winner-name-"):
            jobs[name] = without_winner_prefix(text)
    return jobs


def normalize(raw_path, output_path):
    output_path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run([
        str(FFMPEG),
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(raw_path),
        "-af",
        "loudnorm=I=-15:TP=-1.3:LRA=8,aresample=32000",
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


async def speak(name, text, semaphore):
    raw = RAW_ROOT / f"{name}.mp3"
    if raw.exists() and raw.stat().st_size > 0:
        return
    async with semaphore:
        for attempt in range(4):
            try:
                communicator = edge_tts.Communicate(
                    text,
                    VOICE,
                    rate="-4%",
                    pitch="+0Hz",
                )
                await communicator.save(str(raw))
                return
            except Exception:
                if attempt == 3:
                    raise
                await asyncio.sleep(1.5 * (attempt + 1))


async def main():
    if not FFMPEG.exists():
        raise SystemExit(f"找不到 ffmpeg：{FFMPEG}")

    RAW_ROOT.mkdir(parents=True, exist_ok=True)
    jobs = {
        "dealer": {
            **DEALER_LINES,
            **TIMER_LINES,
            **WINNER_WORD,
        },
        "dealer-detail": {
            **{
                name: text for name, text in detail_jobs().items()
                if not name.startswith("winner-")
            },
            **winner_intro_jobs(),
        },
    }
    for folder in jobs:
        (RAW_ROOT / folder).mkdir(parents=True, exist_ok=True)
    semaphore = asyncio.Semaphore(6)
    tasks = []
    for folder, lines in jobs.items():
        for name, text in lines.items():
            tasks.append(speak(f"{folder}/{name}", text, semaphore))
    await asyncio.gather(*tasks)

    count = 0
    total = sum(len(lines) for lines in jobs.values())
    for folder, lines in jobs.items():
        for name in lines:
            raw = RAW_ROOT / folder / f"{name}.mp3"
            output = OUTPUT_ROOT / folder / f"{name}.mp3"
            if not output.exists() or output.stat().st_size == 0:
                normalize(raw, output)
            count += 1
            if count % 25 == 0 or count == total:
                print(f"RENDER {count}/{total}", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
